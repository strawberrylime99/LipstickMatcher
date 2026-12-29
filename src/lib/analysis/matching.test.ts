import { describe, expect, it, vi } from 'vitest';
import { aggregateRgbSamples, photosDisagree } from './aggregateSamples';
import { sampleFaceSkinTone } from './skinSampling';
import type { RgbSample } from './types';
import { getBestMatchedShades, getShadeMatchReasons } from '$lib/colorUtils';
import { shadeCatalog } from '$lib/catalog/shades';
import { TONE_SHADE_MAP, UNDERTONE_SHADE_MAP } from '$lib/recommendations/shadeRules';

describe('photo agreement', () => {
	const light: RgbSample = [225, 184, 170];
	const dark: RgbSample = [120, 85, 73];

	it('weights conflicting pairs equally in either order and flags the uncertainty', () => {
		expect(aggregateRgbSamples([light, dark])).toEqual([173, 135, 122]);
		expect(aggregateRgbSamples([dark, light])).toEqual([173, 135, 122]);
		expect(photosDisagree([light, dark])).toBe(true);
	});

	it('handles no samples, one sample and a two-out-of-three consensus', () => {
		expect(aggregateRgbSamples([])).toBeNull();
		expect(aggregateRgbSamples([dark])).toEqual(dark);
		expect(aggregateRgbSamples([dark, light, dark])).toEqual(dark);
		expect(photosDisagree([dark, dark])).toBe(false);
	});

	it('flags a label change even when colors are close', () => {
		expect(photosDisagree([[228, 196, 176], [223, 196, 181]])).toBe(true);
	});
});

describe('skin sampling', () => {
	const face = Array.from({ length: 68 }, () => ({ x: 150, y: 140 }));
	face[2].x = 50;
	face[14].x = 250;
	face[36] = { x: 90, y: 90 };
	face[45] = { x: 210, y: 90 };

	const base: RgbSample = [176, 130, 124];
	const dark: RgbSample = [156, 110, 104];
	const bright: RgbSample = [196, 150, 144];

	function sample(left: RgbSample[], right: RgbSample[], nose: RgbSample = base) {
		const ctx = {
			canvas: { width: 320, height: 320 },
			getImageData(x: number, y: number) {
				const row = y < 130 ? 0 : y < 150 ? 1 : 2;
				const rgb = x < 125 ? left[row] : x > 175 ? right[row] : nose;
				return { data: rgb ? [...rgb, 255] : [0, 0, 0, 0] };
			}
		} as unknown as CanvasRenderingContext2D;
		return sampleFaceSkinTone(ctx, face);
	}

	it('balances opposite lighting shifts in either direction', () => {
		expect(sample([dark, dark, dark], [bright, bright, bright])).toEqual(base);
		expect(sample([bright, bright, bright], [dark, dark, dark])).toEqual(base);
	});

	it('keeps equal cheek weight with a missing patch or an isolated highlight', () => {
		expect(sample([dark, dark], [bright, bright, bright])).toEqual(base);
		expect(sample([dark, dark, [230, 220, 210]], [bright, bright, bright])).toEqual(base);
	});

	it('requires two patches per cheek even with a usable nose', () => {
		expect(sample([], [])).toBeNull();
		expect(sample([base], [base, base, base])).toBeNull();
		expect(sample([base, base], [])).toBeNull();
	});

	it('ignores a conflicting nose and keeps compatible nose samples', () => {
		expect(sample([base, base], [base, base], [90, 60, 50])).toEqual(base);
		expect(sample([base, base, base], [base, base, base], [182, 136, 130]))
			.toEqual([178, 132, 126]);
	});

	it('keeps identical patches when only the surrounding canvas changes', () => {
		const getImageData = vi.fn(() => ({ data: [176, 120, 95, 255] }));
		const canvas = { width: 320, height: 320 };
		const ctx = { canvas, getImageData } as unknown as CanvasRenderingContext2D;
		expect(sampleFaceSkinTone(ctx, face)).toEqual([176, 120, 95]);
		const calls = getImageData.mock.calls.slice();
		expect(calls).toHaveLength(9);
		getImageData.mockClear();
		canvas.width = canvas.height = 1200;
		sampleFaceSkinTone(ctx, face);
		expect(getImageData.mock.calls).toEqual(calls);
	});

	it('ignores transparent or clipped pixels', () => {
		const ctx = { canvas: { width: 320, height: 320 },
			getImageData: () => ({ data: [100, 90, 80, 0, 255, 255, 255, 255] })
		} as unknown as CanvasRenderingContext2D;
		expect(sampleFaceSkinTone(ctx, face)).toBeNull();
	});
});

describe('recommendations', () => {
	it('resolves every rule to a shoppable shade', () => {
		const names = new Set(shadeCatalog.filter(s => s.productUrl).map(s => s.name));
		for (const name of [...Object.values(TONE_SHADE_MAP), ...Object.values(UNDERTONE_SHADE_MAP)].flat()) {
			expect(names.has(name), name).toBe(true);
		}
	});

	it('uses both manual choices in the ranking and explanation', () => {
		const rgb: RgbSample = [196, 156, 142];
		const picks = getBestMatchedShades(...rgb, 'deep', 'cool');
		expect(picks).not.toEqual(getBestMatchedShades(...rgb, 'deep', 'warm'));
		expect(picks).not.toEqual(getBestMatchedShades(...rgb, 'fair', 'cool'));
		expect(getShadeMatchReasons(...rgb, picks, 'deep', 'cool')[0]).toContain('cool undertone');
	});
});
