import * as THREE from 'three';
import { createFlameMaterial } from './fireShader';
import {
  createHazardStripeTexture,
  createHelideckTexture,
  createSignTexture,
  createSteelGratingTexture,
  createSteelPlateTexture,
  LiveSchematicDisplay,
} from './textures';
import { StairRamp, WalkZone } from './types';

export interface RigBuildResult {
  root: THREE.Group;
  walkZones: WalkZone[];
  stairRamps: StairRamp[];
  schematicDisplay: LiveSchematicDisplay;
  flareFlameMaterials: THREE.ShaderMaterial[];
  flareLight: THREE.PointLight;
  drillString: THREE.Group;
  travellingBlock: THREE.Group;
  turbineRotors: THREE.Object3D[];
  craneTurret: THREE.Group;
  bilgeWater: THREE.Mesh;
  lifeboatGroup: THREE.Group;
  helicopter: {
    group: THREE.Group;
    mainRotor: THREE.Object3D;
    tailRotor: THREE.Object3D;
    spotLight: THREE.SpotLight;
  };
  emergencyBeacons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }>;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Helper to create a tapered structural strut between two exact 3D points.
 */
function addStrut(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  geoPool: THREE.BufferGeometry[],
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  geoPool.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

/**
 * Helper to build a safety handrail segment between two horizontal points at floorY.
 */
function addRailing(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floorY: number,
  mat: THREE.Material,
  geoPool: THREE.BufferGeometry[],
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const angle = Math.atan2(dx, dz);
  const g = new THREE.Group();
  g.position.set((x1 + x2) * 0.5, floorY, (z1 + z2) * 0.5);
  g.rotation.y = angle;

  const topGeo = new THREE.BoxGeometry(0.07, 0.07, len);
  const midGeo = new THREE.BoxGeometry(0.05, 0.05, len);
  const kickGeo = new THREE.BoxGeometry(0.04, 0.14, len);
  geoPool.push(topGeo, midGeo, kickGeo);

  const top = new THREE.Mesh(topGeo, mat);
  top.position.y = 1.1;
  const mid = new THREE.Mesh(midGeo, mat);
  mid.position.y = 0.58;
  const kick = new THREE.Mesh(kickGeo, mat);
  kick.position.y = 0.07;
  g.add(top, mid, kick);

  const posts = Math.max(2, Math.floor(len / 2.2) + 1);
  const postGeo = new THREE.BoxGeometry(0.06, 1.1, 0.06);
  geoPool.push(postGeo);
  for (let i = 0; i < posts; i++) {
    const t = -0.5 + i / (posts - 1);
    const post = new THREE.Mesh(postGeo, mat);
    post.position.set(0, 0.55, t * len);
    g.add(post);
  }
  parent.add(g);
}

/**
 * Helper to build a physical steel grated staircase with handrails & register its StairRamp.
 */
function addStaircase(
  parent: THREE.Object3D,
  stairRamps: StairRamp[],
  id: string,
  xCenter: number,
  zStart: number,
  zEnd: number,
  yStart: number,
  yEnd: number,
  width: number,
  exposed: boolean,
  stepMat: THREE.Material,
  railMat: THREE.Material,
  geoPool: THREE.BufferGeometry[],
): void {
  const minZ = Math.min(zStart, zEnd);
  const maxZ = Math.max(zStart, zEnd);
  stairRamps.push({
    id,
    minX: xCenter - width * 0.55,
    maxX: xCenter + width * 0.55,
    minZ,
    maxZ,
    axis: 'z',
    startCoord: zStart,
    endCoord: zEnd,
    startY: yStart,
    endY: yEnd,
    exposed,
  });

  const steps = Math.max(8, Math.round(Math.abs(yEnd - yStart) * 3.2));
  const stepDepth = Math.abs(zEnd - zStart) / steps;
  const stepGeo = new THREE.BoxGeometry(width, 0.09, Math.max(0.28, stepDepth * 1.15));
  geoPool.push(stepGeo);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const m = new THREE.Mesh(stepGeo, stepMat);
    m.position.set(
      xCenter,
      THREE.MathUtils.lerp(yStart, yEnd, t) - 0.04,
      THREE.MathUtils.lerp(zStart, zEnd, t),
    );
    m.receiveShadow = true;
    parent.add(m);
  }

  // Side stringers & slanted handrails
  for (const side of [-1, 1]) {
    const sx = xCenter + side * (width * 0.5);
    addStrut(
      parent,
      new THREE.Vector3(sx, yStart, zStart),
      new THREE.Vector3(sx, yEnd, zEnd),
      0.08,
      stepMat,
      geoPool,
    );
    addStrut(
      parent,
      new THREE.Vector3(sx, yStart + 1.05, zStart),
      new THREE.Vector3(sx, yEnd + 1.05, zEnd),
      0.04,
      railMat,
      geoPool,
    );
  }
}

/**
 * Constructs the complete hand-authored 5-layer ANATOLIA-ALPHA DENİZ PLATFORMU.
 */
export function buildAnatoliaAlphaRig(
  anisotropy: number,
  isSoftwareGl: boolean,
): RigBuildResult {
  const root = new THREE.Group();
  const walkZones: WalkZone[] = [];
  const stairRamps: StairRamp[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const geoPool: THREE.BufferGeometry[] = [];
  const flareFlameMaterials: THREE.ShaderMaterial[] = [];
  const turbineRotors: THREE.Object3D[] = [];
  const emergencyBeacons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];

  // Shared procedural textures
  const gratingTex = createSteelGratingTexture(anisotropy, 10, 9);
  const smallGratingTex = createSteelGratingTexture(anisotropy, 4, 4);
  const navySteelTex = createSteelPlateTexture('#1a2838', anisotropy, 3, 2);
  const darkSteelTex = createSteelPlateTexture('#1d242d', anisotropy, 2, 2);
  const orangeSteelTex = createSteelPlateTexture('#b84414', anisotropy, 2, 2);
  const hazardTex = createHazardStripeTexture(anisotropy, 6, 1);
  const helideckTex = createHelideckTexture(anisotropy);
  const mainSignTex = createSignTexture(
    'ANATOLIA-ALPHA',
    'BAŞ MİMAR: ENES ÖZTÜRK',
    '#101923',
    '#f59e0b',
    anisotropy,
  );
  const schematicDisplay = new LiveSchematicDisplay(anisotropy);
  disposables.push(
    gratingTex,
    smallGratingTex,
    navySteelTex,
    darkSteelTex,
    orangeSteelTex,
    hazardTex,
    helideckTex,
    mainSignTex,
    schematicDisplay,
  );

  // Calibrated PBR materials with varied roughness/metalness
  const deckGratingMat = new THREE.MeshStandardMaterial({
    map: gratingTex,
    color: 0x9aa6b4,
    metalness: 0.72,
    roughness: 0.36, // wet from rain
  });
  const indoorFloorMat = new THREE.MeshStandardMaterial({
    map: smallGratingTex,
    color: 0x738191,
    metalness: 0.55,
    roughness: 0.58,
  });
  const navyHullMat = new THREE.MeshStandardMaterial({
    map: navySteelTex,
    metalness: 0.58,
    roughness: 0.42,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: darkSteelTex,
    metalness: 0.78,
    roughness: 0.38,
  });
  const derrickSteelMat = new THREE.MeshStandardMaterial({
    color: 0xb6bec7,
    metalness: 0.75,
    roughness: 0.34,
  });
  const orangeAccentMat = new THREE.MeshStandardMaterial({
    map: orangeSteelTex,
    metalness: 0.38,
    roughness: 0.48,
  });
  const safetyYellowMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.35,
    roughness: 0.46,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    metalness: 0.25,
    roughness: 0.62,
  });
  const pipeRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    metalness: 0.52,
    roughness: 0.35,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb46932,
    metalness: 0.85,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x6ba7c9,
    metalness: 0.1,
    roughness: 0.08,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd08a,
    emissive: 0xff8c24,
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });
  const coldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xcbe9ff,
    emissive: 0x6ec3ff,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const greenBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x86efac,
    emissive: 0x22c55e,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  disposables.push(
    deckGratingMat,
    indoorFloorMat,
    navyHullMat,
    darkSteelMat,
    derrickSteelMat,
    orangeAccentMat,
    safetyYellowMat,
    hazardMat,
    pipeRedMat,
    copperMat,
    glassMat,
    warmGlowMat,
    coldGlowMat,
    greenBeaconMat,
  );

  // =========================================================================
  // 0. SEMI-SUBMERSIBLE SUBSTRUCTURE: 4 COLOSSAL CORNER LEGS & PONTOONS
  // =========================================================================
  const legPositions: Array<[number, number]> = [
    [-13.5, -11.5],
    [13.5, -11.5],
    [-13.5, 11.5],
    [13.5, 11.5],
  ];
  const legGeo = new THREE.CylinderGeometry(2.55, 2.75, 29, 16);
  const collarGeo = new THREE.CylinderGeometry(2.95, 2.95, 1.4, 16);
  geoPool.push(legGeo, collarGeo);

  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, orangeAccentMat);
    leg.position.set(lx, -3.5, lz);
    leg.castShadow = !isSoftwareGl;
    leg.receiveShadow = true;
    root.add(leg);

    // Waterline dark anti-fouling band & upper steel collar
    const collar1 = new THREE.Mesh(collarGeo, darkSteelMat);
    collar1.position.set(lx, 1.2, lz);
    const collar2 = new THREE.Mesh(collarGeo, hazardMat);
    collar2.position.set(lx, 8.6, lz);
    root.add(collar1, collar2);
  }

  // Twin submerged steel pontoons
  const pontoonGeo = new THREE.BoxGeometry(5.6, 3.6, 34);
  geoPool.push(pontoonGeo);
  for (const px of [-13.5, 13.5]) {
    const p = new THREE.Mesh(pontoonGeo, darkSteelMat);
    p.position.set(px, -7.2, 0);
    root.add(p);
  }

  // Heavy diagonal cross-bracing between corner legs
  addStrut(root, new THREE.Vector3(-13.5, -2.5, 11.5), new THREE.Vector3(13.5, 8.8, 11.5), 0.52, darkSteelMat, geoPool);
  addStrut(root, new THREE.Vector3(13.5, -2.5, 11.5), new THREE.Vector3(-13.5, 8.8, 11.5), 0.52, darkSteelMat, geoPool);
  addStrut(root, new THREE.Vector3(-13.5, -2.5, -11.5), new THREE.Vector3(13.5, 8.8, -11.5), 0.52, darkSteelMat, geoPool);
  addStrut(root, new THREE.Vector3(13.5, -2.5, -11.5), new THREE.Vector3(-13.5, 8.8, -11.5), 0.52, darkSteelMat, geoPool);
  addStrut(root, new THREE.Vector3(-13.5, -1.5, -11.5), new THREE.Vector3(-13.5, 8.8, 11.5), 0.48, darkSteelMat, geoPool);
  addStrut(root, new THREE.Vector3(13.5, -1.5, -11.5), new THREE.Vector3(13.5, 8.8, 11.5), 0.48, darkSteelMat, geoPool);

  // Central marine riser column plunging into the ocean
  const riserGeo = new THREE.CylinderGeometry(1.15, 1.15, 28, 14);
  geoPool.push(riserGeo);
  const riser = new THREE.Mesh(riserGeo, darkSteelMat);
  riser.position.set(0, -4.0, 1.5);
  root.add(riser);

  // =========================================================================
  // LAYER 4: SU ALTI POMPA MAHZENİ (THE SUB-SEA PONTOONS) — y = -3.5
  // =========================================================================
  const pontoonY = -3.5;
  const subFloorGeo = new THREE.BoxGeometry(20, 0.5, 16);
  geoPool.push(subFloorGeo);
  const subFloor = new THREE.Mesh(subFloorGeo, indoorFloorMat);
  subFloor.position.set(0, pontoonY - 0.25, 0);
  subFloor.receiveShadow = true;
  root.add(subFloor);

  walkZones.push({
    id: 'pontoon_main',
    deck: 'pontoon',
    minX: -9.5,
    maxX: 9.5,
    minZ: -7.5,
    maxZ: 7.5,
    y: pontoonY,
    exposed: false,
  });

  // Watertight walls & ceiling enclosing the subsea vault
  const subWallLRGeo = new THREE.BoxGeometry(0.45, 5.2, 16);
  const subWallFBGeo = new THREE.BoxGeometry(20, 5.2, 0.45);
  const subCeilGeo = new THREE.BoxGeometry(20, 0.4, 16);
  geoPool.push(subWallLRGeo, subWallFBGeo, subCeilGeo);

  const subL = new THREE.Mesh(subWallLRGeo, navyHullMat);
  subL.position.set(-10, pontoonY + 2.6, 0);
  const subR = new THREE.Mesh(subWallLRGeo, navyHullMat);
  subR.position.set(10, pontoonY + 2.6, 0);
  const subF = new THREE.Mesh(subWallFBGeo, navyHullMat);
  subF.position.set(0, pontoonY + 2.6, 8);
  const subB = new THREE.Mesh(subWallFBGeo, navyHullMat);
  subB.position.set(0, pontoonY + 2.6, -8);
  const subCeil = new THREE.Mesh(subCeilGeo, darkSteelMat);
  subCeil.position.set(0, pontoonY + 5.2, 0);
  root.add(subL, subR, subF, subB, subCeil);

  // Structural steel bulkhead ribs inside vault
  const ribGeo = new THREE.BoxGeometry(0.4, 5.0, 0.45);
  geoPool.push(ribGeo);
  for (let z = -6; z <= 6; z += 4) {
    const rl = new THREE.Mesh(ribGeo, darkSteelMat);
    rl.position.set(-9.6, pontoonY + 2.5, z);
    const rr = new THREE.Mesh(ribGeo, darkSteelMat);
    rr.position.set(9.6, pontoonY + 2.5, z);
    root.add(rl, rr);
  }

  // Rising bilge water sheet inside the subsea chamber
  const bilgeGeo = new THREE.PlaneGeometry(19.2, 15.2);
  geoPool.push(bilgeGeo);
  const bilgeMat = new THREE.MeshStandardMaterial({
    color: 0x0b2a38,
    metalness: 0.2,
    roughness: 0.12,
    transparent: true,
    opacity: 0.68,
  });
  disposables.push(bilgeMat);
  const bilgeWater = new THREE.Mesh(bilgeGeo, bilgeMat);
  bilgeWater.rotation.x = -Math.PI / 2;
  bilgeWater.position.set(0, pontoonY + 0.18, 0);
  root.add(bilgeWater);

  // Two heavy dewatering ballast pumps (composite multi-part)
  const pumpBodyGeo = new THREE.CylinderGeometry(0.9, 0.9, 2.2, 12);
  const pumpBaseGeo = new THREE.BoxGeometry(2.4, 0.45, 2.0);
  geoPool.push(pumpBodyGeo, pumpBaseGeo);
  for (const px of [-5.8, 5.8]) {
    const pg = new THREE.Group();
    pg.position.set(px, pontoonY, 2.2);
    const base = new THREE.Mesh(pumpBaseGeo, hazardMat);
    base.position.y = 0.22;
    const body = new THREE.Mesh(pumpBodyGeo, orangeAccentMat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.25;
    const pipeUp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.8, 10), pipeRedMat);
    geoPool.push(pipeUp.geometry);
    pipeUp.position.set(0, 3.1, 0);
    pg.add(base, body, pipeUp);
    root.add(pg);
  }

  // Subsea bulkhead lights (cool greenish-cyan claustrophobic glow)
  const subLight1 = new THREE.PointLight(0x4fc3d8, 18, 18, 1.5);
  subLight1.position.set(-4.5, pontoonY + 4.4, -2);
  const subLight2 = new THREE.PointLight(0xff8438, 14, 16, 1.5);
  subLight2.position.set(4.5, pontoonY + 4.4, 2.5);
  root.add(subLight1, subLight2);

  // =========================================================================
  // LAYER 3: TÜRBİN VE JENERATÖR DAİRESİ (POWER GENERATION DECK) — y = 5.0
  // =========================================================================
  const turbY = 5.0;
  const turbFloorGeo = new THREE.BoxGeometry(30, 0.55, 24);
  geoPool.push(turbFloorGeo);
  const turbFloor = new THREE.Mesh(turbFloorGeo, indoorFloorMat);
  turbFloor.position.set(0, turbY - 0.275, 0);
  turbFloor.receiveShadow = true;
  root.add(turbFloor);

  walkZones.push({
    id: 'turbine_main',
    deck: 'turbine',
    minX: -14.4,
    maxX: 14.4,
    minZ: -11.4,
    maxZ: 11.4,
    y: turbY,
    exposed: false,
  });

  // Perimeter structural walls with ventilation louver openings
  const tWallSideGeo = new THREE.BoxGeometry(0.45, 4.6, 24);
  const tWallBackGeo = new THREE.BoxGeometry(30, 4.6, 0.45);
  geoPool.push(tWallSideGeo, tWallBackGeo);
  const tWallL = new THREE.Mesh(tWallSideGeo, navyHullMat);
  tWallL.position.set(-14.8, turbY + 2.3, 0);
  const tWallB = new THREE.Mesh(tWallBackGeo, navyHullMat);
  tWallB.position.set(0, turbY + 2.3, -11.8);
  const tWallF = new THREE.Mesh(tWallBackGeo, navyHullMat);
  tWallF.position.set(0, turbY + 2.3, 11.8);
  root.add(tWallL, tWallB, tWallF);

  // East side safety railing where stair climbs to Drilling Floor
  addRailing(root, 14.7, -11.5, 14.7, -5.0, turbY, safetyYellowMat, geoPool);
  addRailing(root, 14.7, 5.5, 14.7, 11.5, turbY, safetyYellowMat, geoPool);

  // Two colossal composite Diesel-Gas Turbines with spinning intake rotors
  const turbCasingGeo = new THREE.CylinderGeometry(1.75, 1.95, 7.6, 16);
  const turbBaseGeo = new THREE.BoxGeometry(4.2, 0.65, 8.6);
  const bladeGeo = new THREE.BoxGeometry(2.9, 0.22, 0.08);
  geoPool.push(turbCasingGeo, turbBaseGeo, bladeGeo);

  for (const tx of [-7.2, 5.2]) {
    const tg = new THREE.Group();
    tg.position.set(tx, turbY, 0.5);
    const base = new THREE.Mesh(turbBaseGeo, hazardMat);
    base.position.y = 0.32;
    const casing = new THREE.Mesh(turbCasingGeo, darkSteelMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.y = 2.25;
    const copperBand = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.14, 8, 24), copperMat);
    geoPool.push(copperBand.geometry);
    copperBand.position.set(0, 2.25, -1.6);
    const copperBand2 = copperBand.clone();
    copperBand2.position.z = 1.6;

    // Spinning rotor assembly at front intake
    const rotor = new THREE.Group();
    rotor.position.set(0, 2.25, -3.9);
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(bladeGeo, derrickSteelMat);
      blade.rotation.z = (b * Math.PI) / 6;
      rotor.add(blade);
    }
    turbineRotors.push(rotor);

    // Exhaust manifold pipe
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 12), copperMat);
    geoPool.push(exh.geometry);
    exh.position.set(0, 4.0, 2.2);

    tg.add(base, casing, copperBand, copperBand2, rotor, exh);
    root.add(tg);
  }

  // Turbine Deck warm amber industrial lighting
  const turbLight1 = new THREE.PointLight(0xffa442, 24, 22, 1.4);
  turbLight1.position.set(-7, turbY + 4.1, -5.5);
  const turbLight2 = new THREE.PointLight(0xffa442, 24, 22, 1.4);
  turbLight2.position.set(5.5, turbY + 4.1, 4.5);
  root.add(turbLight1, turbLight2);

  // Staircase connecting Layer 4 (Pontoon -3.5) -> Layer 3 (Turbine 5.0)
  addStaircase(
    root,
    stairRamps,
    'stair_pontoon_turbine',
    -11.2,
    -5.8,
    5.8,
    pontoonY,
    turbY,
    2.2,
    false,
    darkSteelMat,
    safetyYellowMat,
    geoPool,
  );
  // Connecting walkway from pontoon shaft to pontoon floor
  walkZones.push({
    id: 'pontoon_shaft_landing',
    deck: 'pontoon',
    minX: -12.6,
    maxX: -9.2,
    minZ: -7.2,
    maxZ: -4.2,
    y: pontoonY,
    exposed: false,
  });

  // =========================================================================
  // LAYER 2: AÇIK SONDAJ GÜVERTESİ VE DEV KULE (DRILLING FLOOR) — y = 10.0
  // =========================================================================
  const drillY = 10.0;
  const mainDeckGeo = new THREE.BoxGeometry(36, 0.7, 30);
  geoPool.push(mainDeckGeo);
  const mainDeck = new THREE.Mesh(mainDeckGeo, deckGratingMat);
  mainDeck.position.set(0, drillY - 0.35, 0);
  mainDeck.receiveShadow = true;
  root.add(mainDeck);

  // Under-deck orange hull fascia skirt with ANATOLIA-ALPHA giant stencil
  const skirtGeo = new THREE.BoxGeometry(36.3, 1.35, 30.3);
  geoPool.push(skirtGeo);
  const skirt = new THREE.Mesh(skirtGeo, navyHullMat);
  skirt.position.set(0, drillY - 1.15, 0);
  root.add(skirt);

  const hullSignMat = new THREE.MeshStandardMaterial({
    map: mainSignTex,
    roughness: 0.45,
    metalness: 0.25,
  });
  disposables.push(hullSignMat);
  const signGeo = new THREE.PlaneGeometry(11.5, 2.8);
  geoPool.push(signGeo);
  const signSouth = new THREE.Mesh(signGeo, hullSignMat);
  signSouth.position.set(0, drillY - 0.4, 15.22);
  const signWest = new THREE.Mesh(signGeo, hullSignMat);
  signWest.position.set(-18.22, drillY - 0.4, 0);
  signWest.rotation.y = -Math.PI / 2;
  root.add(signSouth, signWest);

  walkZones.push({
    id: 'drilling_main',
    deck: 'drilling',
    minX: -17.4,
    maxX: 17.4,
    minZ: -14.4,
    maxZ: 14.4,
    y: drillY,
    exposed: true,
  });

  // Perimeter yellow safety railings on Drilling Floor
  addRailing(root, -17.8, 14.8, 17.8, 14.8, drillY, safetyYellowMat, geoPool);
  addRailing(root, -17.8, -14.8, -17.8, 14.8, drillY, safetyYellowMat, geoPool);
  addRailing(root, 17.8, -14.8, 17.8, -5.2, drillY, safetyYellowMat, geoPool);
  addRailing(root, 17.8, 5.2, 17.8, 14.8, drillY, safetyYellowMat, geoPool);

  // Staircase connecting Layer 3 (Turbine 5.0) -> Layer 2 (Drilling 10.0) on east flank
  addStaircase(
    root,
    stairRamps,
    'stair_turbine_drilling',
    16.2,
    -5.0,
    5.0,
    turbY,
    drillY,
    2.2,
    true,
    darkSteelMat,
    safetyYellowMat,
    geoPool,
  );
  walkZones.push({
    id: 'turbine_east_landing',
    deck: 'turbine',
    minX: 13.8,
    maxX: 17.8,
    minZ: -6.5,
    maxZ: -4.2,
    y: turbY,
    exposed: true,
  });

  // --- COLOSSAL 30-METER LATTICE DRILLING DERRICK ---
  const derrickGroup = new THREE.Group();
  derrickGroup.position.set(0, drillY, 1.5);
  root.add(derrickGroup);

  // Raised rotary substructure pedestal
  const pedGeo = new THREE.BoxGeometry(8.2, 1.1, 8.2);
  geoPool.push(pedGeo);
  const ped = new THREE.Mesh(pedGeo, darkSteelMat);
  ped.position.y = 0.55;
  derrickGroup.add(ped);

  // Tapered lattice tower: 6 tiers from y=1.1 to y=31.1
  const tiers = 6;
  const totalH = 30.0;
  const baseHalf = 3.6;
  const topHalf = 1.25;

  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const y0 = 1.1 + t0 * totalH;
    const y1 = 1.1 + t1 * totalH;
    const h0 = THREE.MathUtils.lerp(baseHalf, topHalf, t0);
    const h1 = THREE.MathUtils.lerp(baseHalf, topHalf, t1);

    const c0 = [
      new THREE.Vector3(-h0, y0, -h0),
      new THREE.Vector3(h0, y0, -h0),
      new THREE.Vector3(h0, y0, h0),
      new THREE.Vector3(-h0, y0, h0),
    ];
    const c1 = [
      new THREE.Vector3(-h1, y1, -h1),
      new THREE.Vector3(h1, y1, -h1),
      new THREE.Vector3(h1, y1, h1),
      new THREE.Vector3(-h1, y1, h1),
    ];

    const colMat = i % 2 === 0 ? derrickSteelMat : orangeAccentMat;
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4;
      // Corner legs
      addStrut(derrickGroup, c0[k], c1[k], 0.19 - t0 * 0.06, colMat, geoPool);
      // Horizontal girts
      addStrut(derrickGroup, c1[k], c1[next], 0.11, derrickSteelMat, geoPool);
      // X-bracing diagonals on all 4 faces (skip bottom front gap for BOP access)
      if (!(i === 0 && (k === 0 || k === 2))) {
        addStrut(derrickGroup, c0[k], c1[next], 0.075, derrickSteelMat, geoPool);
        addStrut(derrickGroup, c0[next], c1[k], 0.075, derrickSteelMat, geoPool);
      }
    }
  }

  // Crown block & red aviation warning beacon at summit
  const crownGeo = new THREE.BoxGeometry(3.2, 1.3, 3.2);
  geoPool.push(crownGeo);
  const crown = new THREE.Mesh(crownGeo, safetyYellowMat);
  crown.position.y = totalH + 1.6;
  derrickGroup.add(crown);

  const mastTop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 8), derrickSteelMat);
  geoPool.push(mastTop.geometry);
  mastTop.position.y = totalH + 4.3;
  derrickGroup.add(mastTop);

  const crownBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xff5555,
    emissive: 0xff1e1e,
    emissiveIntensity: 4.0,
  });
  disposables.push(crownBeaconMat);
  const crownBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), crownBeaconMat);
  geoPool.push(crownBeacon.geometry);
  crownBeacon.position.y = totalH + 6.5;
  derrickGroup.add(crownBeacon);
  emergencyBeacons.push({ mesh: crownBeacon, mat: crownBeaconMat });

  // Mid-height racking platform (monkeyboard) with glowing floodlights
  const monkeyGeo = new THREE.BoxGeometry(6.4, 0.28, 6.4);
  geoPool.push(monkeyGeo);
  const monkey = new THREE.Mesh(monkeyGeo, hazardMat);
  monkey.position.y = 16.2;
  derrickGroup.add(monkey);

  // Rotating drill string & rotary table
  const drillString = new THREE.Group();
  const pipeColGeo = new THREE.CylinderGeometry(0.28, 0.28, 28, 12);
  const flangeGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.35, 12);
  const bopGeo = new THREE.CylinderGeometry(1.15, 1.25, 2.2, 14);
  geoPool.push(pipeColGeo, flangeGeo, bopGeo);

  const drillPipe = new THREE.Mesh(pipeColGeo, derrickSteelMat);
  drillPipe.position.y = 15.0;
  drillString.add(drillPipe);
  for (let fy = 4; fy < 26; fy += 4.5) {
    const fl = new THREE.Mesh(flangeGeo, safetyYellowMat);
    fl.position.y = fy;
    drillString.add(fl);
  }
  derrickGroup.add(drillString);

  // Massive red BOP (Blowout Preventer) flanged housing at deck base
  const bop = new THREE.Mesh(bopGeo, pipeRedMat);
  bop.position.y = 2.1;
  derrickGroup.add(bop);

  // Moving yellow travelling block
  const travellingBlock = new THREE.Group();
  const tbBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 1.2), safetyYellowMat);
  geoPool.push(tbBody.geometry);
  travellingBlock.add(tbBody);
  travellingBlock.position.y = 14.0;
  derrickGroup.add(travellingBlock);

  // --- HIGH-PRESSURE DECK PIPELINES ---
  const longPipeGeo = new THREE.CylinderGeometry(0.32, 0.32, 22, 10);
  geoPool.push(longPipeGeo);
  const pipeConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number]; mat: THREE.Material }> = [
    { pos: [7.5, drillY + 0.55, 1.5], rot: [Math.PI / 2, 0, 0], mat: pipeRedMat },
    { pos: [8.4, drillY + 0.45, 1.5], rot: [Math.PI / 2, 0, 0], mat: safetyYellowMat },
    { pos: [-7.5, drillY + 0.55, 0.0], rot: [Math.PI / 2, 0, 0], mat: pipeRedMat },
    { pos: [0, drillY + 0.65, 9.8], rot: [0, 0, Math.PI / 2], mat: safetyYellowMat },
  ];
  for (const cfg of pipeConfigs) {
    const pm = new THREE.Mesh(longPipeGeo, cfg.mat);
    pm.position.set(...cfg.pos);
    pm.rotation.set(...cfg.rot);
    root.add(pm);
  }

  // --- OFFSHORE PEDESTAL CRANE (West Deck) ---
  const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 4.2, 12), safetyYellowMat);
  geoPool.push(craneBase.geometry);
  craneBase.position.set(-13.2, drillY + 2.1, 1.5);
  root.add(craneBase);

  const craneTurret = new THREE.Group();
  craneTurret.position.set(-13.2, drillY + 4.4, 1.5);
  const craneCab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.2), safetyYellowMat);
  geoPool.push(craneCab.geometry);
  craneTurret.add(craneCab);
  addStrut(craneTurret, new THREE.Vector3(-0.5, 0.8, 0.8), new THREE.Vector3(-0.2, 12.0, 11.5), 0.14, orangeAccentMat, geoPool);
  addStrut(craneTurret, new THREE.Vector3(0.5, 0.8, 0.8), new THREE.Vector3(0.2, 12.0, 11.5), 0.14, orangeAccentMat, geoPool);
  addStrut(craneTurret, new THREE.Vector3(0, 12.0, 11.5), new THREE.Vector3(0, 4.5, 11.5), 0.05, derrickSteelMat, geoPool);
  root.add(craneTurret);

  // --- 4 ORANGE FLOODLIGHT TOWERS ---
  const towerCoords: Array<[number, number]> = [
    [-16.2, -13.2],
    [16.2, -13.2],
    [-16.2, 13.2],
    [16.2, 13.2],
  ];
  const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 9.5, 8);
  const lampHeadGeo = new THREE.BoxGeometry(1.5, 0.55, 0.45);
  geoPool.push(poleGeo, lampHeadGeo);
  for (const [fx, fz] of towerCoords) {
    const pole = new THREE.Mesh(poleGeo, darkSteelMat);
    pole.position.set(fx, drillY + 4.75, fz);
    root.add(pole);
    const head = new THREE.Mesh(lampHeadGeo, warmGlowMat);
    head.position.set(fx, drillY + 9.4, fz);
    head.lookAt(0, drillY + 2, 0);
    root.add(head);
  }

  // --- ORANGE FREE-FALL LIFEBOAT CAPSULE (SE Edge) ---
  const lifeboatGroup = new THREE.Group();
  lifeboatGroup.position.set(16.8, drillY + 1.4, 10.5);
  const hullGeo = new THREE.CapsuleGeometry(1.15, 3.6, 6, 12);
  geoPool.push(hullGeo);
  const lbHull = new THREE.Mesh(hullGeo, orangeAccentMat);
  lbHull.rotation.z = Math.PI / 2;
  lbHull.rotation.y = 0.25;
  const lbCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 1.3), glassMat);
  geoPool.push(lbCanopy.geometry);
  lbCanopy.position.set(0.4, 0.9, 0);
  lifeboatGroup.add(lbHull, lbCanopy);
  root.add(lifeboatGroup);

  // =========================================================================
  // LAYER 1: ANA KONTROL ODASI (THE COMMAND DECK) — y = 14.0
  // =========================================================================
  const cmdY = 14.0;
  const cmdFloorGeo = new THREE.BoxGeometry(24, 0.45, 7.6);
  geoPool.push(cmdFloorGeo);
  const cmdFloor = new THREE.Mesh(cmdFloorGeo, indoorFloorMat);
  cmdFloor.position.set(0, cmdY - 0.225, -11.4);
  cmdFloor.receiveShadow = true;
  root.add(cmdFloor);

  // Supporting steel columns beneath Command Deck
  for (const cx of [-10.5, -3.5, 3.5, 10.5]) {
    addStrut(root, new THREE.Vector3(cx, drillY, -8.2), new THREE.Vector3(cx, cmdY - 0.2, -8.2), 0.28, darkSteelMat, geoPool);
    addStrut(root, new THREE.Vector3(cx, drillY, -14.5), new THREE.Vector3(cx, cmdY - 0.2, -14.5), 0.28, darkSteelMat, geoPool);
  }

  walkZones.push({
    id: 'command_main',
    deck: 'command',
    minX: -11.4,
    maxX: 11.4,
    minZ: -14.6,
    maxZ: -8.0,
    y: cmdY,
    exposed: false,
  });

  // Command Deck walls, roof & panoramic bridge windows facing the Drilling Derrick
  const cmdBack = new THREE.Mesh(new THREE.BoxGeometry(24, 4.1, 0.35), navyHullMat);
  const cmdSideL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.1, 7.6), navyHullMat);
  const cmdSideR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.1, 7.6), navyHullMat);
  const cmdRoof = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.5, 8.2), darkSteelMat);
  const cmdGlass = new THREE.Mesh(new THREE.PlaneGeometry(18.0, 2.3), glassMat);
  const cmdSill = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.15, 0.35), navyHullMat);
  geoPool.push(cmdBack.geometry, cmdSideL.geometry, cmdSideR.geometry, cmdRoof.geometry, cmdGlass.geometry, cmdSill.geometry);

  cmdBack.position.set(0, cmdY + 2.05, -15.1);
  cmdSideL.position.set(-11.9, cmdY + 2.05, -11.4);
  cmdSideR.position.set(11.9, cmdY + 2.05, -11.4);
  cmdRoof.position.set(0, cmdY + 4.3, -11.4);
  cmdGlass.position.set(0, cmdY + 2.4, -7.65);
  cmdGlass.renderOrder = 3;
  cmdSill.position.set(0, cmdY + 0.58, -7.65);
  root.add(cmdBack, cmdSideL, cmdSideR, cmdRoof, cmdGlass, cmdSill);

  // Giant live pressure schematic & radar display on Command Deck back wall
  const schemMat = new THREE.MeshBasicMaterial({ map: schematicDisplay.texture });
  disposables.push(schemMat);
  const schemMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.2), schemMat);
  geoPool.push(schemMesh.geometry);
  schemMesh.position.set(0, cmdY + 2.2, -14.85);
  root.add(schemMesh);

  // Console desks facing the panoramic bridge windows
  const deskGeo = new THREE.BoxGeometry(11.0, 0.95, 1.1);
  geoPool.push(deskGeo);
  const desk = new THREE.Mesh(deskGeo, darkSteelMat);
  desk.position.set(0, cmdY + 0.48, -8.7);
  root.add(desk);

  // Overhead Command Deck interior lighting strips
  const cmdLight = new THREE.PointLight(0x88d4ff, 18, 18, 1.5);
  cmdLight.position.set(0, cmdY + 3.6, -11.4);
  const cmdStrip = new THREE.Mesh(new THREE.BoxGeometry(8, 0.12, 0.35), coldGlowMat);
  geoPool.push(cmdStrip.geometry);
  cmdStrip.position.set(0, cmdY + 3.95, -11.4);
  root.add(cmdLight, cmdStrip);

  // Sign above Command Deck bridge
  const bridgeSign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.0), hullSignMat);
  geoPool.push(bridgeSign.geometry);
  bridgeSign.position.set(0, cmdY + 4.9, -7.3);
  root.add(bridgeSign);

  // Staircase connecting Layer 2 (Drilling 10.0) -> Layer 1 (Command 14.0)
  addStaircase(
    root,
    stairRamps,
    'stair_drilling_command',
    -10.2,
    -1.2,
    -8.0,
    drillY,
    cmdY,
    2.2,
    true,
    darkSteelMat,
    safetyYellowMat,
    geoPool,
  );

  // =========================================================================
  // LAYER 5: HELİKOPTER PİSTİ VE GAZ YAKMA KULESİ (HELIDECK & FLARE) — y = 18.5
  // =========================================================================
  const heliY = 18.5;
  const heliCenter = new THREE.Vector3(-10.5, heliY, 12.2);

  // Octagonal Helideck slab
  const heliGeo = new THREE.CylinderGeometry(8.8, 8.8, 0.55, 8);
  geoPool.push(heliGeo);
  const heliTopMat = new THREE.MeshStandardMaterial({
    map: helideckTex,
    metalness: 0.25,
    roughness: 0.52,
  });
  disposables.push(heliTopMat);
  const heliPad = new THREE.Mesh(heliGeo, [hazardMat, heliTopMat, darkSteelMat]);
  heliPad.position.set(heliCenter.x, heliY - 0.275, heliCenter.z);
  heliPad.receiveShadow = true;
  root.add(heliPad);

  // Heavy angled cantilever trusses supporting the Helideck
  for (const [ox, oz] of [
    [-5.5, -5.5],
    [5.5, -5.5],
    [-5.5, 5.5],
    [5.5, 5.5],
  ]) {
    addStrut(
      root,
      new THREE.Vector3(heliCenter.x + ox * 0.55, drillY, heliCenter.z + oz * 0.45),
      new THREE.Vector3(heliCenter.x + ox, heliY - 0.4, heliCenter.z + oz),
      0.34,
      darkSteelMat,
      geoPool,
    );
  }

  // Green perimeter helideck aviation lights
  const perimeterLightGeo = new THREE.SphereGeometry(0.18, 8, 8);
  geoPool.push(perimeterLightGeo);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pl = new THREE.Mesh(perimeterLightGeo, greenBeaconMat);
    pl.position.set(
      heliCenter.x + Math.cos(a) * 8.15,
      heliY + 0.14,
      heliCenter.z + Math.sin(a) * 8.15,
    );
    root.add(pl);
  }

  walkZones.push({
    id: 'helideck_pad',
    deck: 'helideck',
    minX: heliCenter.x - 7.6,
    maxX: heliCenter.x + 7.6,
    minZ: heliCenter.z - 7.6,
    maxZ: heliCenter.z + 7.6,
    y: heliY,
    exposed: true,
  });

  // Staircase from Layer 1 (Command Deck Roof / East side) & Layer 2 up to Helideck
  addStaircase(
    root,
    stairRamps,
    'stair_command_helideck',
    10.2,
    -8.0,
    -1.0,
    cmdY,
    heliY,
    2.2,
    true,
    darkSteelMat,
    safetyYellowMat,
    geoPool,
  );

  // Upper sky-catwalk linking East Flare platform, Command Deck roof & Helideck
  const catwalkNorth = new THREE.Mesh(new THREE.BoxGeometry(24, 0.3, 3.0), deckGratingMat);
  catwalkNorth.position.set(0, heliY - 0.15, 0.2);
  const catwalkWest = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 13.0), deckGratingMat);
  catwalkWest.position.set(-10.5, heliY - 0.15, 4.8);
  geoPool.push(catwalkNorth.geometry, catwalkWest.geometry);
  root.add(catwalkNorth, catwalkWest);

  walkZones.push(
    {
      id: 'helideck_catwalk_north',
      deck: 'helideck',
      minX: -12.0,
      maxX: 12.2,
      minZ: -1.4,
      maxZ: 1.8,
      y: heliY,
      exposed: true,
    },
    {
      id: 'helideck_catwalk_west',
      deck: 'helideck',
      minX: -12.0,
      maxX: -9.0,
      minZ: -1.2,
      maxZ: 11.2,
      y: heliY,
      exposed: true,
    },
  );
  addRailing(root, -9.0, -1.2, 9.0, -1.2, heliY, safetyYellowMat, geoPool);
  addRailing(root, -9.0, 1.6, 12.0, 1.6, heliY, safetyYellowMat, geoPool);

  // --- TOWERING ANGLED FLARE STACK BOOM & MASTER GAS FLAME ---
  const flareBase = new THREE.Vector3(11.5, heliY, -1.0);
  const flareTip = new THREE.Vector3(24.0, 34.0, -18.0);
  addStrut(root, flareBase.clone().add(new THREE.Vector3(-0.7, 0, 0)), flareTip.clone().add(new THREE.Vector3(-0.25, 0, 0)), 0.22, orangeAccentMat, geoPool);
  addStrut(root, flareBase.clone().add(new THREE.Vector3(0.7, 0, 0)), flareTip.clone().add(new THREE.Vector3(0.25, 0, 0)), 0.22, orangeAccentMat, geoPool);
  addStrut(root, flareBase.clone().add(new THREE.Vector3(0, -1.2, 0.7)), flareTip, 0.22, darkSteelMat, geoPool);
  // Central gas conduit pipe up the flare boom
  addStrut(root, flareBase, flareTip, 0.36, pipeRedMat, geoPool);

  // Burner nozzle crown
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.65, 2.2, 12), darkSteelMat);
  geoPool.push(nozzle.geometry);
  nozzle.position.copy(flareTip);
  root.add(nozzle);

  // Crossed GLSL additive flame sheets so the towering blaze looks volumetric from every angle
  const flameGeo = new THREE.PlaneGeometry(9.5, 16.5, 8, 16);
  flameGeo.translate(0, 7.6, 0);
  geoPool.push(flameGeo);
  for (let i = 0; i < 3; i++) {
    const fMat = createFlameMaterial(1.15);
    flareFlameMaterials.push(fMat);
    disposables.push(fMat);
    const fMesh = new THREE.Mesh(flameGeo, fMat);
    fMesh.position.copy(flareTip).add(new THREE.Vector3(0, 0.6, 0));
    fMesh.rotation.y = (i * Math.PI) / 3;
    fMesh.renderOrder = 5;
    root.add(fMesh);
  }

  // Intense flickering flare point light illuminating the entire midnight storm
  const flareLight = new THREE.PointLight(0xff7220, 420, 95, 1.35);
  flareLight.position.copy(flareTip).add(new THREE.Vector3(0, 4.5, 0));
  root.add(flareLight);

  // =========================================================================
  // RESCUE HELICOPTER (Anatolia-Alpha Evacuation Finale)
  // =========================================================================
  const heliGroup = new THREE.Group();
  const hBody = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 3.8, 6, 12), orangeAccentMat);
  hBody.rotation.x = Math.PI / 2;
  const hStripe = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.35, 3.6), derrickSteelMat);
  const hCockpit = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), glassMat);
  hCockpit.position.set(0, 0.25, 1.85);
  const hTail = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.55, 5.4, 8), orangeAccentMat);
  hTail.rotation.x = Math.PI / 2;
  hTail.position.set(0, 0.35, -4.4);
  const hFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.9), safetyYellowMat);
  hFin.position.set(0, 1.0, -6.9);

  // Twin skids
  const skidGeo = new THREE.CylinderGeometry(0.08, 0.08, 4.4, 6);
  const skidL = new THREE.Mesh(skidGeo, darkSteelMat);
  skidL.rotation.x = Math.PI / 2;
  skidL.position.set(-1.15, -1.35, 0.3);
  const skidR = skidL.clone();
  skidR.position.x = 1.15;

  // Main spinning rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.65, 0.2);
  const rBladeGeo = new THREE.BoxGeometry(9.6, 0.06, 0.32);
  const rb1 = new THREE.Mesh(rBladeGeo, darkSteelMat);
  const rb2 = rb1.clone();
  rb2.rotation.y = Math.PI / 2;
  mainRotor.add(rb1, rb2);

  // Tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.25, 1.15, -6.9);
  const trBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.16), safetyYellowMat);
  tailRotor.add(trBlade);

  const heliSpot = new THREE.SpotLight(0xdbeafe, 160, 48, Math.PI / 5, 0.45, 1.4);
  heliSpot.position.set(0, -0.5, 2.2);
  heliSpot.target.position.set(0, -12, 3.0);
  heliGroup.add(
    hBody,
    hStripe,
    hCockpit,
    hTail,
    hFin,
    skidL,
    skidR,
    mainRotor,
    tailRotor,
    heliSpot,
    heliSpot.target,
  );
  geoPool.push(
    hBody.geometry,
    hStripe.geometry,
    hCockpit.geometry,
    hTail.geometry,
    hFin.geometry,
    skidGeo,
    rBladeGeo,
    trBlade.geometry,
  );

  // Start parked far out in the stormy sky until finale triggers
  heliGroup.position.set(-65, 42, 65);
  heliGroup.visible = false;
  root.add(heliGroup);

  disposables.push(...geoPool);

  return {
    root,
    walkZones,
    stairRamps,
    schematicDisplay,
    flareFlameMaterials,
    flareLight,
    drillString,
    travellingBlock,
    turbineRotors,
    craneTurret,
    bilgeWater,
    lifeboatGroup,
    helicopter: {
      group: heliGroup,
      mainRotor,
      tailRotor,
      spotLight: heliSpot,
    },
    emergencyBeacons,
    disposables,
  };
}
