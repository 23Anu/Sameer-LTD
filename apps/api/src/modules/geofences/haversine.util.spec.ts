import { haversineDistanceMeters } from './haversine.util';

describe('haversineDistanceMeters', () => {
  it('returns 0 for identical coordinates', () => {
    expect(haversineDistanceMeters(18.5204, 73.8567, 18.5204, 73.8567)).toBe(0);
  });

  it('computes ~111m for 0.001 degree latitude shift and >500m for 0.005 degree shift', () => {
    const inside = haversineDistanceMeters(18.5204, 73.8567, 18.521, 73.8567);
    expect(inside).toBeGreaterThan(60);
    expect(inside).toBeLessThan(75);

    const outside = haversineDistanceMeters(18.5204, 73.8567, 18.5254, 73.8567);
    expect(outside).toBeGreaterThan(500);
    expect(outside).toBeLessThan(600);
  });
});
