import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COMPARTMENTS, ORGANS } from './abdomen_data.js';

const PRESET_CONFIG = {
  clinical: {
    opacity: 1.0,
    roughness: 0.42,
    metalness: 0.05,
    emissiveScale: 0.08,
    xray: false,
    skeletonColor: 0xe8dec8,
    skeletonOpacity: 0.22,
  },
  xray: {
    opacity: 0.34,
    vesselOpacity: 0.65,
    roughness: 0.24,
    metalness: 0.08,
    emissiveScale: 0.48,
    xray: true,
    skeletonColor: 0x7dd3fc,
    skeletonOpacity: 0.26,
  },
  dark: {
    opacity: 1.0,
    roughness: 0.36,
    metalness: 0.08,
    emissiveScale: 0.16,
    xray: false,
    skeletonColor: 0xd4c9b2,
    skeletonOpacity: 0.18,
  },
};

const DEFAULT_WORLD_BOUNDS = {
  min: [-0.28, 0.08, -0.20],
  max: [0.28, 1.18, 0.20],
};

function createSlicePlaneRig(meta) {
  const bounds = meta?.worldBounds || DEFAULT_WORLD_BOUNDS;
  const min = bounds.min || DEFAULT_WORLD_BOUNDS.min;
  const max = bounds.max || DEFAULT_WORLD_BOUNDS.max;

  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'CTSlicePlaneRig';
  sliceGroup.visible = false;

  const sliceMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const planeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sliceMat);
  planeMesh.name = 'CTSliceQuad';
  planeMesh.renderOrder = 2;
  sliceGroup.add(planeMesh);

  const frameGeom = new THREE.BufferGeometry();
  frameGeom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -0.5, -0.5, 0.001,
        0.5, -0.5, 0.001,
        0.5, 0.5, 0.001,
        -0.5, 0.5, 0.001,
      ],
      3
    )
  );
  const frameMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const frameLoop = new THREE.LineLoop(frameGeom, frameMat);
  frameLoop.renderOrder = 3;
  sliceGroup.add(frameLoop);

  let sliceTexture = null;
  let lastCanvas = null;

  function update({
    plane = 'axial',
    normalizedPos = 0.5,
    visible = true,
    canvas = null,
    viewerMode = 'slice',
    xrayAngleDeg = 0,
    xrayTiltDeg = 0,
  } = {}) {
    sliceGroup.visible = Boolean(visible);
    if (canvas) {
      if (!sliceTexture || lastCanvas !== canvas) {
        if (sliceTexture) sliceTexture.dispose();
        sliceTexture = new THREE.CanvasTexture(canvas);
        sliceTexture.colorSpace = THREE.SRGBColorSpace;
        sliceTexture.minFilter = THREE.LinearFilter;
        sliceTexture.magFilter = THREE.LinearFilter;
        sliceMat.map = sliceTexture;
        sliceMat.needsUpdate = true;
        lastCanvas = canvas;
      } else {
        sliceTexture.needsUpdate = true;
      }
    }

    const widthX = Math.max(0.05, max[0] - min[0]);
    const heightY = Math.max(0.05, max[1] - min[1]);
    const depthZ = Math.max(0.05, max[2] - min[2]);
    const cx = (min[0] + max[0]) * 0.5;
    const cy = (min[1] + max[1]) * 0.5;
    const cz = (min[2] + max[2]) * 0.5;

    if (viewerMode === 'xray') {
      const radA = ((Number(xrayAngleDeg) || 0) * Math.PI) / 180;
      const radT = ((Number(xrayTiltDeg) || 0) * Math.PI) / 180;
      const sinA = Math.sin(radA);
      const cosA = Math.cos(radA);
      const sinT = Math.sin(radT);
      const cosT = Math.cos(radT);
      const plateW = widthX * Math.abs(cosA) + depthZ * Math.abs(sinA);
      const plateH =
        (widthX * Math.abs(sinA) + depthZ * Math.abs(cosA)) * Math.abs(sinT) +
        heightY * Math.abs(cosT);
      const nWx = -sinA * cosT;
      const nWy = -sinT;
      const nWz = -cosA * cosT;
      const backDist =
        0.5 * (widthX * Math.abs(nWx) + heightY * Math.abs(nWy) + depthZ * Math.abs(nWz)) + 0.04;
      sliceGroup.position.set(cx + nWx * backDist, cy + nWy * backDist, cz + nWz * backDist);
      sliceGroup.rotation.order = 'YXZ';
      sliceGroup.rotation.set(-radT, radA, 0);
      sliceGroup.scale.set(plateW, plateH, 1);
      frameMat.color.setHex(0xfbbf24);
      sliceMat.opacity = 0.9;
      return;
    }

    sliceGroup.rotation.order = 'XYZ';
    frameMat.color.setHex(0x38bdf8);
    sliceMat.opacity = 0.85;
    const t = Math.min(1, Math.max(0, Number(normalizedPos) || 0));

    if (plane === 'coronal') {
      const wz = max[2] - t * depthZ;
      sliceGroup.position.set(cx, cy, wz);
      sliceGroup.rotation.set(0, 0, 0);
      sliceGroup.scale.set(widthX, heightY, 1);
    } else if (plane === 'sagittal') {
      const wx = min[0] + t * widthX;
      sliceGroup.position.set(wx, cy, cz);
      sliceGroup.rotation.set(0, Math.PI / 2, 0);
      sliceGroup.scale.set(depthZ, heightY, 1);
    } else {
      // axial (Y = altura superior-inferior)
      const wy = min[1] + t * heightY;
      sliceGroup.position.set(cx, wy, cz);
      sliceGroup.rotation.set(Math.PI / 2, 0, 0);
      sliceGroup.scale.set(widthX, depthZ, 1);
    }
  }

  function dispose() {
    if (sliceTexture) {
      sliceTexture.dispose();
      sliceTexture = null;
    }
    lastCanvas = null;
    planeMesh.geometry.dispose();
    sliceMat.dispose();
    frameGeom.dispose();
    frameMat.dispose();
  }

  return { sliceGroup, update, dispose };
}

function createOrganController({
  group,
  organMap,
  organGroups,
  hitMeshes,
  organStateMap,
  skeletonRefState,
  meta,
  modelType,
  compartments = COMPARTMENTS,
}) {
  let currentPreset = 'clinical';
  let currentCompartmentFilter = 'all';
  let currentExplodeTarget = 0;
  let currentExplodeValue = 0;
  let skeletonRefVisible = true;
  let liteMode = false;

  let highlightState = {
    hoveredId: null,
    selectedId: null,
    correctIds: new Set(),
    wrongId: null,
    hintId: null,
  };

  const sliceRig = createSlicePlaneRig(meta);
  group.add(sliceRig.sliceGroup);

  const tmpColor = new THREE.Color();

  function applySkeletonRefAppearance() {
    const cfg = PRESET_CONFIG[currentPreset] || PRESET_CONFIG.clinical;
    if (!skeletonRefState.group) return;
    skeletonRefState.group.visible = skeletonRefVisible;
    for (const mat of skeletonRefState.materials) {
      mat.color.setHex(cfg.skeletonColor);
      mat.emissive.setHex(cfg.xray ? 0x0369a1 : 0x000000);
      mat.emissiveIntensity = cfg.xray ? 0.25 : 0.0;
      mat.opacity = cfg.skeletonOpacity;
      if (!mat.transparent) {
        mat.transparent = true;
        mat.needsUpdate = true;
      }
      mat.depthWrite = false;
    }
    skeletonRefState.group.traverse((obj) => {
      if (obj.isMesh) {
        obj.visible = skeletonRefVisible;
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  }

  function applyOrganAppearance(organId, elapsed = 0) {
    const entry = organStateMap.get(organId);
    if (!entry) return;

    const cfg = PRESET_CONFIG[currentPreset] || PRESET_CONFIG.clinical;
    const compActive = currentCompartmentFilter === 'all' || entry.organ.compartment === currentCompartmentFilter;
    const isHidden = entry.visibility === 'hidden';
    const isGhost = entry.visibility === 'ghost';

    const isWrong = highlightState.wrongId === organId;
    const isSelected = highlightState.selectedId === organId;
    const isHint = highlightState.hintId === organId;
    const isCorrect = highlightState.correctIds.has(organId);
    const isHovered = highlightState.hoveredId === organId;
    const isHighlighted = isWrong || isSelected || isHint || isCorrect || isHovered;

    const isProminentInXray =
      entry.organ.compartment === 'vascular' ||
      entry.organ.compartment === 'vascular_toracico' ||
      entry.organ.compartment === 'cardiaco' ||
      entry.organ.compartment === 'sistema_ventricular' ||
      entry.organ.compartment === 'nucleos_profundos' ||
      entry.organ.compartment === 'cintura_escapular_torax' ||
      entry.organ.compartment === 'columna_vertebral' ||
      entry.organ.compartment === 'pelvis_cadera' ||
      entry.organ.compartment === 'base_craneo' ||
      entry.organ.compartment === 'columna_cervical' ||
      entry.organ.compartment === 'cintura_brazo' ||
      entry.organ.compartment === 'carpo' ||
      entry.organ.compartment === 'cadera_muslo' ||
      entry.organ.compartment === 'tarso' ||
      entry.organ.compartment === 'discos_intervertebrales' ||
      entry.organ.compartment === 'canal_espinal' ||
      entry.organ.compartment === 'cartilago_articular' ||
      entry.organ.compartment === 'meniscos' ||
      entry.organ.compartment === 'ligamentos_tendones' ||
      entry.organ.compartment === 'oseo_hombro' ||
      entry.organ.compartment === 'manguito_rotador';

    let opacity =
      cfg.xray && isProminentInXray && cfg.vesselOpacity
        ? cfg.vesselOpacity
        : cfg.opacity;

    if (!cfg.xray && Number.isFinite(entry.organ.defaultOpacity) && entry.organ.defaultOpacity < 1) {
      opacity = isHighlighted
        ? Math.max(entry.organ.defaultOpacity, 0.82)
        : Math.min(opacity, entry.organ.defaultOpacity);
    }
    if (!compActive) opacity = Math.min(opacity, 0.16);
    if (isGhost) opacity = Math.min(opacity, 0.18);

    const needsTransparent = cfg.xray || opacity < 0.99;
    const targetSide = cfg.xray ? THREE.DoubleSide : THREE.FrontSide;

    const parts = organGroups.get(organId) || [];
    for (const part of parts) {
      part.visible = !isHidden;
      part.traverse((obj) => {
        if (obj.isMesh) {
          obj.visible = !isHidden;
          obj.castShadow = !liteMode && !isHidden && !needsTransparent;
          obj.receiveShadow = !liteMode && !isHidden && !needsTransparent;
        }
      });
    }

    if (isHidden) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);

    for (const mat of entry.materials) {
      mat.color.set(entry.organ.colorHex);
      mat.roughness = cfg.roughness;
      mat.metalness = cfg.metalness;
      mat.emissive.copy(mat.color);
      mat.emissiveIntensity = cfg.emissiveScale;

      if (mat.transparent !== needsTransparent) {
        mat.transparent = needsTransparent;
        mat.needsUpdate = true;
      }
      if (mat.side !== targetSide) {
        mat.side = targetSide;
        mat.needsUpdate = true;
      }
      mat.opacity = opacity;
      mat.depthWrite = !needsTransparent;

      if (isWrong) {
        mat.color.lerp(tmpColor.setHex(0xfca5a5), 0.55);
        mat.emissive.setHex(0xdc2626);
        mat.emissiveIntensity = 0.65 + pulse * 0.35;
      } else if (isSelected) {
        mat.color.lerp(tmpColor.setHex(0xbae6fd), 0.30);
        mat.emissive.setHex(0x0284c7);
        mat.emissiveIntensity = liteMode ? 0.56 : 0.50 + pulse * 0.16;
      } else if (isHint) {
        mat.color.lerp(tmpColor.setHex(0xfde68a), 0.45);
        mat.emissive.setHex(0xf59e0b);
        mat.emissiveIntensity = 0.45 + pulse * 0.55;
      } else if (isCorrect) {
        mat.color.lerp(tmpColor.setHex(0xa7f3d0), 0.32);
        mat.emissive.setHex(0x059669);
        mat.emissiveIntensity = 0.42;
      } else if (isHovered) {
        mat.color.lerp(tmpColor.setHex(0xdbeafe), 0.24);
        mat.emissive.setHex(0x3b82f6);
        mat.emissiveIntensity = 0.34;
      }
    }
  }

  function refreshAllAppearances(elapsed = 0) {
    applySkeletonRefAppearance();
    for (const organId of organStateMap.keys()) {
      applyOrganAppearance(organId, elapsed);
    }
  }

  function setExploded(target01) {
    const val = Number(target01);
    currentExplodeTarget = Number.isFinite(val) ? Math.min(1, Math.max(0, val)) : 0;
  }

  function setVisualPreset(presetId) {
    if (!PRESET_CONFIG[presetId]) return;
    currentPreset = presetId;
    refreshAllAppearances(0);
  }

  function setCompartmentFilter(compartmentId = 'all') {
    currentCompartmentFilter = compartmentId && compartments[compartmentId] ? compartmentId : 'all';
    refreshAllAppearances(0);
  }

  function setOrganVisibility(organId, state) {
    const entry = organStateMap.get(organId);
    if (!entry) return;
    if (state === 'normal' || state === 'ghost' || state === 'hidden') {
      entry.visibility = state;
      applyOrganAppearance(organId, 0);
    }
  }

  function resetAllVisibility() {
    for (const entry of organStateMap.values()) {
      entry.visibility = 'normal';
    }
    refreshAllAppearances(0);
  }

  function highlightOrgan({ hoveredId = null, selectedId = null, correctIds = null, wrongId = null, hintId = null } = {}) {
    highlightState = {
      hoveredId: hoveredId || null,
      selectedId: selectedId || null,
      correctIds: new Set(correctIds || []),
      wrongId: wrongId || null,
      hintId: hintId || null,
    };
    refreshAllAppearances(0);
  }

  function setSkeletonRefVisible(visible) {
    skeletonRefVisible = Boolean(visible);
    applySkeletonRefAppearance();
  }

  function setLiteMode(enabled) {
    liteMode = Boolean(enabled);
    refreshAllAppearances(0);
    return liteMode;
  }

  function setSlicePlane(opts) {
    sliceRig.update(opts);
  }

  function getOrganFocus(organId) {
    const organ = organMap.get(organId);
    const parts = organGroups.get(organId) || [];
    if (parts.length === 0) {
      return { focusPoint: [0, 0.65, 0], radius: 0.25 };
    }

    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const part of parts) {
      box.expandByObject(part);
    }
    if (box.isEmpty()) {
      return { focusPoint: [0, 0.65, 0], radius: 0.25 };
    }

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const remainingExplode = currentExplodeTarget - currentExplodeValue;
    if (Math.abs(remainingExplode) > 0.001 && parts[0]?.userData?.explodeVec) {
      center.addScaledVector(parts[0].userData.explodeVec, remainingExplode);
    }
    return {
      focusPoint: [center.x, center.y, center.z],
      radius: Math.max(0.05, size.length() * 0.5),
    };
  }

  function updateAnimation(dt = 0.016, elapsed = 0) {
    let changed = false;
    const step = Math.min(1, Math.max(0, Number(dt) || 0) * 8);
    if (Math.abs(currentExplodeTarget - currentExplodeValue) > 0.0005) {
      currentExplodeValue += (currentExplodeTarget - currentExplodeValue) * step;
      if (Math.abs(currentExplodeTarget - currentExplodeValue) <= 0.0005) {
        currentExplodeValue = currentExplodeTarget;
      }
      for (const parts of organGroups.values()) {
        for (const part of parts) {
          part.position
            .copy(part.userData.basePosition)
            .addScaledVector(part.userData.explodeVec, currentExplodeValue);
        }
      }
      changed = true;
    }

    if (highlightState.hintId) {
      applyOrganAppearance(highlightState.hintId, elapsed);
      changed = true;
    }
    if (highlightState.wrongId) {
      applyOrganAppearance(highlightState.wrongId, elapsed);
      changed = true;
    }
    if (!liteMode && highlightState.selectedId) {
      applyOrganAppearance(highlightState.selectedId, elapsed);
      changed = true;
    }
    return changed;
  }

  function dispose() {
    if (typeof sliceRig.dispose === 'function') {
      sliceRig.dispose();
    }
    group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) {
            if (mat && typeof mat.dispose === 'function') mat.dispose();
          }
        } else if (obj.material && typeof obj.material.dispose === 'function') {
          obj.material.dispose();
        }
      }
    });
    hitMeshes.length = 0;
  }

  refreshAllAppearances(0);

  return {
    group,
    hitMeshes,
    organGroups,
    modelType,
    meshCount: hitMeshes.length,
    setExploded,
    setVisualPreset,
    setCompartmentFilter,
    setOrganVisibility,
    resetAllVisibility,
    highlightOrgan,
    setSkeletonRefVisible,
    setLiteMode,
    setSlicePlane,
    getOrganFocus,
    updateAnimation,
    dispose,
  };
}

const FALLBACK_COORDS = {
  higado: [-0.08, 0.88, 0.02, 0.09, 0.07, 0.08],
  vesicula: [-0.09, 0.80, 0.07, 0.025, 0.03, 0.025],
  bazo: [0.13, 0.85, -0.02, 0.055, 0.06, 0.05],
  pancreas: [0.02, 0.78, 0.01, 0.09, 0.025, 0.03],
  estomago: [0.06, 0.86, 0.06, 0.065, 0.07, 0.05],
  duodeno: [-0.03, 0.75, 0.01, 0.04, 0.045, 0.03],
  rinon_derecho: [-0.09, 0.72, -0.06, 0.038, 0.055, 0.032],
  rinon_izquierdo: [0.09, 0.75, -0.06, 0.038, 0.055, 0.032],
  suprarrenal_derecha: [-0.08, 0.80, -0.05, 0.02, 0.02, 0.018],
  suprarrenal_izquierda: [0.08, 0.82, -0.05, 0.02, 0.02, 0.018],
  intestino_delgado: [0.02, 0.52, 0.05, 0.11, 0.12, 0.07],
  colon: [0.0, 0.58, 0.02, 0.15, 0.15, 0.09],
  vejiga: [0.0, 0.22, 0.04, 0.055, 0.045, 0.045],
  aorta: [0.02, 0.68, -0.04, 0.014, 0.24, 0.014],
  vena_cava: [-0.025, 0.68, -0.03, 0.016, 0.24, 0.016],
  vena_porta: [-0.03, 0.83, 0.0, 0.012, 0.06, 0.012],
  arterias_iliacas: [0.0, 0.34, -0.02, 0.06, 0.12, 0.02],
  venas_iliacas: [0.0, 0.32, -0.03, 0.06, 0.12, 0.02],
  pulmon_sup_der: [-0.11, 0.84, 0.0, 0.075, 0.11, 0.075],
  pulmon_med_der: [-0.10, 0.66, 0.05, 0.065, 0.065, 0.06],
  pulmon_inf_der: [-0.11, 0.56, -0.05, 0.08, 0.12, 0.08],
  pulmon_sup_izq: [0.11, 0.82, 0.02, 0.075, 0.11, 0.075],
  pulmon_inf_izq: [0.11, 0.56, -0.05, 0.08, 0.12, 0.08],
  traquea: [0.0, 0.90, 0.01, 0.018, 0.12, 0.018],
  esofago: [0.0, 0.72, -0.04, 0.015, 0.22, 0.015],
  auricula_derecha: [-0.04, 0.62, 0.03, 0.04, 0.045, 0.04],
  ventriculo_derecho: [0.0, 0.58, 0.07, 0.045, 0.045, 0.04],
  auricula_izquierda: [0.03, 0.66, -0.01, 0.04, 0.038, 0.038],
  ventriculo_izquierdo: [0.05, 0.56, 0.03, 0.042, 0.048, 0.042],
  miocardio: [0.05, 0.56, 0.03, 0.052, 0.058, 0.052],
  aorta_toracica: [0.02, 0.72, -0.02, 0.02, 0.20, 0.02],
  arteria_pulmonar: [0.01, 0.70, 0.04, 0.035, 0.035, 0.035],
  vena_cava_inf_toracica: [-0.03, 0.50, -0.02, 0.018, 0.06, 0.018],
  hemisferio_derecho: [-0.09, 0.66, 0.0, 0.09, 0.14, 0.16],
  hemisferio_izquierdo: [0.09, 0.66, 0.0, 0.09, 0.14, 0.16],
  cuerpo_calloso: [0.0, 0.68, 0.01, 0.035, 0.025, 0.09],
  ventriculo_lat_derecho: [-0.035, 0.64, 0.01, 0.025, 0.045, 0.07],
  ventriculo_lat_izquierdo: [0.035, 0.64, 0.01, 0.025, 0.045, 0.07],
  tercer_ventriculo: [0.0, 0.58, 0.01, 0.012, 0.028, 0.03],
  cuarto_ventriculo: [0.0, 0.42, -0.06, 0.018, 0.028, 0.02],
  talamo: [0.0, 0.59, -0.01, 0.045, 0.028, 0.038],
  nucleo_caudado: [0.0, 0.65, 0.05, 0.048, 0.025, 0.045],
  putamen: [0.0, 0.60, 0.02, 0.075, 0.028, 0.04],
  globo_palido: [0.0, 0.58, 0.015, 0.055, 0.02, 0.028],
  hipocampo: [0.0, 0.52, -0.02, 0.065, 0.02, 0.042],
  amigdala: [0.0, 0.51, 0.04, 0.058, 0.02, 0.022],
  tronco_encefalico: [0.0, 0.42, -0.02, 0.03, 0.11, 0.03],
  cerebelo_derecho: [-0.06, 0.36, -0.09, 0.055, 0.055, 0.055],
  cerebelo_izquierdo: [0.06, 0.36, -0.09, 0.055, 0.055, 0.055],
};

function resolveFallbackBox(organ, index, total, meta) {
  const slice = meta?.organSlices?.[organ?.id];
  const dims = meta?.dims;
  const boundsMin = meta?.worldBounds?.min;
  const boundsMax = meta?.worldBounds?.max;
  const hasMetaBounds =
    Array.isArray(dims) &&
    dims.length >= 3 &&
    dims.every((v) => Number.isFinite(v) && v > 0) &&
    Array.isArray(boundsMin) &&
    boundsMin.length >= 3 &&
    boundsMin.every(Number.isFinite) &&
    Array.isArray(boundsMax) &&
    boundsMax.length >= 3 &&
    boundsMax.every(Number.isFinite);

  if (
    slice &&
    hasMetaBounds &&
    Number.isFinite(slice.sagittal) &&
    Number.isFinite(slice.axial) &&
    Number.isFinite(slice.coronal)
  ) {
    const [nx, ny, nz] = dims;
    const clamp01 = (t) => Math.min(1, Math.max(0, t));
    const tx = nx > 1 ? clamp01(slice.sagittal / (nx - 1)) : 0.5;
    const ty = nz > 1 ? clamp01(slice.axial / (nz - 1)) : 0.5;
    const tz = ny > 1 ? clamp01(slice.coronal / (ny - 1)) : 0.5;

    const x = boundsMin[0] + tx * (boundsMax[0] - boundsMin[0]);
    const y = boundsMin[1] + ty * (boundsMax[1] - boundsMin[1]);
    const z = boundsMax[2] - tz * (boundsMax[2] - boundsMin[2]);

    let r = 0.038;
    const spacing = meta?.spacingMm;
    if (
      Number.isFinite(slice.voxels) &&
      slice.voxels > 0 &&
      Array.isArray(spacing) &&
      spacing.length >= 3 &&
      spacing.every((v) => Number.isFinite(v) && v > 0)
    ) {
      const [sx, sy, sz] = spacing;
      const heightY = Math.max(0.05, boundsMax[1] - boundsMin[1]);
      const scale = heightY / Math.max(1, (nz - 1) * sz);
      const volM3 = slice.voxels * sx * sy * sz * (scale ** 3);
      const rawR = Math.cbrt((3 * volM3) / (4 * Math.PI));
      if (Number.isFinite(rawR) && rawR > 0) {
        r = Math.min(0.11, Math.max(0.018, rawR));
      }
    }

    return [x, y, z, r, r, r];
  }

  if (organ?.id && FALLBACK_COORDS[organ.id]) {
    return FALLBACK_COORDS[organ.id];
  }

  // Deterministic non-overlapping 3D layout around [0, 0.63, 0]
  const safeTotal = Math.max(1, Number(total) || 1);
  const safeIndex = Math.max(0, Number(index) || 0);
  const t = safeTotal > 1 ? safeIndex / (safeTotal - 1) : 0.5;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const theta = safeIndex * goldenAngle;
  const radiusXZ = 0.12 + 0.09 * Math.sin(t * Math.PI);
  let x = Math.cos(theta) * radiusXZ;
  let y = 0.24 + t * 0.78;
  let z = Math.sin(theta) * (radiusXZ * 0.85);

  const exp = Array.isArray(organ?.explodeOffset) ? organ.explodeOffset : null;
  if (exp && exp.length >= 3 && exp.every(Number.isFinite)) {
    const len = Math.hypot(exp[0], exp[1], exp[2]);
    if (len > 1e-4) {
      const bias = 0.022 / len;
      x += exp[0] * bias;
      y += exp[1] * bias;
      z += exp[2] * bias;
    }
  }

  const r = 0.032;
  return [x, y, z, r, r, r];
}

function createProceduralFallback(meta, organsList = ORGANS, compartments = COMPARTMENTS) {
  const group = new THREE.Group();
  group.name = 'AnatomyProceduralFallback';
  const catalog = Array.isArray(organsList) && organsList.length > 0 ? organsList : ORGANS;
  const organMap = new Map(catalog.map((o) => [o.id, o]));
  const organGroups = new Map();
  const organStateMap = new Map();
  const hitMeshes = [];

  for (let i = 0; i < catalog.length; i++) {
    const organ = catalog[i];
    const explodeOffset =
      Array.isArray(organ.explodeOffset) && organ.explodeOffset.length >= 3
        ? organ.explodeOffset
        : [0, 0, 0];
    const part = new THREE.Group();
    part.name = organ.id;
    part.userData = {
      organId: organ.id,
      basePosition: new THREE.Vector3(0, 0, 0),
      explodeVec: new THREE.Vector3(...explodeOffset),
    };
    const mat = new THREE.MeshStandardMaterial({ color: organ.colorHex, roughness: 0.42, metalness: 0.05 });
    const [x, y, z, rx, ry, rz] = resolveFallbackBox(organ, i, catalog.length, meta);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(rx, ry, rz);
    mesh.userData = { organId: organ.id, organName: organ.name };
    part.add(mesh);
    group.add(part);

    organGroups.set(organ.id, [part]);
    organStateMap.set(organ.id, { organ, visibility: 'normal', materials: [mat] });
    hitMeshes.push(mesh);
  }

  return createOrganController({
    group,
    organMap,
    organGroups,
    hitMeshes,
    organStateMap,
    skeletonRefState: { group: null, materials: [] },
    meta,
    modelType: 'procedural',
    compartments,
  });
}

/**
 * Carga las mallas reales TotalSegmentator (CC-BY-4.0) desde GLB para Abdomen o Tórax.
 * Incluye esqueleto óseo de referencia no clicable y plano de corte TAC 3D sincronizado.
 */
export async function loadAbdomenOrgans({
  glbUrl = './assets/organs_abdomen.glb',
  meta = null,
  organsList = ORGANS,
  compartments = COMPARTMENTS,
} = {}) {
  const catalog = Array.isArray(organsList) && organsList.length > 0 ? organsList : ORGANS;
  const loader = new GLTFLoader();
  try {
    const gltf = await loader.loadAsync(glbUrl);
    const group = new THREE.Group();
    group.name = 'TotalSegmentatorAnatomy';

    const organMap = new Map(catalog.map((o) => [o.id, o]));
    const organGroups = new Map(catalog.map((o) => [o.id, []]));
    const organStateMap = new Map(
      catalog.map((o) => [o.id, { organ: o, visibility: 'normal', materials: [] }])
    );
    const hitMeshes = [];
    const skeletonRefState = { group: null, materials: [] };

    const rawScene = gltf.scene;
    rawScene.updateMatrixWorld(true);

    rawScene.traverse((obj) => {
      if (!obj.isMesh) return;
      const nodeName = obj.userData?.organId || obj.name || '';
      const geom = obj.geometry.clone();
      geom.applyMatrix4(obj.matrixWorld);
      geom.computeBoundingBox();
      geom.computeBoundingSphere();

      if (nodeName === 'esqueleto_ref') {
        const skelGroup = new THREE.Group();
        skelGroup.name = 'esqueleto_ref';
        const skelMat = new THREE.MeshStandardMaterial({
          color: 0xe8dec8,
          roughness: 0.55,
          metalness: 0.04,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        const skelMesh = new THREE.Mesh(geom, skelMat);
        skelMesh.name = 'esqueleto_ref';
        skelMesh.userData = { isSkeletonRef: true };
        skelMesh.castShadow = false;
        skelMesh.receiveShadow = false;
        skelGroup.add(skelMesh);
        group.add(skelGroup);
        skeletonRefState.group = skelGroup;
        skeletonRefState.materials.push(skelMat);
        return;
      }

      const organ = organMap.get(nodeName);
      if (!organ) return;

      const part = new THREE.Group();
      part.name = organ.id;
      part.userData = {
        organId: organ.id,
        basePosition: new THREE.Vector3(0, 0, 0),
        explodeVec: new THREE.Vector3(...organ.explodeOffset),
      };

      const mat = new THREE.MeshStandardMaterial({
        color: organ.colorHex,
        roughness: 0.42,
        metalness: 0.05,
        transparent: false,
        opacity: 1.0,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = organ.id;
      mesh.userData = {
        organId: organ.id,
        organName: organ.name,
        labelIndex: organ.labelIndex,
      };
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      part.add(mesh);
      group.add(part);

      organGroups.get(organ.id).push(part);
      organStateMap.get(organ.id).materials.push(mat);
      hitMeshes.push(mesh);
    });

    if (hitMeshes.length === 0) {
      throw new Error(`${glbUrl} no contiene mallas anatómicas válidas.`);
    }

    return createOrganController({
      group,
      organMap,
      organGroups,
      hitMeshes,
      organStateMap,
      skeletonRefState,
      meta,
      modelType: 'totalsegmentator',
      compartments,
    });
  } catch (err) {
    console.warn(`No se pudo cargar ${glbUrl}; usando modelo procedural:`, err);
    return createProceduralFallback(meta, catalog, compartments);
  }
}
