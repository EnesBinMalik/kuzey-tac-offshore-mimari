import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OffshoreAudioEngine } from './audio';
import { createEnesOzturkCharacter, EngineerCharacter } from './character';
import { createFlameMaterial } from './fireShader';
import { createStormOceanMaterial } from './oceanShader';
import { buildAnatoliaAlphaRig, RigBuildResult } from './rigBuilder';
import { LiveManometerTexture } from './textures';
import {
  CrisisKind,
  DECKS,
  DeckId,
  DiegeticSnapshot,
  GamePhase,
  StairRamp,
  ToolId,
  WalkZone,
} from './types';

interface CrisisNode {
  id: string;
  deck: DeckId;
  kind: CrisisKind;
  labelTr: string;
  requiredTool: ToolId | null;
  position: THREE.Vector3;
  basePosition: THREE.Vector3;
  radius: number;
  progress: number; // 0 -> 1
  duration: number;
  resolved: boolean;
  unlocked: boolean;
  unlocksId?: string;
  group: THREE.Group;
  wheelMesh?: THREE.Object3D;
  leverMesh?: THREE.Object3D;
  beaconMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
  manometer?: LiveManometerTexture;
  flameMats?: THREE.ShaderMaterial[];
  flameGroup?: THREE.Group;
  patrolCenter?: THREE.Vector3;
  patrolPhase?: number;
}

// Reusable module-scope math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class OffshoreEngine {
  private readonly container: HTMLElement;
  private readonly onSnapshot: (snap: DiegeticSnapshot) => void;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private audio = new OffshoreAudioEngine();
  private rig!: RigBuildResult;
  private character!: EngineerCharacter;
  private oceanMat!: THREE.ShaderMaterial;

  // Rain streak particles
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private readonly rainCount = 950;

  // Tool FX particle pool (foam / weld sparks)
  private fxPoints!: THREE.Points;
  private fxPositions!: Float32Array;
  private fxVelocities!: Float32Array;
  private fxLife!: Float32Array;
  private fxMat!: THREE.PointsMaterial;
  private weldLight!: THREE.PointLight;
  private readonly fxCount = 140;

  // Lighting
  private moonLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private lightningLight!: THREE.DirectionalLight;
  private readonly baseFogColor = new THREE.Color(0x07101b);

  // Crises
  private crises: CrisisNode[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  // Game & loop state
  private phase: GamePhase = 'title';
  private frameId = 0;
  private disposed = false;
  private lastPerfTime = 0;
  private elapsed = 0;
  private schematicTimer = 0;
  private snapshotTimer = 0;
  private transitionT = 0;
  private evacT = 0;

  // Opening Helideck hero framing looking toward Derrick & Flare Stack
  private readonly titleCamPos = new THREE.Vector3(-17.8, 21.8, 19.6);
  private readonly titleCamLook = new THREE.Vector3(2.8, 20.5, -2.5);

  // Storm state
  private lightningFlash = 0;
  private nextLightning = 6.5;
  private sprayFlash = 0;
  private nextSpray = 9.0;
  private globalPressure = 0.62;
  private windSway = 0;
  private lifeboatLaunched = false;
  private heliArrived = false;
  private finaleUnlocked = false;

  // Player state
  private playerPos = new THREE.Vector3(0, 14.0, -11.4);
  private playerVelY = 0;
  private playerYaw = 0; // faces +Z (toward Derrick from Command Deck)
  private camPitch = -0.14;
  private currentDeck: DeckId = 'command';
  private deckExposed = false;
  private activeTool: ToolId = 'wrench';
  private headlampOn = true;
  private cameraMode: 'third' | 'first' = 'third';
  private stamina = 1.0;
  private damage = 0.0;
  private rainExposure = 0.0;
  private heatIntensity = 0.0;
  private isGrounded = true;

  // Radio dispatch whisper
  private radioText: string | null = null;
  private radioTimer = 0;

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private mouseDownLeft = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onContextLostBound: (e: Event) => void;

  constructor(container: HTMLElement, onSnapshot: (snap: DiegeticSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
    };

    this.initScene();
    this.initEvents();
    this.lastPerfTime = performance.now();
    this.emitSnapshot(null, null, null, 0);
    this.tick();
  }

  private initScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.baseFogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseFogColor.getHex(), 0.0056);

    // Mandatory procedural PBR environment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.32;
    this.disposables.push(envTex);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.15, 420);
    this.camera.position.copy(this.titleCamPos);
    _lookCurrent.copy(this.titleCamLook);
    this.camera.lookAt(_lookCurrent);

    // Warm/cool midnight storm lighting rig (≤ 2 shadow casters)
    this.hemiLight = new THREE.HemisphereLight(0x284366, 0x0b121c, 0.75);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0x6d93bd, 0.95);
    this.moonLight.position.set(-40, 65, -45);
    this.moonLight.castShadow = !this.isSoftwareGl;
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.camera.left = -28;
    this.moonLight.shadow.camera.right = 28;
    this.moonLight.shadow.camera.top = 28;
    this.moonLight.shadow.camera.bottom = -28;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);

    // Warm orange deck floodlights cutting across wet drilling floor
    const floodA = new THREE.PointLight(0xff8c2b, 260, 58, 1.35);
    floodA.position.set(-15, 19.2, 12.5);
    const floodB = new THREE.PointLight(0xff8c2b, 260, 58, 1.35);
    floodB.position.set(15, 19.2, -12.5);
    const derrickKey = new THREE.PointLight(0xffa94d, 190, 48, 1.3);
    derrickKey.position.set(0, 26, 2.0);
    this.scene.add(floodA, floodB, derrickKey);

    // Dynamic storm lightning directional burst
    this.lightningLight = new THREE.DirectionalLight(0xc8e0ff, 0);
    this.lightningLight.position.set(45, 90, 30);
    this.scene.add(this.lightningLight);

    // Distant storm ocean plane (380m x 380m high-density Gerstner grid)
    const oceanGeo = new THREE.PlaneGeometry(380, 380, 128, 128);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMat = createStormOceanMaterial(this.baseFogColor);
    this.disposables.push(oceanGeo, this.oceanMat);
    const oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    oceanMesh.position.y = 0;
    this.scene.add(oceanMesh);

    // Build complete 5-layer Anatolia-Alpha offshore rig
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.rig = buildAnatoliaAlphaRig(maxAniso, this.isSoftwareGl);
    this.scene.add(this.rig.root);

    // Build Chief Engineer Enes Öztürk
    this.character = createEnesOzturkCharacter();
    this.character.group.position.copy(this.playerPos);
    this.scene.add(this.character.group);

    // Build all hand-authored 5-deck crisis nodes
    this.buildCrises(maxAniso);

    // Build slanted midnight rain streaks
    this.initRainSystem();

    // Build reusable foam / arc-weld spark particle system
    this.initToolFxSystem();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildCrises(anisotropy: number): void {
    // Clear existing if resetting
    for (const c of this.crises) {
      this.scene.remove(c.group);
      c.manometer?.dispose();
    }
    this.crises = [];

    const addBeacon = (parent: THREE.Group, y: number): { mat: THREE.MeshStandardMaterial; light: THREE.PointLight } => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff4444,
        emissive: 0xff1e1e,
        emissiveIntensity: 3.5,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mat);
      bulb.position.y = y;
      const light = new THREE.PointLight(0xff2a1f, 22, 11, 1.6);
      light.position.y = y + 0.1;
      parent.add(bulb, light);
      this.disposables.push(mat, bulb.geometry);
      return { mat, light };
    };

    const addManometerProp = (parent: THREE.Group, x: number, y: number, z: number): LiveManometerTexture => {
      const mano = new LiveManometerTexture(anisotropy);
      const caseMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 }),
      );
      caseMesh.rotation.x = Math.PI / 2;
      caseMesh.position.set(x, y, z);
      const faceMat = new THREE.MeshBasicMaterial({ map: mano.texture });
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.29, 16), faceMat);
      face.position.set(x, y, z + 0.06);
      const faceBack = face.clone();
      faceBack.rotation.y = Math.PI;
      faceBack.position.z = z - 0.06;
      parent.add(caseMesh, face, faceBack);
      this.disposables.push(caseMesh.geometry, caseMesh.material as THREE.Material, face.geometry, faceMat);
      return mano;
    };

    const makeValveNode = (
      id: string,
      deck: DeckId,
      kind: 'valve' | 'master_valve' | 'pump',
      labelTr: string,
      pos: [number, number, number],
      duration: number,
      unlocked = true,
    ): CrisisNode => {
      const g = new THREE.Group();
      g.position.set(...pos);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.65, roughness: 0.35 }),
      );
      post.position.y = 0.68;
      g.add(post);

      const wheel = new THREE.Group();
      wheel.position.set(0, 1.35, 0.34);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.055, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.45, roughness: 0.32 }),
      );
      const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.05), rim.material);
      const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.82, 0.05), rim.material);
      wheel.add(rim, spoke1, spoke2);
      g.add(wheel);

      const manometer = addManometerProp(g, 0.55, 1.55, 0);
      const { mat, light } = addBeacon(g, 2.25);
      this.disposables.push(post.geometry, post.material as THREE.Material, rim.geometry, rim.material as THREE.Material, spoke1.geometry, spoke2.geometry);
      this.scene.add(g);

      return {
        id,
        deck,
        kind,
        labelTr,
        requiredTool: 'wrench',
        position: g.position,
        basePosition: new THREE.Vector3(...pos),
        radius: 3.1,
        progress: 0,
        duration,
        resolved: false,
        unlocked,
        group: g,
        wheelMesh: wheel,
        beaconMat: mat,
        beaconLight: light,
        manometer,
      };
    };

    const makeFireNode = (
      id: string,
      deck: DeckId,
      labelTr: string,
      pos: [number, number, number],
      unlocksId?: string,
    ): CrisisNode => {
      const g = new THREE.Group();
      g.position.set(...pos);

      const fg = new THREE.Group();
      const flameMats: THREE.ShaderMaterial[] = [];
      const fGeo = new THREE.PlaneGeometry(2.8, 3.8, 6, 10);
      fGeo.translate(0, 1.7, 0);
      this.disposables.push(fGeo);
      for (let i = 0; i < 3; i++) {
        const fm = createFlameMaterial(1.0);
        flameMats.push(fm);
        this.disposables.push(fm);
        const mesh = new THREE.Mesh(fGeo, fm);
        mesh.rotation.y = (i * Math.PI) / 3;
        mesh.renderOrder = 4;
        fg.add(mesh);
      }
      g.add(fg);

      const { mat, light } = addBeacon(g, 2.6);
      light.color.setHex(0xff6b1a);
      light.intensity = 45;
      this.scene.add(g);

      return {
        id,
        deck,
        kind: 'fire',
        labelTr,
        requiredTool: 'foam',
        position: g.position,
        basePosition: new THREE.Vector3(...pos),
        radius: 4.5,
        progress: 0,
        duration: 2.6,
        resolved: false,
        unlocked: true,
        unlocksId,
        group: g,
        beaconMat: mat,
        beaconLight: light,
        flameMats,
        flameGroup: fg,
      };
    };

    const makeWeldNode = (
      id: string,
      deck: DeckId,
      labelTr: string,
      pos: [number, number, number],
      unlocked: boolean,
    ): CrisisNode => {
      const g = new THREE.Group();
      g.position.set(...pos);
      g.visible = unlocked;

      const patch = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.5, 0.9),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.5,
          roughness: 0.3,
          metalness: 0.8,
        }),
      );
      patch.position.y = 0.72;
      g.add(patch);
      const { mat, light } = addBeacon(g, 1.85);
      light.color.setHex(0x38bdf8);
      this.disposables.push(patch.geometry, patch.material as THREE.Material);
      this.scene.add(g);

      return {
        id,
        deck,
        kind: 'weld',
        labelTr,
        requiredTool: 'welder',
        position: g.position,
        basePosition: new THREE.Vector3(...pos),
        radius: 3.4,
        progress: 0,
        duration: 2.4,
        resolved: false,
        unlocked,
        group: g,
        beaconMat: mat,
        beaconLight: light,
      };
    };

    const makeBreakerNode = (
      id: string,
      deck: DeckId,
      kind: 'breaker' | 'crew',
      labelTr: string,
      pos: [number, number, number],
    ): CrisisNode => {
      const g = new THREE.Group();
      g.position.set(...pos);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.5, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.38 }),
      );
      box.position.y = 0.95;
      const lever = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.55, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }),
      );
      lever.position.set(0, 1.15, 0.28);
      lever.rotation.x = 0.75;
      g.add(box, lever);
      const { mat, light } = addBeacon(g, 2.05);
      this.disposables.push(box.geometry, box.material as THREE.Material, lever.geometry, lever.material as THREE.Material);
      this.scene.add(g);

      return {
        id,
        deck,
        kind,
        labelTr,
        requiredTool: null,
        position: g.position,
        basePosition: new THREE.Vector3(...pos),
        radius: 3.1,
        progress: 0,
        duration: 1.1,
        resolved: false,
        unlocked: true,
        group: g,
        leverMesh: lever,
        beaconMat: mat,
        beaconLight: light,
      };
    };

    const makeDroneNode = (
      id: string,
      deck: DeckId,
      labelTr: string,
      pos: [number, number, number],
    ): CrisisNode => {
      const g = new THREE.Group();
      g.position.set(...pos);

      const chassis = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.72, 0.52, 8),
        new THREE.MeshStandardMaterial({ color: 0x27313d, metalness: 0.82, roughness: 0.28 }),
      );
      chassis.position.y = 1.45;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.08, 6, 16),
        new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.45;
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xff1111, emissiveIntensity: 4.5 }),
      );
      eye.position.set(0, 1.45, 0.62);
      g.add(chassis, band, eye);

      const { mat, light } = addBeacon(g, 2.15);
      this.disposables.push(chassis.geometry, chassis.material as THREE.Material, band.geometry, band.material as THREE.Material, eye.geometry, eye.material as THREE.Material);
      this.scene.add(g);

      return {
        id,
        deck,
        kind: 'drone',
        labelTr,
        requiredTool: 'emp',
        position: g.position,
        basePosition: new THREE.Vector3(...pos),
        patrolCenter: new THREE.Vector3(...pos),
        patrolPhase: 0,
        radius: 3.8,
        progress: 0,
        duration: 1.2,
        resolved: false,
        unlocked: true,
        group: g,
        beaconMat: mat,
        beaconLight: light,
      };
    };

    // Layer 1: Command Deck
    this.crises.push(
      makeBreakerNode('cmd_breaker', 'command', 'breaker', 'Ana Güç Şalterini Kaldır', [4.2, 14.0, -9.2]),
    );

    // Layer 2: Drilling Floor
    this.crises.push(
      makeValveNode('drill_bop_valve', 'drilling', 'valve', 'BOP Tahliye Vanasını Çevir', [0, 10.0, -2.2], 2.8),
      makeFireNode('drill_pipe_fire', 'drilling', 'Boru Hattı Yangınını Söndür', [7.6, 10.0, 2.8], 'drill_pipe_weld'),
      makeWeldNode('drill_pipe_weld', 'drilling', 'Çatlak Çelik Boruyu Kaynakla', [7.6, 10.0, 2.8], false),
      makeDroneNode('drill_rogue_drone', 'drilling', 'Bakım Dronunu EMP ile Durdur', [-6.5, 10.0, 6.2]),
      makeBreakerNode('drill_lifeboat', 'drilling', 'crew', 'Cankurtaran Kapsülünü İndir', [14.5, 10.0, 10.5]),
    );

    // Layer 3: Turbine & Generator Deck
    this.crises.push(
      makeValveNode('turb_steam_valve', 'turbine', 'valve', 'Türbin Buhar Vanasını Dengele', [-1.0, 5.0, 0.5], 2.6),
      makeFireNode('turb_cable_fire', 'turbine', 'Jeneratör Yangınını Söndür', [5.2, 5.0, -4.6]),
    );

    // Layer 4: Sub-Sea Pontoons
    this.crises.push(
      makeValveNode('sub_ballast_pump', 'pontoon', 'pump', 'Tahliye Pompasını Devreye Al', [-4.2, -3.5, 1.8], 2.5),
      makeWeldNode('sub_hull_crack', 'pontoon', 'Duba Gövde Sızıntısını Kaynakla', [5.2, -3.5, -1.8], true),
    );

    // Layer 5: Helideck & Flare Stack Finale
    this.crises.push(
      makeValveNode('flare_master_valve', 'helideck', 'master_valve', 'Ana Gaz Kulesi Vanasını Aç', [10.6, 18.5, 0.2], 3.2),
    );
  }

  private initRainSystem(): void {
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 48;
      const y = Math.random() * 26;
      const z = (Math.random() - 0.5) * 48;
      const idx = i * 6;
      this.rainPositions[idx] = x;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = z;
      this.rainPositions[idx + 3] = x + 0.35;
      this.rainPositions[idx + 4] = y - 1.45;
      this.rainPositions[idx + 5] = z + 0.18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xa7c5df,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.disposables.push(geo, mat);
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  private initToolFxSystem(): void {
    this.fxPositions = new Float32Array(this.fxCount * 3);
    this.fxVelocities = new Float32Array(this.fxCount * 3);
    this.fxLife = new Float32Array(this.fxCount);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.fxPositions, 3));
    this.fxMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(geo, this.fxMat);
    this.fxPoints = new THREE.Points(geo, this.fxMat);
    this.fxPoints.frustumCulled = false;
    this.scene.add(this.fxPoints);

    this.weldLight = new THREE.PointLight(0x7dd3fc, 0, 14, 1.5);
    this.scene.add(this.weldLight);
  }

  private spawnToolParticles(origin: THREE.Vector3, dir: THREE.Vector3, mode: 'foam' | 'weld' | 'emp'): void {
    this.fxMat.color.setHex(mode === 'foam' ? 0xe0f2fe : mode === 'weld' ? 0x93c5fd : 0x38bdf8);
    this.fxMat.size = mode === 'foam' ? 0.42 : mode === 'weld' ? 0.16 : 0.34;
    let spawned = 0;
    const perFrame = mode === 'foam' ? 10 : 12;
    for (let i = 0; i < this.fxCount && spawned < perFrame; i++) {
      if (this.fxLife[i] <= 0) {
        const i3 = i * 3;
        this.fxPositions[i3] = origin.x;
        this.fxPositions[i3 + 1] = origin.y;
        this.fxPositions[i3 + 2] = origin.z;
        const speed = mode === 'foam' ? 8.5 + Math.random() * 3.5 : 3.5 + Math.random() * 5.0;
        const spread = mode === 'foam' ? 0.22 : 0.85;
        this.fxVelocities[i3] = (dir.x + (Math.random() - 0.5) * spread) * speed;
        this.fxVelocities[i3 + 1] = (dir.y + (Math.random() - 0.5) * spread + (mode === 'weld' ? 0.45 : 0.08)) * speed;
        this.fxVelocities[i3 + 2] = (dir.z + (Math.random() - 0.5) * spread) * speed;
        this.fxLife[i] = mode === 'foam' ? 0.52 : 0.28 + Math.random() * 0.2;
        spawned++;
      }
    }
  }

  private initEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    this.audio.start();
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.mouseDownLeft = false;
    this.draggingLook = false;
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.draggingLook) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }
    const sens = 0.0032;
    this.playerYaw -= dx * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * sens, -0.82, 0.72);
  }

  private handleWheel(e: WheelEvent): void {
    if (this.phase !== 'playing') return;
    const order: ToolId[] = ['wrench', 'foam', 'welder', 'emp'];
    const idx = order.indexOf(this.activeTool);
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
    this.setTool(order[next]);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    this.keys.add(code);

    if (code === 'Escape') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'Digit1') this.setTool('wrench');
    else if (code === 'Digit2') this.setTool('foam');
    else if (code === 'Digit3') this.setTool('welder');
    else if (code === 'Digit4') this.setTool('emp');
    else if (code === 'KeyF') this.toggleHeadlamp();
    else if (code === 'KeyV') this.toggleCameraMode();
    else if (code === 'KeyM') this.toggleMute();
    else if (code === 'Space' && this.isGrounded) {
      this.playerVelY = 5.6;
      this.isGrounded = false;
    }
    // Quick elevator service-lift transitions to any of the 5 hand-crafted layers
    else if (code === 'F1') { e.preventDefault(); this.travelToDeck('command'); }
    else if (code === 'F2') { e.preventDefault(); this.travelToDeck('drilling'); }
    else if (code === 'F3') { e.preventDefault(); this.travelToDeck('turbine'); }
    else if (code === 'F4') { e.preventDefault(); this.travelToDeck('pontoon'); }
    else if (code === 'F5') { e.preventDefault(); this.travelToDeck('helideck'); }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  // --- Public UI Controls ---

  public startShift(): void {
    this.audio.start();
    this.audio.playMetalClang(0.22);
    this.phase = 'transition';
    this.transitionT = 0;
    this.pushRadio('ANATOLIA-ALPHA: Enes Öztürk, kuyu basıncı kritik. Ana kontrol odasından başlayın.');
  }

  public restartShift(): void {
    this.audio.start();
    this.globalPressure = 0.62;
    this.damage = 0;
    this.stamina = 1;
    this.lifeboatLaunched = false;
    this.heliArrived = false;
    this.finaleUnlocked = false;
    this.rig.lifeboatGroup.position.set(16.8, 11.4, 10.5);
    this.rig.lifeboatGroup.rotation.set(0, 0, 0);
    this.rig.helicopter.group.visible = false;
    this.rig.helicopter.group.position.set(-65, 42, 65);
    this.buildCrises(this.renderer.capabilities.getMaxAnisotropy());
    this.travelToDeck('command', true);
    this.phase = 'playing';
    this.pushRadio('YENİ VARDİYA: Tüm platform katmanlarında basınç alarmları aktif.');
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next === 'paused' && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitSnapshot(null, null, null, 0);
  }

  public setTool(tool: ToolId): void {
    this.activeTool = tool;
    this.character.setActiveTool(tool);
    this.audio.playMetalClang(0.08);
  }

  public toggleHeadlamp(): void {
    this.headlampOn = !this.headlampOn;
    this.character.setHeadlamp(this.headlampOn);
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
  }

  public toggleMute(): void {
    this.audio.setMuted(!this.audio.isMuted());
  }

  public requestPointerLock(): void {
    if (this.phase === 'playing' && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // Iframe fallback: drag-to-look already active
      }
    }
  }

  public travelToDeck(deckId: DeckId, silent = false): void {
    const def = DECKS.find((d) => d.id === deckId);
    if (!def) return;
    this.playerPos.set(def.spawn[0], def.spawn[1], def.spawn[2]);
    this.playerYaw = def.spawnYaw;
    this.playerVelY = 0;
    this.currentDeck = def.id;
    this.deckExposed = def.exposed;
    this.isGrounded = true;
    if (!silent) {
      this.audio.playMetalClang(0.2);
      this.pushRadio(`SERVİS ASANSÖRÜ: ${def.nameTr.toUpperCase()}`);
    }
  }

  private pushRadio(msg: string): void {
    this.radioText = msg;
    this.radioTimer = 5.5;
    this.audio.playRadioBeep();
  }

  // --- Collision & Seamless 5-Layer Floor Solver ---

  private sampleSurface(x: number, z: number, curY: number): { y: number; deck: DeckId; exposed: boolean } | null {
    let best: { y: number; deck: DeckId; exposed: boolean } | null = null;
    let bestDiff = Infinity;

    // Check stair ramps first (generous vertical grab window for smooth climbing)
    for (const s of this.rig.stairRamps as StairRamp[]) {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        const coord = s.axis === 'z' ? z : x;
        const t = THREE.MathUtils.clamp(
          (coord - s.startCoord) / (s.endCoord - s.startCoord),
          0,
          1,
        );
        const sy = THREE.MathUtils.lerp(s.startY, s.endY, t);
        const diff = Math.abs(sy - curY);
        if (diff < 2.6 && diff < bestDiff) {
          bestDiff = diff;
          best = { y: sy, deck: this.currentDeck, exposed: s.exposed };
        }
      }
    }

    // Check horizontal deck zones
    for (const wz of this.rig.walkZones as WalkZone[]) {
      if (x >= wz.minX && x <= wz.maxX && z >= wz.minZ && z <= wz.maxZ) {
        const diff = Math.abs(wz.y - curY);
        if (diff < 2.2 && diff < bestDiff) {
          bestDiff = diff;
          best = { y: wz.y, deck: wz.deck, exposed: wz.exposed };
        }
      }
    }

    return best;
  }

  // --- Main Render & Simulation Loop ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastPerfTime) / 1000));
    this.lastPerfTime = now;

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      this.updateEnvironment(dt);
    }

    let promptKey: string | null = null;
    let promptAction: string | null = null;
    let promptToolMismatch: ToolId | null = null;
    let promptProgress = 0;

    if (this.phase === 'title') {
      // Gentle storm breath on the Helideck hero framing
      this.camera.position.set(
        this.titleCamPos.x + Math.sin(this.elapsed * 0.28) * 0.7,
        this.titleCamPos.y + Math.sin(this.elapsed * 0.52) * 0.28,
        this.titleCamPos.z + Math.cos(this.elapsed * 0.23) * 0.55,
      );
      _lookCurrent.set(
        this.titleCamLook.x + Math.sin(this.elapsed * 0.19) * 0.4,
        this.titleCamLook.y + Math.cos(this.elapsed * 0.31) * 0.25,
        this.titleCamLook.z,
      );
      this.camera.lookAt(_lookCurrent);
    } else if (this.phase === 'transition') {
      this.transitionT = Math.min(1, this.transitionT + dt / 2.2);
      const ease = 1 - Math.pow(1 - this.transitionT, 3);
      this.computePlayCameraGoal(_camGoal, _lookGoal);
      this.camera.position.lerpVectors(this.titleCamPos, _camGoal, ease);
      _lookCurrent.lerpVectors(this.titleCamLook, _lookGoal, ease);
      this.camera.lookAt(_lookCurrent);
      if (this.transitionT >= 1) {
        this.phase = 'playing';
      }
    } else if (this.phase === 'playing') {
      const res = this.updateGameplay(dt);
      promptKey = res.promptKey;
      promptAction = res.promptAction;
      promptToolMismatch = res.promptToolMismatch;
      promptProgress = res.promptProgress;
    } else if (this.phase === 'evacuating') {
      this.evacT += dt;
      const h = this.rig.helicopter.group;
      h.position.y += dt * 4.2;
      h.position.x -= dt * 3.8;
      h.position.z += dt * 5.0;
      this.camera.position.set(h.position.x + 11, h.position.y + 4, h.position.z + 12);
      this.camera.lookAt(0, 18, 0);
      if (this.evacT > 4.2) {
        this.phase = 'victory';
      }
    }

    this.renderer.render(this.scene, this.camera);

    this.snapshotTimer -= dt;
    if (this.snapshotTimer <= 0) {
      this.snapshotTimer = 0.08;
      this.emitSnapshot(promptKey, promptAction, promptToolMismatch, promptProgress);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateEnvironment(dt: number): void {
    const t = this.elapsed;

    // Storm lightning bursts
    this.nextLightning -= dt;
    if (this.nextLightning <= 0) {
      this.nextLightning = 8.0 + Math.random() * 12.0;
      this.lightningFlash = 1.0;
      this.audio.playThunder(0.55 + Math.random() * 0.45);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    this.lightningLight.intensity = this.lightningFlash * 5.2;

    // Sync ocean shader & horizon fog with lightning
    this.oceanMat.uniforms.uTime.value = t;
    this.oceanMat.uniforms.uLightning.value = this.lightningFlash;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.baseFogColor).offsetHSL(0, 0, this.lightningFlash * 0.14);
    (this.scene.background as THREE.Color).copy(fog.color);

    // Towering Flare Stack flames & dynamic flickering light
    const flareFlicker = 0.85 + 0.15 * Math.sin(t * 17.3) + 0.1 * Math.cos(t * 27.1);
    const flareBoost = this.finaleUnlocked ? 1.45 : 1.0;
    this.rig.flareLight.intensity = 380 * flareFlicker * flareBoost;
    for (const fm of this.rig.flareFlameMaterials) {
      fm.uniforms.uTime.value = t;
      fm.uniforms.uWindX.value = 0.42 + Math.sin(t * 0.8) * 0.16;
      fm.uniforms.uIntensity.value = 1.12 * flareBoost;
    }

    // Rotating drilling string, bobbing travelling block, spinning turbines
    this.rig.drillString.rotation.y += dt * 1.9;
    this.rig.travellingBlock.position.y = 14.5 + Math.sin(t * 0.45) * 4.2;
    for (const r of this.rig.turbineRotors) {
      r.rotation.z += dt * 9.5;
    }

    // Subtle rogue crane sway until drill drone is neutralized
    const droneActive = this.crises.some((c) => c.id === 'drill_rogue_drone' && !c.resolved);
    this.rig.craneTurret.rotation.y = Math.sin(t * (droneActive ? 0.55 : 0.08)) * (droneActive ? 0.65 : 0.15);

    // Sub-sea bilge water level reacts to pump & hull weld resolution
    const subUnresolved = this.crises.filter((c) => c.deck === 'pontoon' && !c.resolved).length;
    const targetBilgeY = -3.5 + (subUnresolved === 0 ? 0.04 : subUnresolved === 1 ? 0.22 : 0.48);
    this.rig.bilgeWater.position.y = THREE.MathUtils.damp(this.rig.bilgeWater.position.y, targetBilgeY, 1.4, dt);

    // Lifeboat launch slide animation
    if (this.lifeboatLaunched && this.rig.lifeboatGroup.position.y > -1.5) {
      this.rig.lifeboatGroup.position.x += dt * 3.4;
      this.rig.lifeboatGroup.position.y -= dt * 4.8;
      this.rig.lifeboatGroup.rotation.z = -0.52;
    }

    // Aviation & emergency strobe beacons
    const strobe = Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 3);
    for (const b of this.rig.emergencyBeacons) {
      b.mat.emissiveIntensity = 1.0 + strobe * 4.5;
    }

    // Animate rescue helicopter arrival once Master Flare Valve is opened
    if (this.finaleUnlocked && this.phase !== 'evacuating') {
      const h = this.rig.helicopter.group;
      h.visible = true;
      this.rig.helicopter.mainRotor.rotation.y += dt * 26;
      this.rig.helicopter.tailRotor.rotation.x += dt * 38;
      _v1.set(-10.5, 20.05, 12.2);
      h.position.lerp(_v1, 1 - Math.exp(-0.65 * dt));
      h.lookAt(0, h.position.y, 0);
      if (h.position.distanceTo(_v1) < 1.2 && !this.heliArrived) {
        this.heliArrived = true;
        this.pushRadio('KURTARMA HELİKOPTERİ PİSTTE: Enes Öztürk, hemen helikopter pistine çıkın!');
      }
    } else if (this.phase === 'evacuating') {
      this.rig.helicopter.mainRotor.rotation.y += dt * 32;
      this.rig.helicopter.tailRotor.rotation.x += dt * 42;
    }

    // Slanted torrential rain streaks centered around camera
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    const showRain = this.phase === 'title' || this.phase === 'transition' || this.deckExposed || this.currentDeck === 'command';
    this.rainLines.visible = showRain;
    if (showRain) {
      const p = this.rainPositions;
      const fallY = dt * 28.0;
      const windX = dt * 6.8;
      const windZ = dt * 2.8;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let x = p[idx] + windX;
        let y = p[idx + 1] - fallY;
        let z = p[idx + 2] + windZ;
        if (y < cy - 12 || Math.abs(x - cx) > 26 || Math.abs(z - cz) > 26) {
          x = cx + (Math.random() - 0.5) * 46;
          y = cy + 8 + Math.random() * 14;
          z = cz + (Math.random() - 0.5) * 46;
        }
        p[idx] = x;
        p[idx + 1] = y;
        p[idx + 2] = z;
        p[idx + 3] = x + 0.36;
        p[idx + 4] = y - 1.5;
        p[idx + 5] = z + 0.15;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Update FX particle pool (foam / weld sparks)
    for (let i = 0; i < this.fxCount; i++) {
      if (this.fxLife[i] > 0) {
        this.fxLife[i] -= dt;
        const i3 = i * 3;
        this.fxPositions[i3] += this.fxVelocities[i3] * dt;
        this.fxPositions[i3 + 1] += this.fxVelocities[i3 + 1] * dt;
        this.fxPositions[i3 + 2] += this.fxVelocities[i3 + 2] * dt;
        this.fxVelocities[i3 + 1] -= 9.5 * dt;
        if (this.fxLife[i] <= 0) {
          this.fxPositions[i3 + 1] = -999;
        }
      }
    }
    this.fxPoints.geometry.attributes.position.needsUpdate = true;

    // Periodic Command Deck giant schematic screen redraw (~4Hz)
    this.schematicTimer -= dt;
    if (this.schematicTimer <= 0) {
      this.schematicTimer = 0.25;
      const deckStats = DECKS.map((d) => {
        const list = this.crises.filter((c) => c.deck === d.id);
        const active = list.filter((c) => !c.resolved).length;
        return { name: d.nameTr.toUpperCase(), active, total: list.length };
      });
      this.rig.schematicDisplay.update(t, deckStats, this.globalPressure);
    }

    // Update radio timer
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radioText = null;
    }

    // Subtle ocean wave spray flash when exposed
    this.sprayFlash = Math.max(0, this.sprayFlash - dt * 1.6);
    if (this.deckExposed && this.phase === 'playing') {
      this.nextSpray -= dt;
      if (this.nextSpray <= 0) {
        this.nextSpray = 8 + Math.random() * 10;
        this.sprayFlash = 0.65;
        this.audio.playWaveImpact(0.45);
      }
    }
  }

  private updateGameplay(dt: number): {
    promptKey: string | null;
    promptAction: string | null;
    promptToolMismatch: ToolId | null;
    promptProgress: number;
  } {
    const t = this.elapsed;

    // Movement vector in world XZ relative to playerYaw
    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe -= 1;

    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && fwd > 0 && this.stamina > 0.08;
    const baseSpeed = sprinting ? 7.4 : 4.6;

    // Storm wind gust resistance & balance sway on exposed open decks
    const gust = this.deckExposed ? Math.sin(t * 0.72) * Math.cos(t * 0.31) : 0;
    this.windSway = THREE.MathUtils.damp(this.windSway, gust, 2.5, dt);

    let moveMag = 0;
    if (fwd !== 0 || strafe !== 0) {
      const len = Math.hypot(fwd, strafe);
      fwd /= len;
      strafe /= len;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const dx = (sinY * fwd + cosY * strafe) * baseSpeed * dt + (this.deckExposed ? gust * 0.55 * dt : 0);
      const dz = (cosY * fwd - sinY * strafe) * baseSpeed * dt;

      const candX = this.playerPos.x + dx;
      const candZ = this.playerPos.z + dz;
      const surf = this.sampleSurface(candX, candZ, this.playerPos.y);
      if (surf) {
        this.playerPos.x = candX;
        this.playerPos.z = candZ;
        if (this.isGrounded) {
          this.playerPos.y = surf.y;
        }
        this.currentDeck = surf.deck;
        this.deckExposed = surf.exposed;
        moveMag = baseSpeed;
      } else {
        // Slide along railings/walls cleanly on one axis
        const surfX = this.sampleSurface(candX, this.playerPos.z, this.playerPos.y);
        if (surfX) {
          this.playerPos.x = candX;
          if (this.isGrounded) this.playerPos.y = surfX.y;
          moveMag = baseSpeed * 0.6;
        }
        const surfZ = this.sampleSurface(this.playerPos.x, candZ, this.playerPos.y);
        if (surfZ) {
          this.playerPos.z = candZ;
          if (this.isGrounded) this.playerPos.y = surfZ.y;
          moveMag = baseSpeed * 0.6;
        }
      }
    }

    // Vertical gravity & jump landing
    if (!this.isGrounded) {
      this.playerVelY -= 15.0 * dt;
      this.playerPos.y += this.playerVelY * dt;
      const surf = this.sampleSurface(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      if (surf && this.playerPos.y <= surf.y) {
        this.playerPos.y = surf.y;
        this.playerVelY = 0;
        this.isGrounded = true;
      }
    }

    // Stamina drain & natural recovery
    if (sprinting && moveMag > 0.5) {
      this.stamina = Math.max(0, this.stamina - dt * 0.22);
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.16);
    }
    this.damage = Math.max(0, this.damage - dt * 0.045);

    // Rain exposure smooth accumulation
    this.rainExposure = THREE.MathUtils.damp(this.rainExposure, this.deckExposed ? 1.0 : 0.0, 2.2, dt);

    // Update crisis animations, rogue drone patrol, shaking pipes, proximity heat & gas hiss
    let nearest: CrisisNode | null = null;
    let nearestDist = Infinity;
    let maxHeat = 0;
    let maxGas = 0;
    let unresolvedCount = 0;

    for (const c of this.crises) {
      if (!c.unlocked) continue;
      if (!c.resolved) unresolvedCount++;

      // Flashing red beacon when active, calm solid green when resolved
      if (c.resolved) {
        c.beaconMat.color.setHex(0x22c55e);
        c.beaconMat.emissive.setHex(0x22c55e);
        c.beaconMat.emissiveIntensity = 1.2;
        c.beaconLight.color.setHex(0x22c55e);
        c.beaconLight.intensity = 6;
      } else {
        const pulse = 0.4 + 0.6 * Math.sin(t * 7.5 + c.basePosition.x);
        c.beaconMat.emissiveIntensity = 1.6 + pulse * 3.8;
        c.beaconLight.intensity = c.kind === 'fire' ? 36 + pulse * 18 : 10 + pulse * 20;
      }

      // Shaking metal pipes on unresolved high-pressure valves
      if ((c.kind === 'valve' || c.kind === 'master_valve' || c.kind === 'pump') && !c.resolved) {
        const shake = 0.025 * (1 - c.progress);
        c.group.position.set(
          c.basePosition.x + Math.sin(t * 48) * shake,
          c.basePosition.y,
          c.basePosition.z + Math.cos(t * 53) * shake,
        );
        c.manometer?.update(0.28 + (1 - c.progress) * 0.68 + Math.sin(t * 14) * 0.02);
      } else if (c.manometer && c.resolved) {
        c.manometer.update(0.26);
        c.group.position.copy(c.basePosition);
      }

      // Flame shader updates & shrinking as foam knocks fire down
      if (c.flameMats && c.flameGroup) {
        const remain = c.resolved ? 0 : Math.max(0, 1 - c.progress);
        c.flameGroup.visible = remain > 0.02;
        c.flameGroup.scale.setScalar(0.3 + remain * 0.7);
        for (const fm of c.flameMats) {
          fm.uniforms.uTime.value = t;
          fm.uniforms.uIntensity.value = remain;
        }
      }

      // Autonomous rogue maintenance drone patrol
      if (c.kind === 'drone' && c.patrolCenter && !c.resolved) {
        c.patrolPhase = (c.patrolPhase ?? 0) + dt * 0.95;
        c.group.position.set(
          c.patrolCenter.x + Math.cos(c.patrolPhase) * 3.8,
          c.patrolCenter.y + Math.sin(t * 4.5) * 0.16,
          c.patrolCenter.z + Math.sin(c.patrolPhase * 0.7) * 2.8,
        );
        c.group.rotation.y = -c.patrolPhase;
      }

      // Proximity checks
      const dist = c.group.position.distanceTo(this.playerPos);
      if (!c.resolved) {
        if (c.kind === 'fire' && dist < 8.5) {
          maxHeat = Math.max(maxHeat, (1 - dist / 8.5) * (1 - c.progress));
          if (dist < 2.2) this.damage = Math.min(0.95, this.damage + dt * 0.25);
        }
        if ((c.kind === 'valve' || c.kind === 'master_valve' || c.kind === 'weld') && dist < 10) {
          maxGas = Math.max(maxGas, 1 - dist / 10);
        }
        if (c.kind === 'drone' && dist < 2.1) {
          this.damage = Math.min(0.95, this.damage + dt * 0.35);
        }
        if (dist <= c.radius && dist < nearestDist) {
          nearestDist = dist;
          nearest = c;
        }
      }
    }

    this.heatIntensity = THREE.MathUtils.damp(this.heatIntensity, maxHeat, 4, dt);

    // Global pressure evolves naturally with unresolved crises
    const pressureTarget = Math.min(0.96, 0.22 + (unresolvedCount / this.crises.length) * 0.72);
    this.globalPressure = THREE.MathUtils.damp(this.globalPressure, pressureTarget, 0.35, dt);

    // Interaction / active tool execution
    const wantsAct = this.keys.has('KeyE') || this.mouseDownLeft;
    let promptKey: string | null = null;
    let promptAction: string | null = null;
    let promptToolMismatch: ToolId | null = null;
    let promptProgress = 0;
    let usingFoam = false;
    let usingWelder = false;
    let turningValve = false;

    // Check rescue helicopter boarding first when arrived
    if (this.heliArrived) {
      const hDist = this.playerPos.distanceTo(_v1.set(-10.5, 18.5, 12.2));
      if (hDist < 5.5) {
        promptKey = 'E';
        promptAction = 'Tahliye Helikopterine Bin';
        if (wantsAct) {
          this.phase = 'evacuating';
          this.evacT = 0;
          this.audio.playResolvedChime();
          return { promptKey: null, promptAction: null, promptToolMismatch: null, promptProgress: 0 };
        }
      }
    }

    if (nearest && !promptAction) {
      const toolOk = nearest.requiredTool === null || nearest.requiredTool === this.activeTool;
      promptKey = 'E';
      promptAction = nearest.labelTr;
      promptProgress = nearest.progress;
      if (!toolOk && nearest.requiredTool) {
        promptToolMismatch = nearest.requiredTool;
      }

      if (wantsAct) {
        // Auto-equip convenience if pressing E while holding wrong tool? No, keep deliberate tool selection
        // OR switch automatically on E if they press the matching key — actually switching automatically when pressing E
        // makes mouse-less casual play feel super responsive while 1-4 still lets engineers pre-select manually!
        if (!toolOk && nearest.requiredTool && this.keys.has('KeyE')) {
          this.setTool(nearest.requiredTool);
        }

        if (nearest.requiredTool === null || nearest.requiredTool === this.activeTool) {
          nearest.progress = Math.min(1, nearest.progress + dt / nearest.duration);
          promptProgress = nearest.progress;

          if (nearest.wheelMesh) {
            nearest.wheelMesh.rotation.z += dt * 4.5;
            turningValve = true;
          }
          if (nearest.kind === 'fire') usingFoam = true;
          if (nearest.kind === 'weld') usingWelder = true;

          // Spawn diegetic tool particles toward crisis point
          _v2.set(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z);
          _v3.copy(nearest.group.position).add(new THREE.Vector3(0, 1.0, 0)).sub(_v2).normalize();
          if (nearest.kind === 'fire') this.spawnToolParticles(_v2, _v3, 'foam');
          if (nearest.kind === 'weld') this.spawnToolParticles(_v2, _v3, 'weld');
          if (nearest.kind === 'drone') this.spawnToolParticles(_v2, _v3, 'emp');

          if (nearest.progress >= 1) {
            this.resolveCrisis(nearest);
          }
        }
      }
    } else if (this.mouseDownLeft) {
      // Allow free spraying foam / firing welder visually even away from a target
      _v2.set(this.playerPos.x, this.playerPos.y + 1.25, this.playerPos.z);
      _v3.set(Math.sin(this.playerYaw), this.camPitch * 0.5, Math.cos(this.playerYaw)).normalize();
      if (this.activeTool === 'foam') {
        usingFoam = true;
        this.spawnToolParticles(_v2, _v3, 'foam');
      } else if (this.activeTool === 'welder') {
        usingWelder = true;
        this.spawnToolParticles(_v2, _v3, 'weld');
      }
    }

    // Arc welder intense flickering blue light
    if (usingWelder) {
      this.weldLight.position.set(
        this.playerPos.x + Math.sin(this.playerYaw) * 1.1,
        this.playerPos.y + 1.25,
        this.playerPos.z + Math.cos(this.playerYaw) * 1.1,
      );
      this.weldLight.intensity = 28 + Math.random() * 45;
    } else {
      this.weldLight.intensity = 0;
    }

    // Update character transform, headlamp aim & animations
    this.character.group.position.copy(this.playerPos);
    this.character.group.rotation.y = this.playerYaw;
    this.character.headlamp.target.position.set(0, 1.4 + this.camPitch * 8.0, 10.0);
    this.character.headlampCone.rotation.x = -this.camPitch * 0.65;

    const strain = Math.min(1, this.damage * 0.8 + (1 - this.stamina) * 0.45);
    this.character.updateAnimation({
      dt,
      time: t,
      moveSpeed: moveMag,
      acting: usingFoam || usingWelder || turningValve,
      windSway: this.windSway,
      strain,
      firstPerson: this.cameraMode === 'first',
    });

    // Smoothly damp chase / first-person camera
    this.computePlayCameraGoal(_camGoal, _lookGoal);
    const camLambda = this.cameraMode === 'first' ? 18 : 10;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, camLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, camLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, camLambda, dt);
    _lookCurrent.lerp(_lookGoal, 1 - Math.exp(-camLambda * dt));
    this.camera.lookAt(_lookCurrent);

    // Subtle camera roll from storm wind balance sway
    this.camera.rotation.z += this.windSway * 0.018;

    // Update procedural storm & industrial audio engine
    const heliDist = this.rig.helicopter.group.visible
      ? this.rig.helicopter.group.position.distanceTo(this.playerPos)
      : 999;
    this.audio.update({
      dt,
      time: t,
      exposed: this.deckExposed,
      deck: this.currentDeck,
      gasProximity: maxGas,
      globalPressure: this.globalPressure,
      strain,
      movingSpeed: moveMag,
      usingFoam,
      usingWelder,
      turningValve,
      heliProximity: Math.max(0, 1 - heliDist / 65),
    });

    return { promptKey, promptAction, promptToolMismatch, promptProgress };
  }

  private resolveCrisis(node: CrisisNode): void {
    node.resolved = true;
    if (node.kind === 'drone') {
      this.audio.playEmpPulse();
      node.group.position.y = node.basePosition.y - 0.95;
      node.group.rotation.z = 0.55;
      this.pushRadio('DRON DEVRE DIŞI: Güverte vinci emniyete alındı.');
    } else if (node.kind === 'crew') {
      this.lifeboatLaunched = true;
      this.audio.playResolvedChime();
      this.pushRadio('CANKURTARAN KAPSÜLÜ İNDİRİLDİ: Mürettebat güvenli bölgede.');
    } else if (node.kind === 'master_valve') {
      this.finaleUnlocked = true;
      this.audio.playResolvedChime();
      this.pushRadio('ANA GAZ VANASI AÇILDI: Tahliye helikopteri Anatolia-Alpha pistine yaklaşıyor!');
    } else {
      this.audio.playResolvedChime();
      if (node.leverMesh) node.leverMesh.rotation.x = -0.65;
      if (node.unlocksId) {
        const next = this.crises.find((c) => c.id === node.unlocksId);
        if (next) {
          next.unlocked = true;
          next.group.visible = true;
          this.pushRadio('YANGIN SÖNDÜRÜLDÜ: Şimdi [3] Ark Kaynak ile çatlak boruyu mühürleyin.');
          return;
        }
      }
      const remaining = this.crises.filter((c) => !c.resolved && c.kind !== 'master_valve').length;
      if (remaining === 0 && !this.finaleUnlocked) {
        this.pushRadio('TÜM ALT KATMANLAR STABİL: 5. Kat Gaz Kulesi ana tahliye vanasını açın!');
      } else {
        this.pushRadio(`ONARIM TAMAMLANDI: ${node.labelTr}`);
      }
    }
  }

  private computePlayCameraGoal(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    if (this.cameraMode === 'first') {
      outPos.set(this.playerPos.x, this.playerPos.y + 1.66, this.playerPos.z);
      outLook.set(
        outPos.x + sinY * 8,
        outPos.y + Math.sin(this.camPitch) * 8,
        outPos.z + cosY * 8,
      );
    } else {
      // Close cinematic over-the-shoulder third-person rig camera
      const dist = 3.85;
      const shoulder = -0.45;
      outPos.set(
        this.playerPos.x - sinY * dist + cosY * shoulder,
        this.playerPos.y + 2.25 - Math.sin(this.camPitch) * 1.9,
        this.playerPos.z - cosY * dist - sinY * shoulder,
      );
      outLook.set(
        this.playerPos.x + sinY * 6.5,
        this.playerPos.y + 1.55 + Math.sin(this.camPitch) * 5.0,
        this.playerPos.z + cosY * 6.5,
      );
    }
  }

  private emitSnapshot(
    promptKey: string | null,
    promptAction: string | null,
    promptToolMismatch: ToolId | null,
    promptProgress: number,
  ): void {
    const resolvedCount = this.crises.filter((c) => c.resolved).length;
    const strain = Math.min(1, this.damage * 0.8 + (1 - this.stamina) * 0.45);
    this.onSnapshot({
      phase: this.phase,
      currentDeck: this.currentDeck,
      deckExposed: this.deckExposed,
      activeTool: this.activeTool,
      headlampOn: this.headlampOn,
      cameraMode: this.cameraMode,
      rainExposure: this.rainExposure,
      heatIntensity: this.heatIntensity,
      strainIntensity: strain,
      sprayFlash: this.sprayFlash,
      lightningFlash: this.lightningFlash,
      globalPressure: this.globalPressure,
      promptKey,
      promptAction,
      promptToolMismatch,
      promptProgress,
      radioText: this.radioText,
      resolvedCount,
      totalCrises: this.crises.length,
      finaleUnlocked: this.finaleUnlocked,
      muted: this.audio.isMuted(),
      pointerLocked: this.pointerLocked,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('wheel', this.onWheelBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);

    this.audio.dispose();
    this.character.dispose();
    for (const c of this.crises) {
      c.manometer?.dispose();
    }
    this.rig.disposables.forEach((d) => d.dispose());
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
