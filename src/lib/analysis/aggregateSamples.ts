import type { RgbSample } from './types';
import { getToneNameFromRGB, rgbToLab } from '$lib/colorUtils';

function getChannelMedian(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

function getSampleDistance(a: RgbSample, b: RgbSample): number {
	const [al, aa, ab] = rgbToLab(a[0], a[1], a[2]);
	const [bl, ba, bb] = rgbToLab(b[0], b[1], b[2]);
	return Math.hypot(al - bl, aa - ba, ab - bb);
}

function averageSamples(samples: RgbSample[]): RgbSample {
	return samples
		.reduce(
			(acc, current) => [acc[0] + current[0], acc[1] + current[1], acc[2] + current[2]],
			[0, 0, 0] as RgbSample
		)
		.map((value) => Math.round(value / samples.length)) as RgbSample;
}

const MAX_DISTANCE = 11;

export function photosDisagree(samples: RgbSample[]): boolean {
	return samples.some((a, i) => samples.slice(i + 1).some((b) =>
		getSampleDistance(a, b) > MAX_DISTANCE || getToneNameFromRGB(...a) !== getToneNameFromRGB(...b)
	));
}

export function aggregateRgbSamples(samples: RgbSample[]): RgbSample | null {
	if (!samples.length) return null;
	if (samples.length === 1) return samples[0];
	// Two photos cannot establish a majority. The upper median favors the brighter shot.
	if (samples.length === 2) return averageSamples(samples);

	const medianSample: RgbSample = [
		getChannelMedian(samples.map((sample) => sample[0])),
		getChannelMedian(samples.map((sample) => sample[1])),
		getChannelMedian(samples.map((sample) => sample[2]))
	];

	const stableSamples = samples.filter((sample) => getSampleDistance(sample, medianSample) <= MAX_DISTANCE);
	const preferredSamples =
		stableSamples.length >= Math.ceil(samples.length / 2) ? stableSamples : samples;

	return averageSamples(preferredSamples);
}
