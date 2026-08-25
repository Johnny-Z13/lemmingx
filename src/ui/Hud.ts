import type { CrewSpawnMode, Lemming, SimulationState, Skill, WorldEntityKind } from '../sim/types';
import { ALL_SKILLS } from '../sim/types';
import { SKILL_DEFS } from '../sim/skills/registry';
import { MATERIAL, type Terrain } from '../sim/Terrain';
import { colorToCss, skillPalette, type CrewPalette } from '../render/lemmingIdentity';
import { createElement as createLucideIcon, DoorOpen, Hand, Maximize2, Minus, Warehouse, type IconNode } from 'lucide';
import { IS_MOBILE_DEVICE } from '../deviceProfile';
import { CREW_SALVAGER_TEXTURE_PATH, salvagerHudFrame } from '../render/CrewSpriteRenderer';
import { ToolHoldLabel } from './ToolHoldLabel';

/** Terrain paint tools — hotkeys mirror the skill row on the bottom letter row. */
export type TerrainBrush = 'water' | 'sand' | 'dirt' | 'wood' | 'fire' | 'erase' | 'bomb';

export const TERRAIN_TOOLS: readonly {
  kind: TerrainBrush;
  label: string;
  hotkey: string;
  color: number;
  openOnly?: boolean;
}[] = [
  { kind: 'water', label: 'Water', hotkey: 'z', color: 0x247ba4 },
  { kind: 'sand', label: 'Sand', hotkey: 'x', color: 0xd4a84a },
  { kind: 'dirt', label: 'Dirt', hotkey: 'c', color: 0x49352a },
  { kind: 'wood', label: 'Wood', hotkey: 'v', color: 0x7a4c2d },
  { kind: 'fire', label: 'Fire', hotkey: 'g', color: 0xff6a2a },
  { kind: 'erase', label: 'Erase', hotkey: 'b', color: 0x59617a },
  { kind: 'bomb', label: 'Bomb', hotkey: 'm', color: 0xff7a3a, openOnly: true },
] as const;

export type HudEvents = {
  onSelectSkill: (skill: Skill) => void;
  /** Leave the pre-release planning phase and open the hatch clock. */
  onStart?: () => void;
  /** Pre-load hatch queue with selected skill (consumes stock). */
  onEnqueueRelease?: () => void;
  /** Pre-load one seeded-random available role and reveal it in the queue. */
  onEnqueueRandomRelease?: () => void;
  onPopQueue?: () => void;
  onNuke: () => void;
  onReleaseRate: (delta: number) => void;
  onRestart: () => void;
  onOpenOptions: () => void;
  onCycleSpeed: () => void;
  /** Arm, commit, or cancel the limited cinematic crew intervention. */
  onArmHeroMove?: () => void;
  onCommitHeroMove?: () => void;
  onCancelHeroMove?: () => void;
  onNext?: () => void;
  onLevelSelect?: () => void;
  onRewardedHint?: () => void;
  onRewardedDouble?: () => void;
  onMinimapControlStart?: () => void;
  onMinimapJump?: (fractionX: number, fractionY: number) => void;
  onMinimapControlEnd?: () => void;
  onDebugLabelsChange?: (enabled: boolean) => void;
  /** Arm a terrain paint brush (limited charges or open-toolbox infinite). */
  onSelectBrush?: (kind: TerrainBrush) => void;
  /** Arm a placeable authored entity in a prototype playset. */
  onSelectWorldTool?: (kind: WorldEntityKind) => void;
  /** Complete a pointer drag from the crew tray at viewport coordinates. */
  onDropCrew?: (skill: Skill, clientX: number, clientY: number) => void;
  /** Complete a pointer drag from the World row at viewport coordinates. */
  onDropWorldTool?: (kind: WorldEntityKind, clientX: number, clientY: number) => void;
};

/** Everything the minimap needs to draw one frame, in level coordinates. */
export interface MinimapData {
  terrain: Terrain;
  lemmings: ReadonlyArray<Lemming>;
  camera: { x: number; y: number; width: number; height: number };
  width: number;
  height: number;
}

/** Extra read-only display info the scene feeds the HUD each frame. */
export interface HudView {
  paused: boolean;
  planning: boolean;
  /** The opening site withholds time controls until the first order lands. */
  showSpeed: boolean;
  /** Some onboarding sites hide release until their world choice lands. */
  showStart: boolean;
  startLabel: string;
  showMission: boolean;
  compactMission: boolean;
  speed: number;
  salvage: number;
  atlasFound: number;
  atlasTotal: number;
  nukeReady: boolean;
  hoveredJob: string | null;
  levelName: string;
  objective: string;
  hint: string;
  hasNextLevel: boolean;
  /** Player meta navigation and score currencies stay hidden through onboarding. */
  showWorkshop: boolean;
  signalLampActive: boolean;
  deeperHint: string;
  freeDeeperHint: boolean;
  rewardedHintAvailable: boolean;
  rewardedDoubleAmount: number;
  /** Armed terrain brush, or null when assigning skills. */
  brush: TerrainBrush | null;
  /** Selected role to place from a tray-drop prototype. */
  crewPlacement: Skill | null;
  /** Selected authored entity to place in the world. */
  worldTool: WorldEntityKind | null;
  /** World entities lock once a prototype run has started. */
  canPlaceWorldEntities: boolean;
  /** Contextual planning coach; null for ordinary campaign levels. */
  prompt: string | null;
  /** Whether this level exposes the terrain toolbar at all. */
  hasTerrainTools: boolean;
  /** Short live-play onboarding cue; null once the taught action succeeds. */
  actionCue: string | null;
  heroMove: {
    phase: 'idle' | 'armed' | 'focused' | 'resolving';
    charges: number;
    visible: boolean;
    canArm: boolean;
    skillLabel: string;
    crewLabel: string | null;
  };
  minimap: MinimapData | null;
}

/** Minimap display width in CSS px; height follows the level's aspect. */
const MINIMAP_WIDTH = 180;
/** Terrain layer redraw interval — dots/camera redraw every frame regardless. */
const MINIMAP_TERRAIN_MS = 100;
// Resolve before assigning to a CSS custom property: relative url() values
// otherwise inherit the built stylesheet's /assets/ directory as their base.
const CREW_SALVAGER_HUD_URL = new URL(
  `${import.meta.env.BASE_URL}${CREW_SALVAGER_TEXTURE_PATH}`,
  document.baseURI,
).href;

function terrainToolIconUrl(kind: TerrainBrush): string {
  return new URL(
    `${import.meta.env.BASE_URL}assets/terrain-tools/${kind}.png`,
    document.baseURI,
  ).href;
}

const SKILLS = ALL_SKILLS.map((skill) => ({
  skill,
  label: SKILL_DEFS[skill].label,
  icon: SKILL_DEFS[skill].icon,
  hotkey: SKILL_DEFS[skill].hotkey,
  palette: skillPalette(skill),
}));

const WORLD_TOOLS: Record<WorldEntityKind, { label: string; icon: IconNode; color: string }> = {
  hatch: { label: 'Hatch', icon: Warehouse, color: '#ffd96b' },
  exit: { label: 'Exit', icon: DoorOpen, color: '#78ffd6' },
};

function crewIconMarkup(palette: CrewPalette | null, skill?: Skill): string {
  const atlasFrame = skill ? salvagerHudFrame(skill) : 0;
  const column = atlasFrame % 8;
  const row = Math.floor(atlasFrame / 8);
  const className = `hud__crew-icon is-keyart-family${palette ? '' : ' is-random'}`;
  const color = palette ? colorToCss(palette.hair) :
    'linear-gradient(90deg,#ffd24d 0 33%,#ff7aa8 33% 66%,#2ee6c8 66%)';
  const style = ` style="--crew-color:${color};--crew-atlas:url('${CREW_SALVAGER_HUD_URL}');` +
    `--crew-atlas-x:${-column * 32}px;--crew-atlas-y:${-row * 32}px"`;
  const skillData = skill ? ` data-skill="${skill}"` : '';
  return `<span class="${className}"${style}${skillData} aria-hidden="true"></span>`;
}

function formatTime(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly statusBar: HTMLDivElement;
  private readonly mission: HTMLElement;
  private readonly missionObjective: HTMLElement;
  private readonly missionHint: HTMLParagraphElement;
  private readonly missionPrompt: HTMLParagraphElement;
  private readonly missionStart: HTMLButtonElement;
  private readonly actionCue: HTMLDivElement;
  private readonly dock: HTMLDivElement;
  private readonly toolHoldLabel: ToolHoldLabel;
  private readonly dragHandle: HTMLButtonElement;
  private readonly collapseButton: HTMLButtonElement;
  private collapsed = false;
  private dockAnchor: { x: number; y: number } | null = null;
  private expandedDockSize: { width: number; height: number } | null = null;
  private dockDrag: {
    startX: number;
    startY: number;
    anchorX: number;
    anchorY: number;
  } | null = null;
  private trayDrag: {
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
    button: HTMLButtonElement;
    onDrop: (clientX: number, clientY: number) => void;
  } | null = null;
  private readonly suppressedTrayClicks = new WeakSet<HTMLButtonElement>();
  private readonly skillButtons = new Map<Skill, HTMLButtonElement>();
  private readonly releaseValue: HTMLSpanElement;
  private readonly nukeButton: HTMLButtonElement;
  private readonly pauseButton: HTMLButtonElement;
  private readonly speedButton: HTMLButtonElement;
  private readonly heroButton: HTMLButtonElement;
  private readonly heroPanel: HTMLDivElement;
  private heroPanelKey = '';
  private readonly debugLabelsButton?: HTMLButtonElement;
  private readonly randomButton: HTMLButtonElement;
  private readonly queueButton: HTMLButtonElement;
  private readonly unqueueButton: HTMLButtonElement;
  private readonly queueBar: HTMLDivElement;
  private readonly terrainButtons = new Map<TerrainBrush, HTMLButtonElement>();
  private readonly terrainBar: HTMLDivElement;
  private readonly worldButtons = new Map<WorldEntityKind, HTMLButtonElement>();
  private readonly worldBar: HTMLDivElement;
  private readonly openToolbox: boolean;
  private readonly freePlay: boolean;
  private readonly spawnMode: CrewSpawnMode;
  private readonly worldTools: readonly WorldEntityKind[];
  private readonly playerBuild: boolean;
  private debugLabels: boolean;
  private readonly overlay: HTMLDivElement;
  private readonly minimap: HTMLCanvasElement;
  private minimapPointerId: number | null = null;
  /** Offscreen terrain layer so the cell sweep runs at ~10 Hz, not 60. */
  private readonly minimapTerrain = document.createElement('canvas');
  private minimapTerrainAt = 0;
  private readonly events: HudEvents;
  private readonly handleDockMouseMove = (e: MouseEvent) => this.moveDock(e);
  private readonly handleDockMouseUp = () => this.endDockDrag();
  private readonly handleTrayPointerMove = (e: PointerEvent) => this.moveTrayDrag(e);
  private readonly handleTrayPointerUp = (e: PointerEvent) => this.endTrayDrag(e);
  private readonly handleViewportResize = () => {
    if (this.dockAnchor) this.setDockAnchor(this.dockAnchor.x, this.dockAnchor.y);
  };

  constructor(
    events: HudEvents,
    opts?: {
      openToolbox?: boolean;
      freePlay?: boolean;
      debugLabels?: boolean;
      allowDebugLabels?: boolean;
      spawnMode?: CrewSpawnMode;
      worldTools?: readonly WorldEntityKind[];
      playerBuild?: boolean;
      availableSkills?: readonly Skill[];
      availableTerrainTools?: readonly TerrainBrush[];
    },
  ) {
    this.events = events;
    this.openToolbox = opts?.openToolbox ?? false;
    this.freePlay = opts?.freePlay ?? false;
    this.spawnMode = opts?.spawnMode ?? 'automatic-hatch';
    this.worldTools = opts?.worldTools ?? [];
    this.playerBuild = opts?.playerBuild ?? false;
    this.debugLabels = opts?.debugLabels ?? false;
    this.root = document.createElement('div');
    this.root.className = this.playerBuild ? 'hud hud--player' : 'hud';
    this.toolHoldLabel = new ToolHoldLabel(this.root);

    // --- Top status bar: level name + live counters + timer ---
    this.statusBar = document.createElement('div');
    this.statusBar.className = 'hud__status';
    this.root.append(this.statusBar);

    // --- Pre-release mission briefing; controls remain usable for planning. ---
    this.mission = document.createElement('section');
    this.mission.className = 'hud__mission';
    this.mission.setAttribute('aria-label', 'Level briefing');
    this.mission.innerHTML =
      `<span class="hud__mission-kicker">${this.spawnMode === 'tray-drop' ? 'Compose the drop' : this.worldTools.length > 0 ? 'Build before release' : 'Plan before release'}</span>` +
      '<strong class="hud__mission-objective"></strong>' +
      '<p class="hud__mission-prompt"></p>' +
      '<p class="hud__mission-hint"></p>';
    this.missionObjective = this.mission.querySelector('.hud__mission-objective') as HTMLElement;
    this.missionPrompt = this.mission.querySelector('.hud__mission-prompt') as HTMLParagraphElement;
    this.missionHint = this.mission.querySelector('.hud__mission-hint') as HTMLParagraphElement;
    const startLabel = this.playerBuild && IS_MOBILE_DEVICE ? 'Play' : 'Start run';
    this.missionStart = this.makeButton(startLabel, 'Start run (Space)', () => events.onStart?.());
    this.missionStart.className = 'hud__btn hud__primary hud__mission-start';
    this.mission.append(this.missionStart);
    this.root.append(this.mission);

    this.actionCue = document.createElement('div');
    this.actionCue.className = 'hud__action-cue';
    this.actionCue.setAttribute('role', 'status');
    this.actionCue.setAttribute('aria-live', 'polite');
    this.actionCue.hidden = true;
    this.root.append(this.actionCue);

    this.heroPanel = document.createElement('div');
    this.heroPanel.className = 'hud__hero-panel';
    this.heroPanel.hidden = true;
    this.root.append(this.heroPanel);

    // --- Bottom control dock ---
    const dock = document.createElement('div');
    dock.className = 'hud__dock';

    const bar = document.createElement('div');
    bar.className = 'hud__bar';

    const windowControls = document.createElement('div');
    windowControls.className = 'hud__window-controls';

    this.dragHandle = this.makeIconButton(Hand, 'Drag control panel', () => {});
    this.dragHandle.className = 'hud__btn hud__drag-handle';
    this.dragHandle.addEventListener('mousedown', (e) => this.beginDockDrag(e));
    window.addEventListener('mousemove', this.handleDockMouseMove);
    window.addEventListener('mouseup', this.handleDockMouseUp);
    window.addEventListener('pointermove', this.handleTrayPointerMove);
    window.addEventListener('pointerup', this.handleTrayPointerUp);
    this.dragHandle.addEventListener('keydown', (e) => this.moveDockWithKeyboard(e));

    this.collapseButton = this.makeIconButton(Minus, 'Hide controls (H)', () => this.toggleCollapsed());
    this.collapseButton.className = 'hud__btn hud__collapse';
    this.collapseButton.setAttribute('aria-expanded', 'true');
    windowControls.append(this.dragHandle, this.collapseButton);
    windowControls.hidden = this.playerBuild;

    const tools = document.createElement('div');
    tools.className = 'hud__tools hud__tools--crew';
    tools.innerHTML = '<span class="hud__bar-label">Crew</span>';
    const availableSkills = opts?.availableSkills ?? ALL_SKILLS;
    for (const skill of availableSkills) {
      const item = SKILLS.find((candidate) => candidate.skill === skill);
      if (!item) continue;
      const button = document.createElement('button');
      button.className = 'hud__tool';
      button.type = 'button';
      button.title = `${item.label} (${item.hotkey})`;
      button.setAttribute('aria-label', item.label);
      this.toolHoldLabel.attach(button, item.label);
      button.dataset.skill = item.skill;
      button.dataset.dragSource = String(this.spawnMode === 'tray-drop');
      button.innerHTML =
        `<span class="hud__hotkey">${item.hotkey}</span>` +
        crewIconMarkup(item.palette, item.skill) +
        `<span class="hud__tool-name">${item.label}</span>` +
        `<span class="hud__stock">0</span>`;
      button.addEventListener('click', (e) => {
        if (this.consumeSuppressedTrayClick(button)) {
          e.preventDefault();
          return;
        }
        events.onSelectSkill(item.skill);
      });
      if (this.spawnMode === 'automatic-hatch') {
        button.addEventListener('dblclick', () => events.onEnqueueRelease?.());
      } else {
        button.title = `Drag ${item.label} into the world, or click then place (${item.hotkey})`;
        this.installTrayDrag(button, (clientX, clientY) => events.onDropCrew?.(item.skill, clientX, clientY));
      }
      tools.append(button);
      this.skillButtons.set(item.skill, button);
    }

    this.randomButton = document.createElement('button');
    this.randomButton.className = 'hud__tool hud__tool--random';
    this.randomButton.type = 'button';
    this.randomButton.title = 'Queue random crew type';
    this.randomButton.setAttribute('aria-label', 'Queue random crew type');
    this.toolHoldLabel.attach(this.randomButton, 'Random');
    this.randomButton.innerHTML =
      '<span class="hud__hotkey">?</span>' + crewIconMarkup(null) +
      '<span class="hud__tool-name">Random</span><span class="hud__stock">↧</span>';
    this.randomButton.addEventListener('click', () => events.onEnqueueRandomRelease?.());
    this.randomButton.hidden = this.playerBuild || this.spawnMode === 'tray-drop';
    tools.append(this.randomButton);

    this.queueButton = this.makeButton('⬇ Queue (Q)', 'Add selected skill to hatch queue', () => events.onEnqueueRelease?.());
    this.queueButton.className = 'hud__btn';
    this.queueButton.hidden = this.playerBuild || this.spawnMode === 'tray-drop';
    this.unqueueButton = this.makeButton('⬆', 'Remove last from hatch queue', () => events.onPopQueue?.());
    this.unqueueButton.className = 'hud__btn';
    this.unqueueButton.hidden = this.playerBuild || this.spawnMode === 'tray-drop';
    tools.append(this.queueButton, this.unqueueButton);

    // --- Prototype world entities: real authored things, not canvas-only ghosts. ---
    this.worldBar = document.createElement('div');
    this.worldBar.className = 'hud__tools hud__tools--world';
    this.worldBar.hidden = this.worldTools.length === 0;
    this.worldBar.innerHTML = '<span class="hud__bar-label">World</span>';
    for (const kind of this.worldTools) {
      const def = WORLD_TOOLS[kind];
      const button = document.createElement('button');
      button.className = 'hud__tool hud__world-tool';
      button.type = 'button';
      button.dataset.dragSource = 'true';
      button.title = `Drag ${def.label} into the world, or click then place`;
      button.setAttribute('aria-label', def.label);
      this.toolHoldLabel.attach(button, def.label);
      const icon = createLucideIcon(def.icon);
      icon.setAttribute('width', '20');
      icon.setAttribute('height', '20');
      icon.setAttribute('stroke-width', '2');
      icon.setAttribute('aria-hidden', 'true');
      icon.style.color = def.color;
      const label = document.createElement('span');
      label.className = 'hud__tool-name';
      label.textContent = def.label;
      const action = document.createElement('span');
      action.className = 'hud__stock';
      action.textContent = 'PLACE';
      button.append(icon, label, action);
      button.addEventListener('click', (e) => {
        if (this.consumeSuppressedTrayClick(button)) {
          e.preventDefault();
          return;
        }
        events.onSelectWorldTool?.(kind);
      });
      this.installTrayDrag(button, (clientX, clientY) => events.onDropWorldTool?.(kind, clientX, clientY));
      this.worldBar.append(button);
      this.worldButtons.set(kind, button);
    }

    // --- Terrain toolbar: paint the living world (limited charges / open ∞) ---
    this.terrainBar = document.createElement('div');
    this.terrainBar.className = 'hud__tools hud__tools--terrain';
    this.terrainBar.innerHTML = '<span class="hud__bar-label">Terrain</span>';
    const availableTerrainTools = opts?.availableTerrainTools ?? TERRAIN_TOOLS.map(({ kind }) => kind);
    for (const tool of TERRAIN_TOOLS) {
      if (!availableTerrainTools.includes(tool.kind)) continue;
      if (tool.openOnly && !this.openToolbox) continue;
      const button = document.createElement('button');
      button.className = 'hud__tool';
      button.type = 'button';
      button.title = `${tool.label} (${tool.hotkey.toUpperCase()})`;
      button.setAttribute('aria-label', tool.label);
      this.toolHoldLabel.attach(button, tool.label);
      button.innerHTML =
        `<span class="hud__hotkey">${tool.hotkey.toUpperCase()}</span>` +
        `<img class="hud__terrain-icon" src="${terrainToolIconUrl(tool.kind)}" alt="" draggable="false">` +
        `<span class="hud__tool-name">${tool.label}</span>` +
        `<span class="hud__stock">0</span>`;
      button.addEventListener('click', () => events.onSelectBrush?.(tool.kind));
      this.terrainBar.append(button);
      this.terrainButtons.set(tool.kind, button);
    }

    const controls = document.createElement('div');
    controls.className = 'hud__controls';

    const release = document.createElement('div');
    release.className = 'hud__release';
    release.hidden = this.playerBuild || this.spawnMode === 'tray-drop';
    const minus = this.makeButton('−', 'Slower release rate', () => events.onReleaseRate(-5));
    this.releaseValue = document.createElement('span');
    this.releaseValue.className = 'hud__release-value';
    const plus = this.makeButton('+', 'Faster release rate', () => events.onReleaseRate(5));
    release.append(minus, this.releaseValue, plus);

    this.pauseButton = this.makeButton('⚙', 'Pause / options', events.onOpenOptions);
    this.pauseButton.className = 'hud__btn hud__pause';
    this.speedButton = this.makeButton('⏩ 1×', 'Fast-forward (F)', events.onCycleSpeed);
    this.speedButton.className = 'hud__btn hud__speed';
    this.heroButton = this.makeButton('★ Hero', 'Arm a Hero Move (E)', () => events.onArmHeroMove?.());
    this.heroButton.className = 'hud__btn hud__hero';

    this.nukeButton = document.createElement('button');
    this.nukeButton.className = 'hud__btn hud__nuke';
    this.nukeButton.type = 'button';
    this.nukeButton.title = 'Nuke all (N)';
    this.nukeButton.innerHTML = '<span>☢ Nuke</span>';
    this.nukeButton.addEventListener('click', events.onNuke);

    const restartButton = this.makeButton(this.playerBuild ? '↻' : '⟲ Restart', 'Restart level (R)', events.onRestart);
    restartButton.className = 'hud__btn hud__restart';
    this.nukeButton.hidden = this.playerBuild;

    if (!this.playerBuild && (opts?.allowDebugLabels ?? true)) {
      this.debugLabelsButton = this.makeButton('Labels', 'Toggle debug labels (L)', () => {
        const enabled = !this.debugLabels;
        this.setDebugLabels(enabled);
        events.onDebugLabelsChange?.(enabled);
      });
      this.debugLabelsButton.className = 'hud__btn hud__debug-labels';
      this.setDebugLabels(this.debugLabels);
    }

    controls.append(
      release,
      this.pauseButton,
      this.speedButton,
      this.heroButton,
      this.nukeButton,
      restartButton,
    );
    if (this.debugLabelsButton) controls.append(this.debugLabelsButton);
    const toolRail = document.createElement('div');
    toolRail.className = 'hud__tool-rail';
    toolRail.append(tools, this.worldBar, this.terrainBar);
    const panelContent = document.createElement('div');
    panelContent.className = 'hud__panel-content';
    panelContent.append(toolRail, controls);
    bar.append(panelContent, windowControls);
    dock.append(bar);
    this.dock = dock;
    this.root.append(dock);

    this.queueBar = document.createElement('div');
    this.queueBar.className = 'hud__queue';
    this.root.append(this.queueBar);

    // --- Minimap (scrolling levels only) ---
    this.minimap = document.createElement('canvas');
    this.minimap.className = 'hud__minimap';
    this.minimap.hidden = true;
    this.minimap.addEventListener('pointerdown', (e) => {
      if (this.minimapPointerId !== null) return;
      e.preventDefault();
      this.minimapPointerId = e.pointerId;
      this.minimap.setPointerCapture(e.pointerId);
      this.events.onMinimapControlStart?.();
      this.minimapJump(e);
    });
    this.minimap.addEventListener('pointermove', (e) => {
      if (this.minimapPointerId === e.pointerId && this.minimap.hasPointerCapture(e.pointerId)) this.minimapJump(e);
    });
    const endMinimapControl = (e: PointerEvent) => {
      if (this.minimapPointerId !== e.pointerId) return;
      this.minimapPointerId = null;
      if (this.minimap.hasPointerCapture(e.pointerId)) this.minimap.releasePointerCapture(e.pointerId);
      this.events.onMinimapControlEnd?.();
    };
    this.minimap.addEventListener('pointerup', endMinimapControl);
    this.minimap.addEventListener('pointercancel', endMinimapControl);
    this.minimap.addEventListener('lostpointercapture', endMinimapControl);
    this.root.append(this.minimap);

    // --- Win/lose overlay (hidden until outcome resolves) ---
    this.overlay = document.createElement('div');
    this.overlay.className = 'hud__overlay';
    this.overlay.hidden = true;
    this.root.append(this.overlay);

    document.body.append(this.root);
    window.addEventListener('resize', this.handleViewportResize);
  }

  /** Full-width edge chrome reserved from ordinary route framing. */
  gameplayEdgeOcclusions(): DOMRect[] {
    return [this.statusBar, this.dock]
      .filter((element) => !element.hidden && element.getClientRects().length > 0)
      .map((element) => element.getBoundingClientRect());
  }

  /** Every visible canvas overlay that event attention must avoid by shape. */
  gameplayOcclusions(): DOMRect[] {
    return [
      this.statusBar,
      this.mission,
      this.actionCue,
      this.heroPanel,
      this.dock,
      this.queueBar,
      this.minimap,
      this.toolHoldLabel.element,
    ]
      .filter((element) => !element.hidden && element.getClientRects().length > 0)
      .map((element) => element.getBoundingClientRect());
  }

  /** Collapse the bottom bar to a slim pill so it stops occluding gameplay. */
  toggleCollapsed(): void {
    const anchor = this.currentDockAnchor();
    if (!this.collapsed) {
      const rect = this.dock.getBoundingClientRect();
      this.expandedDockSize = { width: rect.width, height: rect.height };
    }
    this.collapsed = !this.collapsed;
    this.dock.classList.toggle('is-collapsed', this.collapsed);
    this.setButtonIcon(this.collapseButton, this.collapsed ? Maximize2 : Minus);
    const label = this.collapsed ? 'Show controls (H)' : 'Hide controls (H)';
    this.collapseButton.title = label;
    this.collapseButton.setAttribute('aria-label', label);
    this.collapseButton.setAttribute('aria-expanded', String(!this.collapsed));
    this.setDockAnchor(anchor.x, anchor.y);
  }

  private beginDockDrag(e: MouseEvent): void {
    if (e.button !== 0) return;
    const anchor = this.currentDockAnchor();
    this.dockDrag = {
      startX: e.clientX,
      startY: e.clientY,
      anchorX: anchor.x,
      anchorY: anchor.y,
    };
    this.dragHandle.classList.add('is-dragging');
    e.preventDefault();
    e.stopPropagation();
  }

  private moveDock(e: MouseEvent): void {
    const drag = this.dockDrag;
    if (!drag) return;
    this.setDockAnchor(
      drag.anchorX + e.clientX - drag.startX,
      drag.anchorY + e.clientY - drag.startY,
    );
    e.preventDefault();
  }

  private endDockDrag(): void {
    if (!this.dockDrag) return;
    this.dockDrag = null;
    this.dragHandle.classList.remove('is-dragging');
  }

  private installTrayDrag(
    button: HTMLButtonElement,
    onDrop: (clientX: number, clientY: number) => void,
  ): void {
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || button.disabled) return;
      this.trayDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        button,
        onDrop,
      };
      button.setPointerCapture(e.pointerId);
    });
  }

  private moveTrayDrag(e: PointerEvent): void {
    const drag = this.trayDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 8) {
      drag.moved = true;
      drag.button.classList.add('is-dragging');
    }
    if (drag.moved) e.preventDefault();
  }

  private endTrayDrag(e: PointerEvent): void {
    const drag = this.trayDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    this.trayDrag = null;
    drag.button.classList.remove('is-dragging');
    if (drag.button.hasPointerCapture(e.pointerId)) drag.button.releasePointerCapture(e.pointerId);
    if (!drag.moved) return;
    this.suppressedTrayClicks.add(drag.button);
    window.setTimeout(() => this.suppressedTrayClicks.delete(drag.button), 0);
    drag.onDrop(e.clientX, e.clientY);
    e.preventDefault();
  }

  private consumeSuppressedTrayClick(button: HTMLButtonElement): boolean {
    if (!this.suppressedTrayClicks.has(button)) return false;
    this.suppressedTrayClicks.delete(button);
    return true;
  }

  private moveDockWithKeyboard(e: KeyboardEvent): void {
    const directions: Partial<Record<string, { x: number; y: number }>> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[e.key];
    if (!direction) return;
    const anchor = this.currentDockAnchor();
    const step = e.shiftKey ? 32 : 12;
    this.setDockAnchor(anchor.x + direction.x * step, anchor.y + direction.y * step);
    e.preventDefault();
    e.stopPropagation();
  }

  private currentDockAnchor(): { x: number; y: number } {
    const rect = this.collapseButton.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  private setDockAnchor(x: number, y: number): void {
    const dockRect = this.dock.getBoundingClientRect();
    const toggleRect = this.collapseButton.getBoundingClientRect();
    const margin = 8;
    const toggleOffsetX = toggleRect.left - dockRect.left + toggleRect.width / 2;
    const toggleOffsetY = toggleRect.top - dockRect.top + toggleRect.height / 2;
    const effectiveWidth = this.collapsed ? this.expandedDockSize?.width ?? dockRect.width : dockRect.width;
    const effectiveHeight = this.collapsed ? this.expandedDockSize?.height ?? dockRect.height : dockRect.height;
    const minX = toggleOffsetX + margin;
    const maxX = window.innerWidth - (effectiveWidth - toggleOffsetX) - margin;
    const clampedX = minX <= maxX
      ? Math.min(maxX, Math.max(minX, x))
      : Math.min(window.innerWidth - margin, Math.max(margin, x));
    const minY = toggleOffsetY + margin;
    const maxY = window.innerHeight - (effectiveHeight - toggleOffsetY) - margin;
    const clampedY = minY <= maxY
      ? Math.min(maxY, Math.max(minY, y))
      : Math.min(window.innerHeight - margin, Math.max(margin, y));

    this.dockAnchor = { x: clampedX, y: clampedY };
    this.dock.style.left = `${clampedX - toggleOffsetX}px`;
    this.dock.style.top = `${clampedY - toggleOffsetY}px`;
    this.dock.style.right = 'auto';
    this.dock.style.bottom = 'auto';
    this.dock.style.transform = 'none';
  }

  setDebugLabels(enabled: boolean): void {
    this.debugLabels = enabled;
    this.debugLabelsButton?.classList.toggle('is-active', enabled);
    this.debugLabelsButton?.setAttribute('aria-pressed', String(enabled));
    if (this.debugLabelsButton) this.debugLabelsButton.title = `Labels ${enabled ? 'on' : 'off'} (L)`;
  }

  private minimapJump(e: PointerEvent): void {
    const rect = this.minimap.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const fx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    this.events.onMinimapJump?.(fx, fy);
  }

  /** Redraw the minimap: cached terrain layer + live dots + camera rectangle. */
  private drawMinimap(data: MinimapData): void {
    const scale = MINIMAP_WIDTH / data.width;
    const height = Math.max(24, Math.round(data.height * scale));

    if (this.minimap.width !== MINIMAP_WIDTH || this.minimap.height !== height) {
      this.minimap.width = MINIMAP_WIDTH;
      this.minimap.height = height;
      this.minimapTerrain.width = MINIMAP_WIDTH;
      this.minimapTerrain.height = height;
      this.minimapTerrainAt = 0; // force a terrain redraw
    }

    const now = performance.now();
    if (now - this.minimapTerrainAt >= MINIMAP_TERRAIN_MS) {
      this.minimapTerrainAt = now;
      const tctx = this.minimapTerrain.getContext('2d');
      if (tctx) {
        tctx.clearRect(0, 0, MINIMAP_WIDTH, height);
        data.terrain.forEachSolidCell((x, y, w, h, material) => {
          tctx.fillStyle =
            material === MATERIAL.steel ? '#74808f' :
            material === MATERIAL.sand ? '#d4a84a' :
            material === MATERIAL.water ? '#247ba4' :
            material === MATERIAL.fire ? '#ff6a2a' :
            material === MATERIAL.wood ? '#7a4c2d' :
            material === MATERIAL.dirt ? '#49352a' : '#9f8a45';
          tctx.fillRect(x * scale, y * scale, Math.max(1, w * scale), Math.max(1, h * scale));
        });
      }
    }

    const ctx = this.minimap.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, MINIMAP_WIDTH, height);
    ctx.drawImage(this.minimapTerrain, 0, 0);

    ctx.fillStyle = '#9ef7c3';
    for (const l of data.lemmings) {
      if (l.state === 'dead' || l.state === 'exited') continue;
      ctx.fillRect(l.x * scale - 1, l.y * scale - 1, 2, 2);
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      data.camera.x * scale + 0.5,
      data.camera.y * scale + 0.5,
      data.camera.width * scale - 1,
      data.camera.height * scale - 1,
    );
  }

  private makeButton(text: string, title: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  private makeIconButton(icon: IconNode, title: string, onClick: () => void): HTMLButtonElement {
    const button = this.makeButton('', title, onClick);
    this.setButtonIcon(button, icon);
    return button;
  }

  private setButtonIcon(button: HTMLButtonElement, icon: IconNode): void {
    const svg = createLucideIcon(icon);
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('aria-hidden', 'true');
    button.replaceChildren(svg);
  }

  update(state: SimulationState, view: HudView): void {
    const pct = Math.round((state.saved / Math.max(1, state.totalLemmings)) * 100);
    const timer =
      state.timeRemainingMs !== null
        ? `<span class="hud__timer${state.timeRemainingMs < 15000 ? ' is-low' : ''}">⏱ ${formatTime(state.timeRemainingMs)}</span>`
        : '';
    const salvage = view.showWorkshop && view.salvage > 0
      ? `<span class="hud__stat hud__salvage">Salvage <strong>${view.salvage}</strong></span>`
      : '';
    this.statusBar.innerHTML = this.playerBuild && !this.freePlay
      ? `<span class="hud__level">${view.levelName}</span>` +
        `<span class="hud__stat">Saved <strong>${state.saved}/${state.targetSaved}</strong></span>` +
        salvage +
        timer
      : this.freePlay
      ? `<span class="hud__level">${view.levelName}</span>` +
        '<span class="hud__stat hud__stat--pct"><strong>Free Play</strong></span>' +
        `<span class="hud__stat">Crew <strong>${state.spawned}/${state.totalLemmings}</strong></span>` +
        `<span class="hud__stat">Saved <strong>${state.saved}</strong></span>` +
        `<span class="hud__stat">Lost <strong>${state.lost}</strong></span>`
      : `<span class="hud__level">${view.levelName}</span>` +
        `<span class="hud__stat hud__stat--pct">Success <strong>${pct}%</strong></span>` +
        `<span class="hud__stat">Quota <strong>${state.saved}/${state.targetSaved}</strong></span>` +
        `<span class="hud__stat">Out <strong>${state.spawned}/${state.totalLemmings}</strong></span>` +
        `<span class="hud__stat">Lost <strong>${state.lost}</strong></span>` +
        timer;

    this.mission.hidden = !view.planning || !view.showMission;
    this.mission.classList.toggle('is-release-only', view.compactMission);
    if (view.planning && view.showMission) {
      this.missionObjective.textContent = view.objective;
      this.missionPrompt.hidden = view.prompt === null;
      this.missionPrompt.textContent = view.prompt ?? '';
      this.missionHint.textContent = view.hint;
    }
    this.missionStart.hidden = !view.showStart;
    this.missionStart.textContent = view.startLabel;
    this.actionCue.hidden = view.actionCue === null;
    this.actionCue.textContent = view.actionCue ?? '';

    const running = state.outcome === 'running';
    const hero = view.heroMove;
    this.heroButton.hidden = this.freePlay || !hero.visible && hero.phase === 'idle';
    this.heroButton.disabled = !running || view.planning || view.paused || !hero.canArm || hero.phase !== 'idle';
    this.heroButton.textContent = `★ ${hero.charges}`;
    this.heroButton.classList.toggle('is-active', hero.phase !== 'idle');
    this.heroPanel.hidden = hero.phase === 'idle';
    this.heroPanel.dataset.phase = hero.phase;
    const heroPanelKey = `${hero.phase}:${hero.skillLabel}:${hero.crewLabel ?? ''}`;
    if (heroPanelKey !== this.heroPanelKey) {
      this.heroPanelKey = heroPanelKey;
      if (hero.phase === 'armed') {
        this.heroPanel.innerHTML = `<strong>Hero Move</strong><span>Tap a crew member for a precise ${hero.skillLabel}.</span><button type="button" data-hero-cancel>Cancel</button>`;
      } else if (hero.phase === 'focused') {
        this.heroPanel.innerHTML = `<strong>${hero.crewLabel ?? 'Crew member'} · ${hero.skillLabel}</strong><span>Commit one world beat?</span><button class="hud__hero-clock" type="button" data-hero-commit>⏱ Commit</button><button type="button" data-hero-cancel>Cancel</button>`;
      } else if (hero.phase === 'resolving') {
        this.heroPanel.innerHTML = `<strong>Move committed</strong><span>The world advances…</span>`;
      } else {
        this.heroPanel.innerHTML = '';
      }
      this.heroPanel.querySelector('[data-hero-commit]')?.addEventListener('click', () => this.events.onCommitHeroMove?.());
      this.heroPanel.querySelector('[data-hero-cancel]')?.addEventListener('click', () => this.events.onCancelHeroMove?.());
    }

    this.releaseValue.textContent = `Rate ${state.releaseRate}`;

    for (const [skill, button] of this.skillButtons) {
      const stock = button.querySelector('.hud__stock');
      if (stock) {
        stock.textContent = this.spawnMode === 'tray-drop'
          ? String(Math.max(0, state.totalLemmings - state.spawned))
          : this.openToolbox ? '∞' : String(state.skills[skill]);
      }
      button.classList.toggle(
        'is-active',
        skill === (this.spawnMode === 'tray-drop' ? view.crewPlacement : state.selectedSkill) &&
          !view.brush &&
          view.worldTool === null,
      );
      button.disabled =
        !running ||
        (this.spawnMode === 'tray-drop' && state.spawned >= state.totalLemmings) ||
        (!this.openToolbox && state.skills[skill] <= 0);
    }
    const releaseSlots = state.totalLemmings - state.spawned - state.hatchQueue.length;
    const hasRandomRole = this.openToolbox || ALL_SKILLS.some((skill) => state.skills[skill] > 0);
    this.randomButton.disabled = !running || releaseSlots <= 0 || !hasRandomRole;
    this.queueButton.disabled = !running || releaseSlots <= 0;
    this.unqueueButton.disabled = !running || state.hatchQueue.length === 0;

    for (const [kind, button] of this.worldButtons) {
      button.classList.toggle('is-active', view.worldTool === kind);
      button.disabled = !running || !view.canPlaceWorldEntities;
    }

    this.nukeButton.disabled = !view.nukeReady;
    this.pauseButton.classList.toggle('is-active', view.paused && !view.planning);
    this.pauseButton.hidden = false;
    this.pauseButton.textContent = '⚙';
    const pauseLabel = view.planning ? 'Options (Space starts the run)' : 'Pause / options (Space)';
    this.pauseButton.title = pauseLabel;
    this.pauseButton.setAttribute('aria-label', pauseLabel);
    const nextSpeed = view.speed >= 3 ? 1 : view.speed + 1;
    const speedLabel = `Fast-forward ${view.speed}× (F); next ${nextSpeed}×`;
    this.speedButton.textContent = `⏩ ${view.speed}×`;
    this.speedButton.hidden = !view.showSpeed;
    this.speedButton.title = speedLabel;
    this.speedButton.setAttribute('aria-label', speedLabel);
    this.speedButton.classList.toggle('is-active', view.speed > 1);

    // Hatch queue strip
    if (!this.playerBuild && this.spawnMode === 'automatic-hatch' && state.hatchQueue.length > 0) {
      this.queueBar.hidden = false;
      this.queueBar.innerHTML =
        '<span class="hud__queue-label">Hatch queue</span>' +
        state.hatchQueue.map((s) => `<span class="hud__queue-chip">${SKILL_DEFS[s].label}</span>`).join('');
    } else {
      this.queueBar.hidden = true;
      this.queueBar.innerHTML = '';
    }

    // Terrain toolbar (limited charges / open infinite)
    this.terrainBar.hidden = !view.hasTerrainTools;
    if (view.hasTerrainTools) {
      for (const [kind, button] of this.terrainButtons) {
        const stockEl = button.querySelector('.hud__stock');
        const infinite = this.openToolbox;
        const stock = kind === 'bomb' ? 0 : state.landscape[kind];
        if (stockEl) stockEl.textContent = infinite ? '∞' : String(stock);
        button.classList.toggle('is-active', view.brush === kind);
        button.disabled = !running || (!infinite && stock <= 0);
      }
    }

    this.minimap.hidden = view.minimap === null;
    if (view.minimap) this.drawMinimap(view.minimap);

    this.renderOverlay(state, view);
  }

  private renderOverlay(state: SimulationState, view: HudView): void {
    if (state.outcome === 'running') {
      this.overlay.hidden = true;
      this.overlay.innerHTML = '';
      return;
    }
    if (!this.overlay.hidden) return; // already built for this outcome

    const won = state.outcome === 'won';
    const pct = Math.round((state.saved / Math.max(1, state.totalLemmings)) * 100);
    const failureReason = state.timeRemainingMs === 0
      ? 'Time ran out before the route was safe.'
      : state.lost > state.totalLemmings - state.targetSaved
        ? 'Too many crew were lost.'
        : 'The route was still blocked.';
    const onboardingResult = this.playerBuild && !view.showWorkshop;
    const heading = onboardingResult
      ? won ? 'Route Clear!' : 'Try That Again'
      : won ? 'Site Secured!' : 'Route Failed';
    const score = onboardingResult ? '' : `<p class="hud__panel-pct">${pct}%</p>`;
    const summary = onboardingResult && won
      ? `${state.saved} crew reached safety.`
      : won ? 'You met the rescue quota.' : failureReason;
    const stats = onboardingResult
      ? `<span>Saved <strong>${state.saved}/${state.totalLemmings}</strong></span>` +
        (state.lost > 0 ? `<span>Lost <strong>${state.lost}</strong></span>` : '')
      : `<span>Saved <strong>${state.saved}/${state.totalLemmings}</strong></span>
          <span>Target <strong>${state.targetSaved}</strong></span>
          <span>Lost <strong>${state.lost}</strong></span>
          <span>Salvage <strong>${view.salvage}</strong></span>
          <span>Atlas <strong>${view.atlasFound}/${view.atlasTotal}</strong></span>`;
    this.overlay.hidden = false;
    this.overlay.innerHTML = `
      <div class="hud__panel ${won ? 'is-win' : 'is-lose'}">
        <h1>${heading}</h1>
        ${score}
        <p class="hud__panel-sub">${summary}</p>
        ${!won && view.signalLampActive ? `<p class="hud__panel-signal">SIGNAL LAMP · ${view.hint}</p>` : ''}
        <div class="hud__panel-stats">
          ${stats}
        </div>
        <div class="hud__panel-actions"></div>
      </div>`;
    const actions = this.overlay.querySelector('.hud__panel-actions') as HTMLDivElement;
    if (won && view.hasNextLevel && this.events.onNext) {
      const next = this.makeButton('NEXT SITE →', 'Next site', this.events.onNext);
      next.className = 'hud__btn hud__primary';
      actions.append(next);
    }
    const retry = this.makeButton(won ? 'Replay' : 'Try Again', 'Restart', this.events.onRestart);
    retry.className = `hud__btn${won ? '' : ' hud__primary'}`;
    actions.append(retry);
    if (!won) {
      const hint = this.makeButton('HINT', 'Show a free hint', () => {
        const existing = this.overlay.querySelector('.hud__panel-hint');
        if (existing) return;
        const text = document.createElement('p');
        text.className = 'hud__panel-hint';
        text.textContent = view.hint;
        this.overlay.querySelector('.hud__panel-sub')?.after(text);
        hint.disabled = true;
      });
      hint.className = 'hud__btn';
      actions.append(hint);
      if (view.freeDeeperHint) {
        const deeper = this.makeButton('DEEPER HINT', 'Show the next causal step', () => this.showDeeperHint(view.deeperHint));
        deeper.className = 'hud__btn';
        actions.append(deeper);
      } else if (view.rewardedHintAvailable && this.events.onRewardedHint) {
        const deeper = this.makeButton('VIDEO · DEEPER HINT', 'Optional rewarded video for a deeper hint', () => {
          deeper.disabled = true;
          this.events.onRewardedHint?.();
        });
        deeper.className = 'hud__btn hud__rewarded';
        actions.append(deeper);
      }
    }
    if (won && view.rewardedDoubleAmount > 0 && this.events.onRewardedDouble) {
      const double = this.makeButton(
        `VIDEO · DOUBLE +${view.rewardedDoubleAmount}`,
        `Optional rewarded video to add ${view.rewardedDoubleAmount} Salvage`,
        () => {
          double.disabled = true;
          this.events.onRewardedDouble?.();
        },
      );
      double.className = 'hud__btn hud__rewarded';
      actions.append(double);
    }
    if (this.events.onLevelSelect && (!this.playerBuild || view.showWorkshop)) {
      const select = this.makeButton(this.playerBuild ? 'WORKSHOP' : 'Level Select', this.playerBuild ? 'Open Workshop' : 'Back to level select (Esc)', this.events.onLevelSelect);
      select.className = 'hud__btn';
      select.hidden = this.playerBuild && !won;
      actions.append(select);
    }
  }

  showDeeperHint(text: string): void {
    if (this.overlay.hidden) return;
    let hint = this.overlay.querySelector<HTMLParagraphElement>('.hud__panel-deeper');
    if (!hint) {
      hint = document.createElement('p');
      hint.className = 'hud__panel-deeper';
      this.overlay.querySelector('.hud__panel-sub')?.after(hint);
    }
    hint.textContent = `Next step · ${text}`;
    for (const button of this.overlay.querySelectorAll<HTMLButtonElement>('.hud__rewarded')) button.disabled = true;
  }

  invalidateOutcome(): void {
    this.overlay.hidden = true;
    this.overlay.innerHTML = '';
  }

  destroy(): void {
    window.removeEventListener('mousemove', this.handleDockMouseMove);
    window.removeEventListener('mouseup', this.handleDockMouseUp);
    window.removeEventListener('resize', this.handleViewportResize);
    window.removeEventListener('pointermove', this.handleTrayPointerMove);
    window.removeEventListener('pointerup', this.handleTrayPointerUp);
    this.toolHoldLabel.destroy();
    this.root.remove();
  }
}
