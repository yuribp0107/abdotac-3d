import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { isSoftwareWebGLRenderer } from './perf_mode.js';

export const VISUAL_PRESETS = [
  { id: 'clinical', label: 'Estudio Clínico', bg: 0x0b1322, fog: 0x0b1322 },
  { id: 'xray', label: 'Modo Rayos X / Angio', bg: 0x020916, fog: 0x020916 },
  { id: 'dark', label: 'Laboratorio Oscuro', bg: 0x07090f, fog: 0x07090f },
];

const VIEW_MODES = ['front', 'back', 'top', 'bottom'];

// Abdominal organs span ~1.10m height (y >= 0.08, center around y = 0.63)
const VIEW_CONFIGS = {
  front: { target: [0, 0.63, 0], offset: [0.16, 0.14, 1.85] },
  back: { target: [0, 0.63, 0], offset: [-0.16, 0.14, -1.85] },
  top: { target: [0, 0.63, 0], offset: [0.0, 1.85, 0.28] },
  bottom: { target: [0, 0.63, 0], offset: [0.0, -1.85, 0.28] },
};

const MIN_CAMERA_Y = -2.4;
const MIN_ORBIT_DIST = 0.4;
const MAX_ORBIT_DIST = 4.6;

const PRESET_THEMES = {
  clinical: {
    exposure: 1.08,
    fogNear: 4.5,
    fogFar: 13.5,
    hemiSky: 0xdceaff,
    hemiGround: 0x1e2c48,
    hemiIntensity: 0.92,
    keyColor: 0xfff6eb,
    keyIntensity: 2.15,
    fillColor: 0x8ec2ff,
    fillIntensity: 1.05,
    rimColor: 0xbde4ff,
    rimIntensity: 1.3,
    rearFillColor: 0xdbeafe,
    rearFillIntensity: 0.95,
    spotColor: 0xffffff,
    spotIntensity: 1.9,
    spotAngle: 0.58,
    spotPenumbra: 0.72,
    spotCastShadow: false,
    plinthColor: 0x152036,
    plinthBaseColor: 0x0e1628,
    plinthRoughness: 0.5,
    plinthMetalness: 0.35,
    ringColor: 0x38bdf8,
    ringEmissive: 0x1d7fb8,
    ringOpacity: 0.78,
    scaleRingColor: 0x7dd3fc,
    scaleRingOpacity: 0.2,
    floorColor: 0x0a1120,
    gridMainColor: 0x243a5e,
    gridSubColor: 0x15233c,
    particleColor: 0xcbe7ff,
    particleSize: 0.024,
    particleOpacity: 0.42,
    gridParticleColor: 0x38bdf8,
    gridParticleOpacity: 0.22,
  },
  xray: {
    exposure: 1.12,
    fogNear: 4.2,
    fogFar: 12.8,
    hemiSky: 0x7ae7ff,
    hemiGround: 0x031124,
    hemiIntensity: 0.74,
    keyColor: 0xa6f0ff,
    keyIntensity: 1.65,
    fillColor: 0x1d82e0,
    fillIntensity: 1.15,
    rimColor: 0x00e5ff,
    rimIntensity: 2.1,
    rearFillColor: 0x38bdf8,
    rearFillIntensity: 0.55,
    spotColor: 0x38bdf8,
    spotIntensity: 1.5,
    spotAngle: 0.62,
    spotPenumbra: 0.8,
    spotCastShadow: false,
    plinthColor: 0x07172b,
    plinthBaseColor: 0x040d1b,
    plinthRoughness: 0.38,
    plinthMetalness: 0.55,
    ringColor: 0x00f0ff,
    ringEmissive: 0x00b8d4,
    ringOpacity: 0.95,
    scaleRingColor: 0x22d3ee,
    scaleRingOpacity: 0.34,
    floorColor: 0x020814,
    gridMainColor: 0x0e4d78,
    gridSubColor: 0x082a47,
    particleColor: 0x5eeeff,
    particleSize: 0.028,
    particleOpacity: 0.58,
    gridParticleColor: 0x00e5ff,
    gridParticleOpacity: 0.48,
  },
  dark: {
    exposure: 1.05,
    fogNear: 4.0,
    fogFar: 12.2,
    hemiSky: 0xe2e8f0,
    hemiGround: 0x111827,
    hemiIntensity: 0.64,
    keyColor: 0xfff1dc,
    keyIntensity: 2.25,
    fillColor: 0x64748b,
    fillIntensity: 0.72,
    rimColor: 0x93c5fd,
    rimIntensity: 1.45,
    rearFillColor: 0xcbd5e1,
    rearFillIntensity: 0.75,
    spotColor: 0xf8fafc,
    spotIntensity: 3.4,
    spotAngle: 0.48,
    spotPenumbra: 0.68,
    spotCastShadow: true,
    plinthColor: 0x111520,
    plinthBaseColor: 0x090c14,
    plinthRoughness: 0.45,
    plinthMetalness: 0.42,
    ringColor: 0x818cf8,
    ringEmissive: 0x4f46e5,
    ringOpacity: 0.82,
    scaleRingColor: 0xa5b4fc,
    scaleRingOpacity: 0.22,
    floorColor: 0x06080d,
    gridMainColor: 0x273047,
    gridSubColor: 0x161b29,
    particleColor: 0xdbeafe,
    particleSize: 0.022,
    particleOpacity: 0.38,
    gridParticleColor: 0x818cf8,
    gridParticleOpacity: 0.18,
  },
};

function createSoftParticleTexture() {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.2)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function getContainerSize(container) {
  const width = Math.max(
    container?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280,
    1
  );
  const height = Math.max(
    container?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720,
    1
  );
  return { width, height };
}

function isKeyPressed(source, names) {
  if (!source) return false;
  if (source instanceof Set) {
    for (const name of names) {
      if (source.has(name)) return true;
    }
    return false;
  }
  if (typeof source === 'object') {
    for (const name of names) {
      if (source[name]) return true;
    }
  }
  return false;
}

function parseMovementInput(inputState) {
  if (!inputState) {
    return { forward: 0, right: 0, up: 0 };
  }
  const keySource = inputState.keys ?? inputState;

  const forward =
    (inputState.forward ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyW', 'w', 'W', 'ArrowUp']) ? 1 : 0);
  const backward =
    (inputState.backward ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyS', 's', 'S', 'ArrowDown']) ? 1 : 0);
  const right =
    (inputState.right ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyD', 'd', 'D', 'ArrowRight']) ? 1 : 0);
  const left =
    (inputState.left ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyA', 'a', 'A', 'ArrowLeft']) ? 1 : 0);
  const up =
    (inputState.up ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyE', 'e', 'E']) ? 1 : 0);
  const down =
    (inputState.down ? 1 : 0) ||
    (isKeyPressed(keySource, ['KeyQ', 'q', 'Q']) ? 1 : 0);

  return {
    forward: forward - backward,
    right: right - left,
    up: up - down,
  };
}

export function createStudio(container, options = {}) {
  const { width: initW, height: initH } = getContainerSize(container);
  let liteMode = Boolean(options.liteMode);
  let dirty = true;

  const getTargetPixelRatio = () => {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return liteMode ? Math.min(dpr, 0.85) : Math.min(dpr, 2);
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.04, 50);

  const renderer = new THREE.WebGLRenderer({
    antialias: !liteMode,
    powerPreference: liteMode ? 'low-power' : 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(getTargetPixelRatio());
  renderer.setSize(initW, initH, false);
  renderer.shadowMap.enabled = !liteMode;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  if (container && typeof container.appendChild === 'function') {
    container.appendChild(renderer.domElement);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !liteMode;
  controls.dampingFactor = 0.075;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minDistance = MIN_ORBIT_DIST;
  controls.maxDistance = MAX_ORBIT_DIST;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI - 0.05;

  // Studio lights (tuned for organic abdominal viscera & thin vessels)
  const hemiLight = new THREE.HemisphereLight(0xdceaff, 0x1e2c48, 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6eb, 2.15);
  keyLight.position.set(2.4, 3.6, 2.8);
  keyLight.castShadow = !liteMode;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.4;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -1.3;
  keyLight.shadow.camera.right = 1.3;
  keyLight.shadow.camera.top = 1.6;
  keyLight.shadow.camera.bottom = -0.5;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.radius = 2.2;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x8ec2ff, 1.05);
  fillLight.position.set(-2.8, 1.8, 1.6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xbde4ff, 1.3);
  rimLight.position.set(-1.0, 2.4, -2.9);
  scene.add(rimLight);

  const rearFillLight = new THREE.DirectionalLight(0xdbeafe, 0.95);
  rearFillLight.position.set(1.6, 1.7, -2.7);
  scene.add(rearFillLight);

  const underFillLight = new THREE.DirectionalLight(0xbcd8ff, 0.72);
  underFillLight.position.set(0.4, -2.6, 0.8);
  scene.add(underFillLight);

  const spotLight = new THREE.SpotLight(0xffffff, 1.9, 10, 0.58, 0.72, 1.4);
  spotLight.position.set(0.3, 3.8, 1.0);
  spotLight.target.position.set(0, 0.62, 0);
  spotLight.castShadow = false;
  spotLight.shadow.mapSize.set(2048, 2048);
  spotLight.shadow.camera.near = 0.4;
  spotLight.shadow.camera.far = 10;
  spotLight.shadow.bias = -0.0003;
  spotLight.shadow.normalBias = 0.015;
  spotLight.shadow.radius = 2.2;
  scene.add(spotLight);
  scene.add(spotLight.target);

  // Studio environment group (pedestal, gantry rings, floor, particles)
  const studioGroup = new THREE.Group();
  studioGroup.name = 'CTStudioEnvironment';
  scene.add(studioGroup);

  const floorGroup = new THREE.Group();
  floorGroup.name = 'CTStudioFloor';
  studioGroup.add(floorGroup);

  const trackedDisposables = [];
  const track = (item) => {
    trackedDisposables.push(item);
    return item;
  };

  // Pedestal top surface at y = 0 (organs start at y >= 0.08)
  const topPlinthMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x152036,
      roughness: 0.5,
      metalness: 0.35,
    })
  );
  const topPlinthGeo = track(new THREE.CylinderGeometry(0.56, 0.62, 0.05, 64));
  const topPlinth = new THREE.Mesh(topPlinthGeo, topPlinthMat);
  topPlinth.position.y = -0.025;
  topPlinth.receiveShadow = true;
  floorGroup.add(topPlinth);

  const basePlinthMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e1628,
      roughness: 0.65,
      metalness: 0.25,
    })
  );
  const basePlinthGeo = track(new THREE.CylinderGeometry(0.7, 0.78, 0.07, 64));
  const basePlinth = new THREE.Mesh(basePlinthGeo, basePlinthMat);
  basePlinth.position.y = -0.085;
  basePlinth.receiveShadow = true;
  floorGroup.add(basePlinth);

  const rimRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x1d7fb8,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.6,
      transparent: true,
      opacity: 0.8,
    })
  );
  const rimRingGeo = track(new THREE.TorusGeometry(0.575, 0.005, 12, 96));
  const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = -0.003;
  floorGroup.add(rimRing);

  const outerRimGeo = track(new THREE.TorusGeometry(0.715, 0.004, 10, 96));
  const outerRim = new THREE.Mesh(outerRimGeo, rimRingMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = -0.052;
  floorGroup.add(outerRim);

  // Floor & radial polar grid
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0a1120,
      roughness: 0.92,
      metalness: 0.08,
    })
  );
  const floorGeo = track(new THREE.CircleGeometry(9, 64));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.12;
  floorMesh.receiveShadow = true;
  floorGroup.add(floorMesh);

  let polarGrid = new THREE.PolarGridHelper(4.2, 12, 8, 96, 0x243a5e, 0x15233c);
  polarGrid.position.y = -0.117;
  floorGroup.add(polarGrid);

  const scaleRingMat = track(
    new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.2,
    })
  );
  const floorRingMat = track(
    new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.24,
    })
  );

  const buildCircleLoop = (radius, segments, y, mat, arcStart = 0, arcSpan = Math.PI * 2) => {
    const pts = [];
    const closed = Math.abs(arcSpan - Math.PI * 2) < 1e-4;
    for (let i = 0; i < (closed ? segments : segments + 1); i++) {
      const t = i / segments;
      const a = arcStart + t * arcSpan;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
    }
    const geo = track(new THREE.BufferGeometry().setFromPoints(pts));
    return closed ? new THREE.LineLoop(geo, mat) : new THREE.Line(geo, mat);
  };

  for (const r of [0.86, 1.25, 1.75]) {
    floorGroup.add(buildCircleLoop(r, 96, -0.114, floorRingMat));
  }

  // Subtle rear calibration arcs at abdominal elevations up to ~1.22m
  const heightMarks = [0.32, 0.63, 0.94, 1.22];
  for (let i = 0; i < heightMarks.length; i++) {
    const y = heightMarks[i];
    const radius = i === 3 ? 0.62 : 0.68;
    studioGroup.add(
      buildCircleLoop(radius, 56, y, scaleRingMat, Math.PI * 1.12, Math.PI * 0.76)
    );
  }
  for (const angle of [Math.PI * 1.12, Math.PI * 1.88]) {
    const x = Math.cos(angle) * 0.68;
    const z = Math.sin(angle) * 0.68;
    const postGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, -0.114, z),
        new THREE.Vector3(x, 1.22, z),
      ])
    );
    studioGroup.add(new THREE.Line(postGeo, scaleRingMat));
  }

  // Ambient floating dust & subtle grid particles
  const particleTexture = createSoftParticleTexture();
  if (particleTexture) {
    track(particleTexture);
  }

  const dustCount = 180;
  const dustBase = new Float32Array(dustCount * 3);
  const dustPositions = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const angle = (i * 2.399963) % (Math.PI * 2);
    const radius = 0.75 + ((i * 17) % 100) * 0.026;
    const y = 0.08 + ((i * 29) % 100) * 0.018;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = z;
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
    dustPhases[i] = (i * 0.618033) % (Math.PI * 2);
  }

  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = track(
    new THREE.PointsMaterial({
      color: 0xcbe7ff,
      size: 0.024,
      map: particleTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  studioGroup.add(dustPoints);

  const gridPointsList = [];
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const dist = Math.hypot(gx, gz);
      if (dist >= 1.1 && dist <= 3.6) {
        gridPointsList.push(gx * 0.65, -0.108, gz * 0.65);
      }
    }
  }
  const gridParticleGeo = track(new THREE.BufferGeometry());
  gridParticleGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(gridPointsList, 3)
  );
  const gridParticleMat = track(
    new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.032,
      map: particleTexture,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const gridPoints = new THREE.Points(gridParticleGeo, gridParticleMat);
  floorGroup.add(gridPoints);

  let currentPresetIndex = 0;
  let currentViewMode = 'front';

  const flight = {
    active: false,
    goalPos: new THREE.Vector3(),
    goalTarget: new THREE.Vector3(),
  };

  const cancelFlight = () => {
    flight.active = false;
  };
  const onControlsChange = () => {
    dirty = true;
  };
  controls.addEventListener('start', cancelFlight);
  controls.addEventListener('change', onControlsChange);

  const tmpOffset = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpMove = new THREE.Vector3();
  const prevCamPos = new THREE.Vector3();
  const prevTarget = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  function enforceCameraBounds() {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -2.0, 2.0);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.05, 1.8);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -2.0, 2.0);

    tmpOffset.copy(camera.position).sub(controls.target);
    let dist = tmpOffset.length();
    if (dist < 1e-5) {
      tmpOffset.set(0, 0.2, 1.2);
      dist = tmpOffset.length();
    }
    const clampedDist = THREE.MathUtils.clamp(dist, MIN_ORBIT_DIST, MAX_ORBIT_DIST);
    if (Math.abs(clampedDist - dist) > 1e-6) {
      tmpOffset.multiplyScalar(clampedDist / dist);
      camera.position.copy(controls.target).add(tmpOffset);
    }

    if (camera.position.y < MIN_CAMERA_Y) {
      camera.position.y = MIN_CAMERA_Y;
      tmpOffset.copy(camera.position).sub(controls.target);
      const postDist = tmpOffset.length();
      if (postDist < MIN_ORBIT_DIST) {
        const horizLen = Math.hypot(tmpOffset.x, tmpOffset.z);
        const neededHoriz = Math.sqrt(
          Math.max(0, MIN_ORBIT_DIST * MIN_ORBIT_DIST - tmpOffset.y * tmpOffset.y)
        );
        if (horizLen > 1e-5) {
          tmpOffset.x *= neededHoriz / horizLen;
          tmpOffset.z *= neededHoriz / horizLen;
        } else {
          tmpOffset.z = neededHoriz || MIN_ORBIT_DIST;
        }
        camera.position.copy(controls.target).add(tmpOffset);
        camera.position.y = Math.max(MIN_CAMERA_Y, camera.position.y);
      } else if (postDist > MAX_ORBIT_DIST) {
        tmpOffset.multiplyScalar(MAX_ORBIT_DIST / postDist);
        camera.position.copy(controls.target).add(tmpOffset);
        camera.position.y = Math.max(MIN_CAMERA_Y, camera.position.y);
      }
    }
  }

  function applyPreset(index) {
    const count = VISUAL_PRESETS.length;
    currentPresetIndex = ((index % count) + count) % count;
    const preset = VISUAL_PRESETS[currentPresetIndex];
    const theme = PRESET_THEMES[preset.id] || PRESET_THEMES.clinical;

    scene.background = new THREE.Color(preset.bg);
    scene.fog = new THREE.Fog(preset.fog, theme.fogNear, theme.fogFar);
    renderer.toneMappingExposure = theme.exposure;

    hemiLight.color.setHex(theme.hemiSky);
    hemiLight.groundColor.setHex(theme.hemiGround);
    hemiLight.intensity = theme.hemiIntensity * (liteMode ? 1.2 : 1.0);

    keyLight.color.setHex(theme.keyColor);
    keyLight.intensity = theme.keyIntensity * (liteMode ? 1.15 : 1.0);
    keyLight.castShadow = !liteMode;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.015;

    fillLight.color.setHex(theme.fillColor);
    fillLight.intensity = theme.fillIntensity * (liteMode ? 1.15 : 1.0);

    rimLight.color.setHex(theme.rimColor);
    rimLight.intensity = theme.rimIntensity;

    rearFillLight.color.setHex(theme.rearFillColor);
    rearFillLight.intensity = theme.rearFillIntensity;
    rearFillLight.visible = !liteMode;

    spotLight.color.setHex(theme.spotColor);
    spotLight.intensity = theme.spotIntensity;
    spotLight.angle = theme.spotAngle;
    spotLight.penumbra = theme.spotPenumbra;
    spotLight.visible = !liteMode;
    spotLight.castShadow = !liteMode && Boolean(theme.spotCastShadow);
    spotLight.shadow.mapSize.set(2048, 2048);
    spotLight.shadow.bias = -0.0003;
    spotLight.shadow.normalBias = 0.015;

    topPlinthMat.color.setHex(theme.plinthColor);
    topPlinthMat.roughness = theme.plinthRoughness;
    topPlinthMat.metalness = theme.plinthMetalness;
    basePlinthMat.color.setHex(theme.plinthBaseColor);

    rimRingMat.color.setHex(theme.ringColor);
    rimRingMat.emissive.setHex(theme.ringEmissive);
    rimRingMat.opacity = theme.ringOpacity;

    scaleRingMat.color.setHex(theme.scaleRingColor);
    scaleRingMat.opacity = theme.scaleRingOpacity;
    floorRingMat.color.setHex(theme.scaleRingColor);
    floorRingMat.opacity = theme.scaleRingOpacity * 1.15;

    floorMat.color.setHex(theme.floorColor);

    floorGroup.remove(polarGrid);
    polarGrid.geometry.dispose();
    polarGrid.material.dispose();
    polarGrid = new THREE.PolarGridHelper(
      4.2,
      12,
      8,
      96,
      theme.gridMainColor,
      theme.gridSubColor
    );
    polarGrid.position.y = -0.117;
    floorGroup.add(polarGrid);

    dustMat.color.setHex(theme.particleColor);
    dustMat.size = theme.particleSize;
    dustMat.opacity = theme.particleOpacity;
    dustPoints.visible = !liteMode;

    gridParticleMat.color.setHex(theme.gridParticleColor);
    gridParticleMat.opacity = theme.gridParticleOpacity;
    gridPoints.visible = !liteMode;

    dirty = true;
    return { ...preset };
  }

  function getPreset() {
    return { ...VISUAL_PRESETS[currentPresetIndex] };
  }

  function setPreset(idOrIdx) {
    if (typeof idOrIdx === 'number' && Number.isFinite(idOrIdx)) {
      return applyPreset(Math.trunc(idOrIdx));
    }
    if (typeof idOrIdx === 'string') {
      const idx = VISUAL_PRESETS.findIndex((p) => p.id === idOrIdx);
      if (idx !== -1) {
        return applyPreset(idx);
      }
    }
    return getPreset();
  }

  function cyclePreset() {
    return applyPreset(currentPresetIndex + 1);
  }

  function requestRender() {
    dirty = true;
  }

  function isLiteMode() {
    return liteMode;
  }

  function isSoftwareRenderer() {
    try {
      const gl = renderer.getContext();
      if (!gl) return false;
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = debugInfo
        ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
        : null;
      const rendererStr = unmasked || gl.getParameter(gl.RENDERER);
      return isSoftwareWebGLRenderer(rendererStr);
    } catch {
      return false;
    }
  }

  function setLiteMode(enabled) {
    liteMode = Boolean(enabled);
    const prevShadow = renderer.shadowMap.enabled;
    renderer.setPixelRatio(getTargetPixelRatio());
    renderer.shadowMap.enabled = !liteMode;
    controls.enableDamping = !liteMode;

    applyPreset(currentPresetIndex);

    if (prevShadow !== renderer.shadowMap.enabled) {
      scene.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          if (Array.isArray(obj.material)) {
            for (const mat of obj.material) {
              if (mat) mat.needsUpdate = true;
            }
          } else {
            obj.material.needsUpdate = true;
          }
        }
      });
      renderer.shadowMap.needsUpdate = true;
    }

    resize();
    return liteMode;
  }

  function focusOn(targetArr, offsetArr) {
    const tx = Array.isArray(targetArr) && Number.isFinite(targetArr[0]) ? targetArr[0] : 0;
    const ty = Array.isArray(targetArr) && Number.isFinite(targetArr[1]) ? targetArr[1] : 0.63;
    const tz = Array.isArray(targetArr) && Number.isFinite(targetArr[2]) ? targetArr[2] : 0;

    const ox = Array.isArray(offsetArr) && Number.isFinite(offsetArr[0]) ? offsetArr[0] : 0.12;
    const oy = Array.isArray(offsetArr) && Number.isFinite(offsetArr[1]) ? offsetArr[1] : 0.1;
    const oz = Array.isArray(offsetArr) && Number.isFinite(offsetArr[2]) ? offsetArr[2] : 0.95;

    flight.goalTarget.set(tx, ty, tz);
    flight.goalPos.set(tx + ox, ty + oy, tz + oz);

    tmpOffset.copy(flight.goalPos).sub(flight.goalTarget);
    const len = tmpOffset.length() || 1;
    const clampedLen = THREE.MathUtils.clamp(len, MIN_ORBIT_DIST, MAX_ORBIT_DIST);
    tmpOffset.multiplyScalar(clampedLen / len);
    flight.goalPos.copy(flight.goalTarget).add(tmpOffset);
    flight.goalPos.y = Math.max(MIN_CAMERA_Y, flight.goalPos.y);

    flight.active = true;
    dirty = true;
  }

  function resetView(viewMode = 'front') {
    const mode = VIEW_MODES.includes(viewMode) ? viewMode : 'front';
    currentViewMode = mode;
    const cfg = VIEW_CONFIGS[mode];
    focusOn(cfg.target, cfg.offset);
    dirty = true;
    return mode;
  }

  function cycleView() {
    const nextIdx = (VIEW_MODES.indexOf(currentViewMode) + 1) % VIEW_MODES.length;
    const nextMode = VIEW_MODES[nextIdx];
    resetView(nextMode);
    return nextMode;
  }

  function update(dt = 0.016, elapsed = 0, inputState = null, { forceRender = false } = {}) {
    const safeDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0.016, 0), 0.1);
    const safeElapsed = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);

    const wasFlightActive = flight.active;
    prevCamPos.copy(camera.position);
    prevTarget.copy(controls.target);

    const move = parseMovementInput(inputState);
    if (move.forward !== 0 || move.right !== 0 || move.up !== 0) {
      cancelFlight();
      const moveSpeed = 1.9;

      tmpForward.copy(controls.target).sub(camera.position);
      tmpForward.y = 0;
      if (tmpForward.lengthSq() < 1e-6) {
        tmpForward.set(0, 0, -1);
      } else {
        tmpForward.normalize();
      }
      tmpRight.crossVectors(tmpForward, worldUp).normalize();

      tmpMove.set(0, 0, 0);
      tmpMove.addScaledVector(tmpForward, move.forward);
      tmpMove.addScaledVector(tmpRight, move.right);
      tmpMove.y += move.up;

      if (tmpMove.lengthSq() > 1e-6) {
        tmpMove.normalize().multiplyScalar(moveSpeed * safeDt);
        camera.position.add(tmpMove);
        controls.target.add(tmpMove);
      }
    }

    if (flight.active) {
      const alpha = 1 - Math.exp(-7.5 * safeDt);
      camera.position.lerp(flight.goalPos, alpha);
      controls.target.lerp(flight.goalTarget, alpha);

      if (
        camera.position.distanceToSquared(flight.goalPos) < 1e-5 &&
        controls.target.distanceToSquared(flight.goalTarget) < 1e-5
      ) {
        camera.position.copy(flight.goalPos);
        controls.target.copy(flight.goalTarget);
        flight.active = false;
      }
    }

    enforceCameraBounds();
    controls.update();
    enforceCameraBounds();

    const shouldShowFloor = camera.position.y > 0.08;
    if (floorGroup.visible !== shouldShowFloor) {
      floorGroup.visible = shouldShowFloor;
      dirty = true;
    }

    const moved =
      camera.position.distanceToSquared(prevCamPos) > 1e-12 ||
      controls.target.distanceToSquared(prevTarget) > 1e-12;

    if (!liteMode) {
      const posAttr = dustGeo.getAttribute('position');
      const arr = posAttr.array;
      for (let i = 0; i < dustCount; i++) {
        const idx = i * 3;
        const phase = dustPhases[i];
        arr[idx] = dustBase[idx] + Math.sin(safeElapsed * 0.35 + phase) * 0.05;
        arr[idx + 1] =
          0.08 + ((dustBase[idx + 1] + safeElapsed * 0.035 + phase * 0.12) % 1.9);
        arr[idx + 2] = dustBase[idx + 2] + Math.cos(safeElapsed * 0.3 + phase) * 0.05;
      }
      posAttr.needsUpdate = true;
      dustPoints.rotation.y = safeElapsed * 0.025;

      const activePreset = VISUAL_PRESETS[currentPresetIndex].id;
      if (activePreset === 'xray') {
        rimRingMat.emissiveIntensity = 0.75 + Math.sin(safeElapsed * 2.2) * 0.25;
        gridPoints.rotation.y = -safeElapsed * 0.018;
      } else {
        rimRingMat.emissiveIntensity = 0.8;
        gridPoints.rotation.y = 0;
      }

      renderer.render(scene, camera);
      dirty = false;
      return true;
    }

    if (!dirty && !forceRender && !moved && !wasFlightActive && !flight.active) {
      return false;
    }

    renderer.render(scene, camera);
    dirty = false;
    return true;
  }

  function getCameraState() {
    return {
      position: [
        Number(camera.position.x.toFixed(4)),
        Number(camera.position.y.toFixed(4)),
        Number(camera.position.z.toFixed(4)),
      ],
      target: [
        Number(controls.target.x.toFixed(4)),
        Number(controls.target.y.toFixed(4)),
        Number(controls.target.z.toFixed(4)),
      ],
      viewMode: currentViewMode,
      presetId: VISUAL_PRESETS[currentPresetIndex].id,
    };
  }

  function resize() {
    const { width, height } = getContainerSize(container);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  }

  let resizeObserver = null;
  if (
    typeof ResizeObserver !== 'undefined' &&
    typeof Element !== 'undefined' &&
    container instanceof Element
  ) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);
  }
  const onWindowResize = () => resize();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onWindowResize);
  }

  function dispose() {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', onWindowResize);
    }
    controls.removeEventListener('start', cancelFlight);
    controls.removeEventListener('change', onControlsChange);
    controls.dispose();

    polarGrid.geometry.dispose();
    polarGrid.material.dispose();

    for (const item of trackedDisposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    renderer.dispose();
    if (renderer.domElement && renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  }

  applyPreset(0);
  const initCfg = VIEW_CONFIGS.front;
  controls.target.set(...initCfg.target);
  camera.position.set(
    initCfg.target[0] + initCfg.offset[0],
    initCfg.target[1] + initCfg.offset[1],
    initCfg.target[2] + initCfg.offset[2]
  );
  enforceCameraBounds();
  floorGroup.visible = camera.position.y > 0.08;
  controls.update();

  return {
    scene,
    camera,
    renderer,
    controls,
    getPreset,
    setPreset,
    cyclePreset,
    isLiteMode,
    setLiteMode,
    requestRender,
    isSoftwareRenderer,
    focusOn,
    resetView,
    cycleView,
    update,
    getCameraState,
    resize,
    dispose,
  };
}
