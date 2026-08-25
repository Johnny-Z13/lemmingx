export type Site2PourChoice = 'hydraulic-lock';

export interface Site2PourZone {
  readonly id: Site2PourChoice;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly paintRadius: number;
}

/** One deliberately generous Site 2 target. The opening teaches consequence,
 * not precision or route comparison: pour once, watch the lock fill, release. */
export const SITE2_POUR_ZONES: readonly Site2PourZone[] = [
  {
    id: 'hydraulic-lock',
    label: 'FILL',
    x: 470,
    y: 370,
    width: 80,
    height: 76,
    paintRadius: 66,
  },
] as const;

export function site2PourZoneAt(x: number, y: number): Site2PourZone | null {
  return SITE2_POUR_ZONES.find((zone) =>
    x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height
  ) ?? null;
}
