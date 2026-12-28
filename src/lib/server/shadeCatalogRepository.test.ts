import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listShadeCatalog } from './shadeCatalogRepository';

const databaseMock = vi.hoisted(() => ({
	isDatabaseConfigured: vi.fn(),
	queryRows: vi.fn()
}));

vi.mock('$lib/server/database', () => databaseMock);

describe('shadeCatalogRepository', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('returns normalized shade catalog entries', async () => {
		databaseMock.isDatabaseConfigured.mockReturnValue(false);

		const shades = await listShadeCatalog();

		expect(shades.length).toBeGreaterThan(10);
		expect(shades[0]).toHaveProperty('name');
		expect(shades[0]).toHaveProperty('depthAffinities');
		expect(shades[0]).toHaveProperty('undertoneAffinities');
	});

	it('filters local catalog entries by depth and undertone', async () => {
		databaseMock.isDatabaseConfigured.mockReturnValue(false);

		const shades = await listShadeCatalog({ depth: 'fair', undertone: 'cool' });

		expect(shades.length).toBeGreaterThan(0);
		expect(shades.every((shade) => shade.depthAffinities.includes('fair'))).toBe(true);
		expect(shades.every((shade) => shade.undertoneAffinities.includes('cool'))).toBe(true);
	});

	it('keeps local product links even with a database configured', async () => {
		databaseMock.isDatabaseConfigured.mockReturnValue(true);
		const shades = await listShadeCatalog({ depth: 'light' });
		expect(databaseMock.queryRows).not.toHaveBeenCalled();
		expect(shades.length).toBeGreaterThan(0);
		expect(shades.every(s => s.productUrl.startsWith('https://'))).toBe(true);
	});
});
