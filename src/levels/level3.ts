import { Terrain } from '../sim/Terrain';
import type { LevelDefinition } from '../sim/types';

/**
 * Level 3 — "Shape the Way".
 * One broad sand pour turns the marked dirt wall into loose material. It
 * slumps into a walkable dune, teaching authored terrain before the campaign
 * introduces scrolling, sacrifice, or multi-tool combinations.
 */
export function createLevel3(): LevelDefinition {
  const terrain = new Terrain(960, 540, 6);

  terrain.fillRect(0, 430, 960, 110);
  terrain.fillRect(480, 382, 12, 48);

  return {
    name: 'Shape the Way',
    objective: 'Turn the marked dirt wall into a sand ramp.',
    hint: 'Pour once inside the glow. Loose sand will slump into a path.',
    width: 960,
    height: 540,
    spawn: { x: 80, y: 406 },
    exit: { x: 860, y: 386, width: 40, height: 44 },
    spawnIntervalMs: 1000,
    totalLemmings: 10,
    releaseRate: 50,
    minReleaseRate: 40,
    maxReleaseRate: 99,
    targetSaved: 7,
    caSeed: 33,
    sandEmitRatio: 0,
    openToolbox: false,
    landscape: { sand: 1 },
    skills: {
      climber: 0,
      floater: 0,
      bomber: 0,
      blocker: 0,
      builder: 0,
      basher: 0,
      miner: 0,
      digger: 0,
      swimmer: 0,
    },
    terrain,
  };
}
