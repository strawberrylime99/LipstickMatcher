import type { Point, RgbSample } from './types';
import { rgbToLab } from '$lib/colorUtils';

function sampleMedianRgb(
	ctx: CanvasRenderingContext2D,
	center: Point,
	radius: number
): RgbSample | null {
	const { width, height } = ctx.canvas;
	const x0 = Math.max(0, Math.floor(center.x - radius));
	const y0 = Math.max(0, Math.floor(center.y - radius));
	const x1 = Math.min(width - 1, Math.ceil(center.x + radius));
	const y1 = Math.min(height - 1, Math.ceil(center.y + radius));

	if (x0 > x1 || y0 > y1) return null;

	const rs: number[] = [];
	const gs: number[] = [];
	const bs: number[] = [];

	const { data } = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
	for (let i = 0; i < data.length; i += 4) {
		const r = data[i], g = data[i + 1], b = data[i + 2];
		const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		if (luminance < 25 || luminance > 240 || data[i + 3] < 255) continue;
		rs.push(r);
		gs.push(g);
		bs.push(b);
	}

	if (!rs.length) return null;

	rs.sort((a, b) => a - b);
	gs.sort((a, b) => a - b);
	bs.sort((a, b) => a - b);
	const mid = Math.floor(rs.length / 2);

	return [rs[mid], gs[mid], bs[mid]];
}

function collectSamples(ctx: CanvasRenderingContext2D, points: Point[], radius: number): RgbSample[] {
	return points
		.map((point) => sampleMedianRgb(ctx, point, radius))
		.filter((sample): sample is RgbSample => Boolean(sample));
}

function channelMean(samples: RgbSample[], channel: number): number {
	return samples.reduce((sum, rgb) => sum + rgb[channel], 0) / samples.length;
}

function getChannelMedian(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

function getSampleDistance(a: RgbSample, b: RgbSample): number {
	const [al, aa, ab] = rgbToLab(a[0], a[1], a[2]);
	const [bl, ba, bb] = rgbToLab(b[0], b[1], b[2]);
	return Math.hypot(al - bl, aa - ba, ab - bb);
}

function filterStableSamples(samples: RgbSample[], maxDistance = 11): RgbSample[] {
	if (samples.length <= 2) return samples;

	const medianSample: RgbSample = [
		getChannelMedian(samples.map((sample) => sample[0])),
		getChannelMedian(samples.map((sample) => sample[1])),
		getChannelMedian(samples.map((sample) => sample[2]))
	];
	const filtered = samples.filter((sample) => getSampleDistance(sample, medianSample) <= maxDistance);

	return filtered.length >= Math.max(2, Math.ceil(samples.length / 2)) ? filtered : samples;
}

// Sample cheek-first skin regions and only keep nose samples that agree with them.
export function sampleFaceSkinTone(
	ctx: CanvasRenderingContext2D,
	landmarks: Point[]
): RgbSample | null {
	// Anchor the sampling grid to the face. Cropping the background must not move it.
	const nose = landmarks[30];
	const dx = landmarks[14].x - landmarks[2].x;
	const dy = landmarks[14].y - landmarks[2].y;
	const faceWidth = Math.hypot(dx, dy);
	if (faceWidth < 1) return null;
	const offset = (p: Point, across: number, down: number): Point => ({
		x: p.x + across * dx - down * dy,
		y: p.y + across * dy + down * dx
	});
	const sampleRadius = Math.max(2, Math.round(faceWidth * 0.025));
	const cheekPoints = (eye: Point, side: number) => {
		const center = {
			x: eye.x * 0.68 + nose.x * 0.32,
			y: eye.y * 0.68 + nose.y * 0.32
		};
		// Project toward the level of the nose tip, below the under-eye shadow.
		const down = ((nose.x - center.x) * -dy + (nose.y - center.y) * dx) / (faceWidth ** 2);
		// Spread the patches vertically and outward to avoid weighting a single highlight.
		return [
			offset(center, 0, down * 0.5),
			offset(center, side * 0.08, down),
			offset(center, side * 0.055, down + 0.12)
		];
	};
	const leftCheekPoints = cheekPoints(landmarks[36], -1);
	const rightCheekPoints = cheekPoints(landmarks[45], 1);
	const noseCenter = offset(nose, 0, 0.015);
	const noseHorizontalOffset = Math.max(2, Math.round(sampleRadius * 0.55));
	const noseVerticalOffset = Math.max(2, Math.round(sampleRadius * 0.45));

	const nosePoints = [
		noseCenter,
		{ x: noseCenter.x - noseHorizontalOffset, y: noseCenter.y + noseVerticalOffset },
		{ x: noseCenter.x + noseHorizontalOffset, y: noseCenter.y + noseVerticalOffset }
	];

	// A pooled median can discard the entire darker cheek under side lighting.
	const left = filterStableSamples(collectSamples(ctx, leftCheekPoints, sampleRadius));
	const right = filterStableSamples(collectSamples(ctx, rightCheekPoints, sampleRadius));
	if (left.length < 2 || right.length < 2) return null;

	// Give each cheek equal weight, even if one lost a patch. Round only at the end.
	const channels = [0, 1, 2];
	const cheekMean = channels.map((i) =>
		(channelMean(left, i) + channelMean(right, i)) / 2
	) as RgbSample;
	const noseSamples = filterStableSamples(
		collectSamples(ctx, nosePoints, Math.max(3, sampleRadius - 1)),
		8
	).filter((sample) => getSampleDistance(sample, cheekMean) <= 6.5);

	// Preserve the original total cheek weight relative to compatible nose patches.
	const cheekWeight = left.length + right.length;
	return channels.map((i) => {
		const sum = noseSamples.reduce((total, rgb) => total + rgb[i], cheekMean[i] * cheekWeight);
		return Math.round(sum / (cheekWeight + noseSamples.length));
	}) as RgbSample;
}
