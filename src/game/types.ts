export type GamePhase =
  | 'title'
  | 'transition'
  | 'playing'
  | 'paused'
  | 'evacuating'
  | 'victory'
  | 'collapsed';

export type DeckId =
  | 'command'
  | 'drilling'
  | 'turbine'
  | 'pontoon'
  | 'helideck';

export type ToolId = 'wrench' | 'foam' | 'welder' | 'emp';

export type CrisisKind =
  | 'breaker'
  | 'valve'
  | 'fire'
  | 'weld'
  | 'drone'
  | 'pump'
  | 'crew'
  | 'master_valve'
  | 'heli_evac';

export interface DeckDefinition {
  id: DeckId;
  index: number;
  nameTr: string;
  elevationY: number;
  exposed: boolean;
  spawn: [number, number, number];
  spawnYaw: number;
}

export interface WalkZone {
  id: string;
  deck: DeckId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  exposed: boolean;
}

export interface StairRamp {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
  exposed: boolean;
}

export interface DiegeticSnapshot {
  phase: GamePhase;
  currentDeck: DeckId;
  deckExposed: boolean;
  activeTool: ToolId;
  headlampOn: boolean;
  cameraMode: 'third' | 'first';
  /** 0 = dry sheltered, 1 = pouring storm rain */
  rainExposure: number;
  /** 0 = normal, 1 = intense flame heat nearby */
  heatIntensity: number;
  /** 0 = healthy/rested, 1 = exhausted/injured */
  strainIntensity: number;
  /** 0..1 wave spray flash */
  sprayFlash: number;
  /** 0..1 lightning flash */
  lightningFlash: number;
  /** 0..1 global platform pressure risk (drives audio & physical alarms) */
  globalPressure: number;
  /** Current focused interactable key glyph & short diegetic action name */
  promptKey: string | null;
  promptAction: string | null;
  promptToolMismatch: ToolId | null;
  promptProgress: number;
  /** Subtle radio dispatch (fades out automatically) */
  radioText: string | null;
  /** Resolved count vs total (used only for end-screen or optional pause menu) */
  resolvedCount: number;
  totalCrises: number;
  finaleUnlocked: boolean;
  muted: boolean;
  pointerLocked: boolean;
}

export const DECKS: DeckDefinition[] = [
  {
    id: 'command',
    index: 1,
    nameTr: 'Ana Kontrol Odası',
    elevationY: 14.0,
    exposed: false,
    spawn: [0, 14.0, -11.5],
    spawnYaw: 0,
  },
  {
    id: 'drilling',
    index: 2,
    nameTr: 'Açık Sondaj Güvertesi',
    elevationY: 10.0,
    exposed: true,
    spawn: [0, 10.0, -6.5],
    spawnYaw: 0,
  },
  {
    id: 'turbine',
    index: 3,
    nameTr: 'Türbin ve Jeneratör Dairesi',
    elevationY: 5.0,
    exposed: false,
    spawn: [0, 5.0, -7.0],
    spawnYaw: 0,
  },
  {
    id: 'pontoon',
    index: 4,
    nameTr: 'Su Altı Pompa Mahzeni',
    elevationY: -3.5,
    exposed: false,
    spawn: [0, -3.5, -5.5],
    spawnYaw: 0,
  },
  {
    id: 'helideck',
    index: 5,
    nameTr: 'Helikopter Pisti ve Gaz Kulesi',
    elevationY: 18.5,
    exposed: true,
    spawn: [-8.5, 18.5, 11.5],
    spawnYaw: -Math.PI * 0.25,
  },
];

export const TOOL_LABELS: Record<ToolId, { key: string; name: string }> = {
  wrench: { key: '1', name: 'Boru Anahtarı' },
  foam: { key: '2', name: 'Köpük Hortumu' },
  welder: { key: '3', name: 'Ark Kaynak' },
  emp: { key: '4', name: 'EMP Levye' },
};
