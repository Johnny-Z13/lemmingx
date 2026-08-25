import { describe, expect, it } from 'vitest';
import { createLevel3 } from '../src/levels/level3';
import { SITE3_SAND_ZONE, isInSite3SandZone } from '../src/onboarding/site3Sand';
import { GameSimulation } from '../src/sim/GameSimulation';

describe('Site 3 sand target', () => {
  it('is broad and rejects unrelated terrain', () => {
    const zone = SITE3_SAND_ZONE;
    expect(zone.width).toBeGreaterThanOrEqual(72);
    expect(zone.height).toBeGreaterThanOrEqual(72);
    expect(isInSite3SandZone(zone.x + zone.width / 2, zone.y + zone.height / 2)).toBe(true);
    expect(isInSite3SandZone(200, 400)).toBe(false);
  });

  it('turns the wall into a solvable dune with one snapped pour', () => {
    const sim = new GameSimulation(createLevel3());
    const zone = SITE3_SAND_ZONE;
    expect(sim.paintLandscape(
      zone.x + zone.width / 2,
      zone.y + zone.height / 2,
      zone.paintRadius,
      'sand',
    )).toBe(true);
    for (let i = 0; i < 20000 && sim.state.outcome === 'running'; i += 1) sim.step(16);
    expect(sim.state.outcome).toBe('won');
    expect(sim.state.saved).toBeGreaterThanOrEqual(sim.state.targetSaved);
  });
});
