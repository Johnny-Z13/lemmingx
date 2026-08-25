export interface Site3SandZone {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly paintRadius: number;
}

/** A forgiving snap target over the only obstacle in Site 3. */
export const SITE3_SAND_ZONE: Site3SandZone = {
  x: 448,
  y: 350,
  width: 76,
  height: 88,
  paintRadius: 48,
};

export function isInSite3SandZone(x: number, y: number): boolean {
  const zone = SITE3_SAND_ZONE;
  return x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height;
}
