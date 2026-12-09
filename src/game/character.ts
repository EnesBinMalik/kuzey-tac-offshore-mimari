import * as THREE from 'three';
import { ToolId } from './types';

export interface EngineerCharacter {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  headlamp: THREE.SpotLight;
  headlampCone: THREE.Mesh;
  diegeticSpineMat: THREE.MeshStandardMaterial;
  tools: Record<ToolId, THREE.Group>;
  setActiveTool: (tool: ToolId) => void;
  setHeadlamp: (on: boolean) => void;
  updateAnimation: (params: {
    dt: number;
    time: number;
    moveSpeed: number;
    acting: boolean;
    windSway: number;
    strain: number;
    firstPerson: boolean;
  }) => void;
  dispose: () => void;
}

/**
 * Composite multi-part 3D model of Chief Platform Engineer ENES ÖZTÜRK:
 * - Dark orange & navy waterproof heavy offshore engineering suit
 * - Reflective safety stripes
 * - Auto-inflatable chest life vest & emergency radio with antenna
 * - Heavy industrial pipe wrenches clipped to belt
 * - Yellow safety helmet with tinted visor & high-lumen SpotLight headlamp
 * - Diegetic back pressure/stamina spine indicator
 * - 4 switchable 3D engineering tools
 */
export function createEnesOzturkCharacter(): EngineerCharacter {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const suitOrange = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.34, // wet waterproof fabric sheen
    metalness: 0.12,
  });
  const suitNavy = new THREE.MeshStandardMaterial({
    color: 0x0f1e30,
    roughness: 0.42,
    metalness: 0.18,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.55,
    metalness: 0.08,
  });
  const reflectMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x94a3b8,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.85,
  });
  const helmetYellow = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.15,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x162535,
    roughness: 0.08,
    metalness: 0.72,
  });
  const metalToolMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.28,
    metalness: 0.88,
  });
  const empGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 2.2,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x11151c,
    roughness: 0.65,
    metalness: 0.2,
  });
  const diegeticSpineMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
  });
  const lampLensMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d1,
    emissiveIntensity: 4.5,
  });
  mats.push(
    suitOrange,
    suitNavy,
    vestMat,
    reflectMat,
    helmetYellow,
    visorMat,
    metalToolMat,
    empGlowMat,
    bootMat,
    diegeticSpineMat,
    lampLensMat,
  );

  // Legs (pivoted at hips y = 0.84, boots flush at y = 0)
  const makeLeg = (xOff: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.84, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.10, 0.72, 8), suitNavy);
    thigh.position.y = -0.36;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.06, 8), reflectMat);
    stripe.position.y = -0.54;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.28), bootMat);
    boot.position.set(0, -0.76, 0.05);
    geos.push(thigh.geometry, stripe.geometry, boot.geometry);
    leg.add(thigh, stripe, boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso (heavy dark orange-navy coverall)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), suitOrange);
  torso.position.y = 1.15;
  const shoulderYoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.30), suitNavy);
  shoulderYoke.position.y = 1.38;
  const reflectBelt = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.05, 0.30), reflectMat);
  reflectBelt.position.y = 1.18;
  geos.push(torso.geometry, shoulderYoke.geometry, reflectBelt.geometry);
  bodyGroup.add(torso, shoulderYoke, reflectBelt);

  // Auto-inflatable chest life vest collar & front emergency radio
  const vestL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.08), vestMat);
  vestL.position.set(-0.13, 1.24, 0.15);
  const vestR = vestL.clone();
  vestR.position.x = 0.13;
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.05), bootMat);
  radio.position.set(-0.14, 1.30, 0.20);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), bootMat);
  antenna.position.set(-0.16, 1.44, 0.20);
  geos.push(vestL.geometry, radio.geometry, antenna.geometry);
  bodyGroup.add(vestL, vestR, radio, antenna);

  // Tool belt with clipped heavy industrial pipe wrenches
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.09, 0.31), bootMat);
  belt.position.y = 0.87;
  const beltWrench = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.05), metalToolMat);
  beltWrench.position.set(-0.27, 0.78, 0.02);
  beltWrench.rotation.z = 0.2;
  geos.push(belt.geometry, beltWrench.geometry);
  bodyGroup.add(belt, beltWrench);

  // Back oxygen/battery pack with subtle diegetic status bar
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.14), suitNavy);
  pack.position.set(0, 1.18, -0.20);
  const spineBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.03), diegeticSpineMat);
  spineBar.position.set(0, 1.18, -0.275);
  geos.push(pack.geometry, spineBar.geometry);
  bodyGroup.add(pack, spineBar);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 1.38, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.56, 8), suitOrange);
  lSleeve.position.y = -0.26;
  const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), bootMat);
  lGlove.position.y = -0.56;
  leftArm.add(lSleeve, lGlove);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 1.38, 0);
  const rSleeve = lSleeve.clone();
  const rGlove = lGlove.clone();
  rightArm.add(rSleeve, rGlove);
  geos.push(lSleeve.geometry, lGlove.geometry);
  bodyGroup.add(leftArm, rightArm);

  // 4 Switchable 3D Engineering Tools attached to right hand
  const toolAnchor = new THREE.Group();
  toolAnchor.position.set(0, -0.54, 0.08);
  rightArm.add(toolAnchor);

  // 1. Heavy Pipe Wrench
  const wrenchTool = new THREE.Group();
  const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.48), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.5 }));
  wHandle.position.z = 0.2;
  const wJaw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.11), metalToolMat);
  wJaw.position.set(0, 0.03, 0.44);
  wrenchTool.add(wHandle, wJaw);
  geos.push(wHandle.geometry, wJaw.geometry);
  mats.push(wHandle.material);

  // 2. High-Pressure Foam Nozzle
  const foamTool = new THREE.Group();
  const fBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.58, 8), metalToolMat);
  fBarrel.rotation.x = Math.PI / 2;
  fBarrel.position.z = 0.25;
  const fTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.14, 8), helmetYellow);
  fTip.rotation.x = Math.PI / 2;
  fTip.position.z = 0.54;
  foamTool.add(fBarrel, fTip);
  geos.push(fBarrel.geometry, fTip.geometry);

  // 3. Waterproof Arc Welder Torch
  const welderTool = new THREE.Group();
  const wdBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.42), suitNavy);
  wdBody.position.z = 0.18;
  const wdRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 6), empGlowMat);
  wdRod.rotation.x = Math.PI / 2;
  wdRod.position.z = 0.46;
  welderTool.add(wdBody, wdRod);
  geos.push(wdBody.geometry, wdRod.geometry);

  // 4. EMP Breaker Crowbar
  const empTool = new THREE.Group();
  const eShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), metalToolMat);
  eShaft.rotation.x = Math.PI / 2;
  eShaft.position.z = 0.30;
  const eCoil = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12), empGlowMat);
  eCoil.position.z = 0.54;
  empTool.add(eShaft, eCoil);
  geos.push(eShaft.geometry, eCoil.geometry);

  const tools: Record<ToolId, THREE.Group> = {
    wrench: wrenchTool,
    foam: foamTool,
    welder: welderTool,
    emp: empTool,
  };
  toolAnchor.add(wrenchTool, foamTool, welderTool, empTool);

  // Head & Yellow Safety Helmet with high-lumen SpotLight headlamp
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), suitNavy);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    helmetYellow,
  );
  helmet.position.y = 0.02;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 12), helmetYellow);
  brim.position.set(0, 0.03, 0.03);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), visorMat);
  visor.position.set(0, -0.01, 0.12);
  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.06), bootMat);
  lampHousing.position.set(0, 0.10, 0.16);
  const lampLens = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.038), lampLensMat);
  lampLens.position.set(0, 0.10, 0.195);
  geos.push(head.geometry, helmet.geometry, brim.geometry, visor.geometry, lampHousing.geometry, lampLens.geometry);
  headGroup.add(head, helmet, brim, visor, lampHousing, lampLens);
  bodyGroup.add(headGroup);

  // High-lumen SpotLight headlamp illuminating rain & steel grating
  const headlamp = new THREE.SpotLight(0xfff4d6, 95, 38, Math.PI / 4.2, 0.55, 1.35);
  headlamp.position.set(0, 1.66, 0.24);
  headlamp.target.position.set(0, 1.25, 10.0);
  group.add(headlamp, headlamp.target);

  // Subtle volumetric light beam cone cutting through the rain
  const coneGeo = new THREE.ConeGeometry(1.75, 9.0, 12, 1, true);
  coneGeo.translate(0, -4.5, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffecc2,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  geos.push(coneGeo);
  mats.push(coneMat);
  const headlampCone = new THREE.Mesh(coneGeo, coneMat);
  headlampCone.position.set(0, 1.66, 0.24);
  group.add(headlampCone);

  const setActiveTool = (active: ToolId) => {
    (Object.keys(tools) as ToolId[]).forEach((k) => {
      tools[k].visible = k === active;
    });
  };
  setActiveTool('wrench');

  const setHeadlamp = (on: boolean) => {
    headlamp.visible = on;
    headlampCone.visible = on;
    lampLensMat.emissiveIntensity = on ? 4.5 : 0.1;
  };

  let walkPhase = 0;

  const updateAnimation = (params: {
    dt: number;
    time: number;
    moveSpeed: number;
    acting: boolean;
    windSway: number;
    strain: number;
    firstPerson: boolean;
  }) => {
    const { dt, time, moveSpeed, acting, windSway, strain, firstPerson } = params;
    bodyGroup.visible = !firstPerson;
    headlampCone.visible = headlamp.visible && !firstPerson;

    if (moveSpeed > 0.2) {
      walkPhase += dt * moveSpeed * 2.15;
    } else {
      walkPhase = THREE.MathUtils.damp(walkPhase, Math.round(walkPhase / Math.PI) * Math.PI, 6, dt);
    }

    const stride = Math.min(1, moveSpeed / 5.5) * 0.62;
    leftLeg.rotation.x = Math.sin(walkPhase) * stride;
    rightLeg.rotation.x = -Math.sin(walkPhase) * stride;
    leftArm.rotation.x = -Math.sin(walkPhase) * stride * 0.7;

    if (acting) {
      rightArm.rotation.x = -1.15 + Math.sin(time * 14) * 0.22;
      rightArm.rotation.z = -0.15 + Math.cos(time * 10) * 0.1;
    } else {
      rightArm.rotation.x = Math.sin(walkPhase) * stride * 0.55 - 0.35;
      rightArm.rotation.z = 0;
    }

    // Physical balance lean against storm wind gusts
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, windSway * 0.12, 4, dt);
    bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * stride * 0.09;

    // Diegetic spine LED shifts green -> amber -> red with fatigue/injury
    if (strain > 0.65) {
      diegeticSpineMat.color.setHex(0xef4444);
      diegeticSpineMat.emissive.setHex(0xef4444);
    } else if (strain > 0.35) {
      diegeticSpineMat.color.setHex(0xf59e0b);
      diegeticSpineMat.emissive.setHex(0xf59e0b);
    } else {
      diegeticSpineMat.color.setHex(0x22c55e);
      diegeticSpineMat.emissive.setHex(0x22c55e);
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    headlamp,
    headlampCone,
    diegeticSpineMat,
    tools,
    setActiveTool,
    setHeadlamp,
    updateAnimation,
    dispose,
  };
}
