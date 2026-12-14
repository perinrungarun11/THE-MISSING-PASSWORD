import * as THREE from 'three';
import type { LessonSoundTheme } from '../../types';

export interface ProceduralTextures {
  stoneBump: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  paperGrain: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export interface ThemeDiorama {
  group: THREE.Group;
  theme: LessonSoundTheme;
  accentHex: number;
  rimHex: number;
  animate: (elapsed: number, dt: number, reducedMotion: boolean) => void;
}

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(): ProceduralTextures {
  // 1. Stone / coastal masonry bump map
  const [stoneCanvas, stoneCtx] = createCanvas(256);
  stoneCtx.fillStyle = '#808080';
  stoneCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    stoneCtx.fillStyle = '#525252';
    stoneCtx.fillRect(0, y, 256, 2);
    for (let x = -24 + offset; x < 256; x += 48) {
      stoneCtx.fillStyle = '#4f4f4f';
      stoneCtx.fillRect(x, y, 2, 32);
      const shade = 115 + Math.floor(Math.random() * 45);
      stoneCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      stoneCtx.fillRect(x + 3, y + 3, 42, 26);
    }
  }
  const stoneBump = new THREE.CanvasTexture(stoneCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(3, 4);

  // 2. Warm walnut wood grain
  const [woodCanvas, woodCtx] = createCanvas(256);
  woodCtx.fillStyle = '#5c3a21';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const y = i * 4;
    const tone = 42 + Math.floor(Math.sin(i * 0.45) * 14 + Math.random() * 10);
    woodCtx.fillStyle = `rgba(${tone + 35}, ${tone + 12}, ${tone - 10}, 0.45)`;
    woodCtx.fillRect(0, y, 256, 3);
  }
  const woodGrain = new THREE.CanvasTexture(woodCanvas);
  woodGrain.colorSpace = THREE.SRGBColorSpace;
  woodGrain.wrapS = THREE.RepeatWrapping;
  woodGrain.wrapT = THREE.RepeatWrapping;

  // 3. Aged parchment / dossier page grain
  const [paperCanvas, paperCtx] = createCanvas(256);
  paperCtx.fillStyle = '#efe5d0';
  paperCtx.fillRect(0, 0, 256, 256);
  paperCtx.fillStyle = 'rgba(110, 92, 68, 0.22)';
  for (let y = 26; y < 230; y += 16) {
    const lineW = 140 + Math.floor(Math.random() * 64);
    paperCtx.fillRect(24, y, lineW, 3);
  }
  const paperGrain = new THREE.CanvasTexture(paperCanvas);
  paperGrain.colorSpace = THREE.SRGBColorSpace;

  // 4. Water ripple bump texture
  const [waterCanvas, waterCtx] = createCanvas(256);
  waterCtx.fillStyle = '#808080';
  waterCtx.fillRect(0, 0, 256, 256);
  for (let r = 12; r < 140; r += 14) {
    waterCtx.strokeStyle = r % 28 === 0 ? 'rgba(220,220,220,0.4)' : 'rgba(60,60,60,0.35)';
    waterCtx.lineWidth = 3;
    waterCtx.beginPath();
    waterCtx.arc(128, 128, r, 0, Math.PI * 2);
    waterCtx.stroke();
  }
  const waterRipple = new THREE.CanvasTexture(waterCanvas);
  waterRipple.wrapS = THREE.RepeatWrapping;
  waterRipple.wrapT = THREE.RepeatWrapping;

  // 5. Soft radial contact shadow
  const [shadowCanvas, shadowCtx] = createCanvas(256);
  const grad = shadowCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.35)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shadowCtx.fillStyle = grad;
  shadowCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return { stoneBump, woodGrain, paperGrain, waterRipple, contactShadow };
}

function addContactShadow(group: THREE.Group, tex: THREE.CanvasTexture, radius = 2.6) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  group.add(mesh);
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function buildLighthouseDiorama(textures: ProceduralTextures): ThemeDiorama {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 2.75);

  // 1. Lake water plinth disc
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0b3a5b,
    roughness: 0.16,
    metalness: 0.25,
    bumpMap: textures.waterRipple,
    bumpScale: 0.035,
  });
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.16, 48), waterMat);
  waterDisc.position.y = 0.08;
  group.add(waterDisc);

  // Outer brass bezel ring around lake diorama
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.82,
  });
  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.055, 16, 64), rimMat);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = 0.14;
  group.add(baseRim);

  // 2. Coastal rocky cliff island
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const mainCliff = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.48, 0.56, 9), rockMat);
  mainCliff.position.set(0, 0.42, 0);
  group.add(mainCliff);

  const rockOffsets: [number, number, number, number][] = [
    [-0.95, 0.24, 0.65, 0.36],
    [0.88, 0.22, -0.58, 0.32],
    [0.52, 0.2, 0.92, 0.28],
    [-0.65, 0.26, -0.78, 0.34],
  ];
  rockOffsets.forEach(([x, y, z, r], i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
    rock.position.set(x, y, z);
    rock.rotation.set(i * 0.5, i * 1.1, 0);
    rock.scale.set(1.2, 0.72, 1.0);
    group.add(rock);
  });

  // 3. Stone lighthouse tower with coastal masonry bump
  const towerStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.86,
    metalness: 0.02,
    bumpMap: textures.stoneBump,
    bumpScale: 0.04,
  });
  const towerPlinthMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.88,
    metalness: 0.08,
  });

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.32, 24), towerPlinthMat);
  towerBase.position.y = 0.84;
  group.add(towerBase);

  const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.54, 1.85, 24), towerStoneMat);
  towerShaft.position.y = 1.92;
  group.add(towerShaft);

  // Red maritime accent band near top
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.65,
    metalness: 0.05,
  });
  const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.415, 0.32, 24), bandMat);
  towerBand.position.y = 2.52;
  group.add(towerBand);

  // 4. Gallery deck & iron railing
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.75,
  });
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.44, 0.1, 24), deckMat);
  galleryDeck.position.y = 2.88;
  group.add(galleryDeck);

  const railing = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.022, 10, 32), deckMat);
  railing.rotation.x = Math.PI / 2;
  railing.position.y = 3.04;
  group.add(railing);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), deckMat);
    post.position.set(Math.cos(angle) * 0.51, 2.96, Math.sin(angle) * 0.51);
    group.add(post);
  }

  // 5. Lantern room glass + rotating Fresnel beacon & dual light cones
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
  });
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 16), glassMat);
  lanternGlass.position.y = 3.14;
  group.add(lanternGlass);

  const beaconGroup = new THREE.Group();
  beaconGroup.position.y = 3.14;

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.8,
    roughness: 0.2,
  });
  const beaconCore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), coreMat);
  beaconGroup.add(beaconCore);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(0.55, 2.5, 20, 1, true);
  beamGeo.translate(0, -1.25, 0);

  const beamLeft = new THREE.Mesh(beamGeo, beamMat);
  beamLeft.rotation.z = Math.PI / 2;
  beaconGroup.add(beamLeft);

  const beamRight = new THREE.Mesh(beamGeo, beamMat);
  beamRight.rotation.z = -Math.PI / 2;
  beaconGroup.add(beamRight);

  group.add(beaconGroup);

  // 6. Copper dome roof & brass finial
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.28,
    metalness: 0.88,
  });
  const roofCone = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.34, 16), copperMat);
  roofCone.position.y = 3.52;
  group.add(roofCone);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.24, 8), copperMat);
  finial.position.y = 3.76;
  group.add(finial);

  // 7. Keeper's cottage with glowing window beside tower
  const cottageGroup = new THREE.Group();
  cottageGroup.position.set(0.68, 0.7, 0.28);
  cottageGroup.rotation.y = -0.35;

  const cottageWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.36, 0.42),
    towerStoneMat
  );
  cottageWall.position.y = 0.18;
  cottageGroup.add(cottageWall);

  const cottageRoof = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 0.26, 4),
    bandMat
  );
  cottageRoof.rotation.y = Math.PI / 4;
  cottageRoof.position.y = 0.48;
  cottageGroup.add(cottageRoof);

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.02), windowMat);
  windowMesh.position.set(0, 0.2, 0.215);
  cottageGroup.add(windowMesh);
  group.add(cottageGroup);

  // 8. Floating ghost mist ring subtle cue
  const mistMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.42,
    roughness: 0.2,
  });
  const mistOrb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), mistMat);
  mistOrb.position.set(-0.85, 1.55, 0.65);
  group.add(mistOrb);

  enableShadows(group, true, true);
  // Prevent transparent beams from casting harsh shadows
  beamLeft.castShadow = false;
  beamRight.castShadow = false;
  lanternGlass.castShadow = false;

  return {
    group,
    theme: 'lighthouse',
    accentHex: 0xf59e0b,
    rimHex: 0x38bdf8,
    animate: (elapsed, _dt, reducedMotion) => {
      if (reducedMotion) return;
      beaconGroup.rotation.y = elapsed * 0.9;
      mistOrb.position.y = 1.55 + Math.sin(elapsed * 1.8) * 0.16;
      mistOrb.position.x = Math.cos(elapsed * 0.65) * 0.92;
      mistOrb.position.z = Math.sin(elapsed * 0.65) * 0.92;
    },
  };
}

function buildMysteryDiorama(textures: ProceduralTextures): ThemeDiorama {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 2.55);

  // 1. Polished walnut detective desk plinth
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a28,
    map: textures.woodGrain,
    roughness: 0.48,
    metalness: 0.06,
  });
  const deskPlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.28, 0.22, 48), walnutMat);
  deskPlinth.position.y = 0.11;
  group.add(deskPlinth);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.92,
  });
  const deskTrim = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.04, 14, 64), brassMat);
  deskTrim.rotation.x = Math.PI / 2;
  deskTrim.position.y = 0.21;
  group.add(deskTrim);

  // 2. Open hardbound Mystery Dossier / Archive Book
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.05,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    map: textures.paperGrain,
    roughness: 0.92,
    metalness: 0.0,
  });

  const bookGroup = new THREE.Group();
  bookGroup.position.set(-0.12, 0.26, 0.16);
  bookGroup.rotation.y = 0.2;

  const leftCover = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 1.5), coverMat);
  leftCover.position.set(-0.58, 0, 0);
  leftCover.rotation.z = -0.06;
  bookGroup.add(leftCover);

  const rightCover = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 1.5), coverMat);
  rightCover.position.set(0.58, 0, 0);
  rightCover.rotation.z = 0.06;
  bookGroup.add(rightCover);

  const leftPages = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.11, 1.4), pageMat);
  leftPages.position.set(-0.56, 0.075, 0);
  leftPages.rotation.z = -0.06;
  bookGroup.add(leftPages);

  const rightPages = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.11, 1.4), pageMat);
  rightPages.position.set(0.56, 0.075, 0);
  rightPages.rotation.z = 0.06;
  bookGroup.add(rightPages);
  group.add(bookGroup);

  // 3. Vintage Desk Banker's Lamp
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-0.98, 0.22, -0.78);
  lampGroup.rotation.y = 0.55;

  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.09, 24), brassMat);
  lampBase.position.y = 0.045;
  lampGroup.add(lampBase);

  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.95, 12), brassMat);
  lampStem.position.y = 0.52;
  lampGroup.add(lampStem);

  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.05), brassMat);
  lampArm.position.set(0.18, 0.98, 0);
  lampGroup.add(lampArm);

  const emeraldGlassMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.15,
  });
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.3, 0.42, 16, 1, false, 0, Math.PI),
    emeraldGlassMat
  );
  shade.rotation.z = Math.PI / 2;
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0.36, 0.96, 0);
  lampGroup.add(shade);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 2.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), bulbMat);
  bulb.position.set(0.36, 0.88, 0);
  lampGroup.add(bulb);
  group.add(lampGroup);

  // 4. Floating Magnifying Glass inspecting the dossier
  const lensGroup = new THREE.Group();
  lensGroup.position.set(0.38, 1.05, 0.28);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 14, 36), brassMat);
  bezel.rotation.x = Math.PI * 0.34;
  lensGroup.add(bezel);

  const glassLensMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.2,
    transparent: true,
    opacity: 0.38,
  });
  const lensGlass = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), glassLensMat);
  lensGlass.rotation.x = Math.PI * 0.34;
  lensGroup.add(lensGlass);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 12), walnutMat);
  handle.position.set(0.55, -0.35, 0.38);
  handle.rotation.z = -Math.PI / 3;
  handle.rotation.y = -0.35;
  lensGroup.add(handle);
  group.add(lensGroup);

  // 5. Golden Keyhole Medallion hovering above the pages
  const medallionGroup = new THREE.Group();
  medallionGroup.position.set(-0.35, 1.48, -0.1);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 12, 28), brassMat);
  medallionGroup.add(ring);
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.5,
    })
  );
  medallionGroup.add(core);
  group.add(medallionGroup);

  enableShadows(group, true, true);
  lensGlass.castShadow = false;

  return {
    group,
    theme: 'mystery',
    accentHex: 0xfbbf24,
    rimHex: 0x34d399,
    animate: (elapsed, _dt, reducedMotion) => {
      if (reducedMotion) return;
      lensGroup.position.y = 1.05 + Math.sin(elapsed * 1.4) * 0.09;
      lensGroup.position.x = 0.32 + Math.cos(elapsed * 0.85) * 0.18;
      medallionGroup.rotation.y = elapsed * 0.85;
      medallionGroup.position.y = 1.5 + Math.sin(elapsed * 1.7 + 1) * 0.08;
    },
  };
}

function buildAdventureDiorama(textures: ProceduralTextures): ThemeDiorama {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 2.55);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.88,
    metalness: 0.05,
    bumpMap: textures.stoneBump,
    bumpScale: 0.035,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.24,
    metalness: 0.9,
  });

  // 1. Stepped stone compass altar
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.25, 0.2, 8), stoneMat);
  base1.position.y = 0.1;
  group.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.18, 8), stoneMat);
  base2.position.y = 0.28;
  group.add(base2);

  // 2. Compass gold bezel + cardinal compass needle
  const compassRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.05, 14, 48), goldMat);
  compassRing.rotation.x = Math.PI / 2;
  compassRing.position.y = 0.39;
  group.add(compassRing);

  const needleGroup = new THREE.Group();
  needleGroup.position.y = 0.42;
  const northNeedle = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.72, 4),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 })
  );
  northNeedle.rotation.x = Math.PI / 2;
  northNeedle.position.z = 0.36;
  needleGroup.add(northNeedle);

  const southNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 4), goldMat);
  southNeedle.rotation.x = -Math.PI / 2;
  southNeedle.position.z = -0.36;
  needleGroup.add(southNeedle);
  group.add(needleGroup);

  // 3. Levitating Crystal + Gimbal Rings
  const crystalGroup = new THREE.Group();
  crystalGroup.position.y = 1.65;

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x059669,
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.2,
    flatShading: true,
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), crystalMat);
  crystal.scale.set(0.82, 1.45, 0.82);
  crystalGroup.add(crystal);

  const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.03, 12, 48), goldMat);
  const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 12, 48), goldMat);
  crystalGroup.add(gimbalOuter, gimbalInner);
  group.add(crystalGroup);

  // 4. Four corner crystal monolith shards on stepped altar
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.58 + (i % 2) * 0.2, 5),
      crystalMat
    );
    shard.position.set(Math.cos(angle) * 1.55, 0.48, Math.sin(angle) * 1.55);
    shard.rotation.z = Math.cos(angle) * -0.18;
    shard.rotation.x = Math.sin(angle) * 0.18;
    group.add(shard);
  }

  // 5. Rolled treasure scroll resting on edge
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    map: textures.paperGrain,
    roughness: 0.88,
  });
  const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 16), paperMat);
  scroll.rotation.z = Math.PI / 2;
  scroll.rotation.y = 0.4;
  scroll.position.set(0.55, 0.47, 1.05);
  group.add(scroll);

  enableShadows(group, true, true);

  return {
    group,
    theme: 'adventure',
    accentHex: 0x34d399,
    rimHex: 0xfbbf24,
    animate: (elapsed, _dt, reducedMotion) => {
      if (reducedMotion) return;
      crystalGroup.position.y = 1.65 + Math.sin(elapsed * 1.6) * 0.12;
      crystal.rotation.y = elapsed * 0.7;
      gimbalOuter.rotation.x = elapsed * 0.55;
      gimbalOuter.rotation.y = elapsed * 0.35;
      gimbalInner.rotation.y = -elapsed * 0.75;
      gimbalInner.rotation.z = elapsed * 0.4;
      needleGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.45;
    },
  };
}

function buildCyberDiorama(textures: ProceduralTextures): ThemeDiorama {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 2.55);

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.86,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.2,
    metalness: 0.95,
  });
  const cyanEmitMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const emeraldEmitMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // 1. Octagonal vault base platform
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.22, 0.22, 8), titaniumMat);
  basePlate.position.y = 0.11;
  group.add(basePlate);

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.032, 12, 48), cyanEmitMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.23;
  group.add(glowRing);

  // 2. Three concentric cipher lock rings
  const ring1 = new THREE.Group();
  ring1.position.y = 1.6;
  const torus1 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.07, 16, 48), titaniumMat);
  ring1.add(torus1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), chromeMat);
    lug.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
    lug.rotation.z = a;
    ring1.add(lug);
  }
  group.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.048, 14, 48), chromeMat);
  ring2.position.y = 1.6;
  group.add(ring2);

  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.028, 12, 40), cyanEmitMat);
  ring3.position.y = 1.6;
  group.add(ring3);

  // 3. Central holographic cipher polyhedron core
  const coreGeo = new THREE.IcosahedronGeometry(0.42, 0);
  const coreMesh = new THREE.Mesh(coreGeo, emeraldEmitMat);
  coreMesh.position.y = 1.6;
  group.add(coreMesh);

  const coreCage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.52, 0)),
    new THREE.LineBasicMaterial({ color: 0x7dd3fc })
  );
  coreCage.position.y = 1.6;
  group.add(coreCage);

  // 4. Four security corner pylons
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.72, 6), titaniumMat);
    pylon.position.set(Math.cos(a) * 1.62, 0.54, Math.sin(a) * 1.62);
    group.add(pylon);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), cyanEmitMat);
    cap.position.set(Math.cos(a) * 1.62, 0.94, Math.sin(a) * 1.62);
    group.add(cap);
  }

  enableShadows(group, true, true);

  return {
    group,
    theme: 'cyber',
    accentHex: 0x38bdf8,
    rimHex: 0x10b981,
    animate: (elapsed, _dt, reducedMotion) => {
      if (reducedMotion) return;
      ring1.rotation.y = elapsed * 0.35;
      ring1.rotation.x = Math.sin(elapsed * 0.4) * 0.35;
      ring2.rotation.x = elapsed * 0.65;
      ring2.rotation.z = elapsed * 0.3;
      ring3.rotation.y = -elapsed * 0.9;
      coreMesh.rotation.y = elapsed * 0.8;
      coreMesh.rotation.x = elapsed * 0.45;
      coreMesh.position.y = 1.6 + Math.sin(elapsed * 1.8) * 0.08;
      coreCage.rotation.y = -elapsed * 0.6;
      coreCage.position.y = coreMesh.position.y;
    },
  };
}

export function buildAllDioramas(textures: ProceduralTextures): Record<LessonSoundTheme, ThemeDiorama> {
  return {
    lighthouse: buildLighthouseDiorama(textures),
    mystery: buildMysteryDiorama(textures),
    adventure: buildAdventureDiorama(textures),
    cyber: buildCyberDiorama(textures),
  };
}

export function disposeObjectHierarchy(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}
