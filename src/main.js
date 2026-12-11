import * as THREE from 'three';
import {
  VALID_REGIONS,
  getRegionConfig,
  getRegionOrganById,
  getRegionOrgansByCompartment,
  formatRegionAttribution,
} from './regions_data.js';
import { loadAbdomenOrgans } from './organs_builder.js';
import { createStudio, VISUAL_PRESETS } from './ct_studio.js';
import { createCTViewer2D } from './ct_viewer_2d.js';
import { createSoundFX, createGameEngine } from './gameplay.js';
import {
  XRAY_PROJECTION_PRESETS,
  resolveProjectionPresetName,
  resolveTiltPresetName,
} from './xray_projector.js';
import {
  resolveInitialLiteMode,
  persistLiteMode,
  shouldSkip3DFrame,
  LITE_FRAME_INTERVAL_MS,
} from './perf_mode.js';

const PRESET_SHORT_LABELS = {
  clinical: 'Clínico',
  xray: 'Rayos X',
  dark: 'Oscuro',
};

const VIEW_LABELS = {
  front: 'Frontal',
  back: 'Posterior',
  top: 'Superior',
  bottom: 'Inferior',
};

const DIFFICULTY_LABELS = {
  1: 'Básica',
  2: 'Intermedia',
  3: 'Avanzada',
};

function getSafeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getWindowConfig(regionId, windowKey) {
  const cfg = getRegionConfig(regionId);
  const windows = cfg.windows;
  const fallback = windows[cfg.defaultWindow] || Object.values(windows)[0];
  const w = windows[windowKey] || fallback;
  if (!w) return { ww: 400, wl: 40 };
  return {
    ww: w.ww ?? w.width ?? 400,
    wl: w.wl ?? w.level ?? w.center ?? 40,
  };
}

async function initApp() {
  const appShell = document.getElementById('appShell');
  const viewport = document.getElementById('viewport');
  const ctCanvas = document.getElementById('ctCanvas');
  const loadingBadge = document.getElementById('loadingBadge');
  const loadingBadgeText = document.getElementById('loadingBadgeText');

  const storage = getSafeStorage();
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initialPerf = resolveInitialLiteMode({
    search: window.location.search,
    storage,
    hardwareConcurrency:
      typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : null,
    deviceMemory: typeof navigator !== 'undefined' ? navigator.deviceMemory : null,
    prefersReducedMotion,
  });

  let liteMode = initialPerf.enabled;
  appShell.dataset.perf = liteMode ? 'lite' : 'full';

  const studio = createStudio(viewport, { liteMode });
  if (
    initialPerf.source === 'default' &&
    typeof studio.isSoftwareRenderer === 'function' &&
    studio.isSoftwareRenderer()
  ) {
    liteMode = true;
    appShell.dataset.perf = 'lite';
    studio.setLiteMode(true);
  }
  studio.update(0.016, 0, null, { forceRender: true });

  const FALLBACK_CASES = [
    {
      id: 's0004',
      label: 'Caso 1 · s0004',
      description: 'Abdomen y pelvis completo (18 estructuras)',
      metaUrl: './assets/volume_meta.json',
      ctUrl: './assets/ct_volume.i16.gz',
      labelUrl: './assets/label_volume.u8.gz',
      glbUrl: './assets/organs_abdomen.glb',
    },
  ];

  const manifestRegions = {
    abdomen: { defaultCaseId: 's0004', cases: FALLBACK_CASES },
    thorax: { defaultCaseId: '', cases: [] },
    brain: { defaultCaseId: '', cases: [] },
    msk: { defaultCaseId: '', cases: [] },
    skull: { defaultCaseId: '', cases: [] },
    upper_limb: { defaultCaseId: '', cases: [] },
    lower_limb: { defaultCaseId: '', cases: [] },
    lumbar_mri: { defaultCaseId: '', cases: [] },
    abdomen_mri: { defaultCaseId: '', cases: [] },
    knee_mri: { defaultCaseId: '', cases: [] },
    shoulder_mri: { defaultCaseId: '', cases: [] },
    thorax_xray: { defaultCaseId: '', cases: [] },
    abdomen_xray: { defaultCaseId: '', cases: [] },
    msk_xray: { defaultCaseId: '', cases: [] },
    skull_xray: { defaultCaseId: '', cases: [] },
    upper_limb_xray: { defaultCaseId: '', cases: [] },
    lower_limb_xray: { defaultCaseId: '', cases: [] },
  };
  let defaultRegion = 'abdomen';

  try {
    const manifestResp = await fetch('./assets/cases_manifest.json');
    if (manifestResp.ok) {
      const manifestData = await manifestResp.json();
      if (typeof manifestData?.defaultRegion === 'string' && VALID_REGIONS.includes(manifestData.defaultRegion)) {
        defaultRegion = manifestData.defaultRegion;
      }
      if (manifestData?.regions && typeof manifestData.regions === 'object') {
        for (const rKey of VALID_REGIONS) {
          const rBlock = manifestData.regions[rKey];
          if (rBlock && Array.isArray(rBlock.cases) && rBlock.cases.length > 0) {
            manifestRegions[rKey] = {
              defaultCaseId: rBlock.defaultCaseId || rBlock.cases[0].id,
              cases: rBlock.cases,
            };
          }
        }
      } else if (Array.isArray(manifestData?.cases) && manifestData.cases.length > 0) {
        manifestRegions.abdomen = {
          defaultCaseId: manifestData.defaultCaseId || manifestData.cases[0].id,
          cases: manifestData.cases,
        };
      }
    }
  } catch (err) {
    console.warn('No se pudo cargar cases_manifest.json:', err);
  }

  const urlParams = new URLSearchParams(window.location.search);
  const requestedRegionParam = (urlParams.get('region') || '').trim().toLowerCase();
  const requestedCaseId = (urlParams.get('case') || '').trim();

  let currentRegion =
    VALID_REGIONS.includes(requestedRegionParam) &&
    manifestRegions[requestedRegionParam]?.cases?.length > 0
      ? requestedRegionParam
      : defaultRegion;

  if (!requestedRegionParam && requestedCaseId) {
    for (const rKey of VALID_REGIONS) {
      if ((manifestRegions[rKey]?.cases || []).some((c) => c.id === requestedCaseId)) {
        currentRegion = rKey;
        break;
      }
    }
  }

  function getCasesForRegion(regionId = currentRegion) {
    return manifestRegions[regionId]?.cases || [];
  }

  function activeRegionCfg() {
    return getRegionConfig(currentRegion);
  }

  let initialCases = getCasesForRegion(currentRegion);
  if (initialCases.length === 0) {
    currentRegion = 'abdomen';
    initialCases = getCasesForRegion('abdomen');
  }
  let currentCaseEntry =
    initialCases.find((c) => c.id === requestedCaseId) ||
    initialCases.find((c) => c.id === manifestRegions[currentRegion]?.defaultCaseId) ||
    initialCases[0];
  let currentCaseId = currentCaseEntry.id;

  if (loadingBadgeText) {
    loadingBadgeText.textContent = `Cargando ${currentCaseEntry.label}...`;
  }

  let meta = null;
  try {
    const resp = await fetch(currentCaseEntry.metaUrl);
    if (resp.ok) {
      meta = await resp.json();
    }
  } catch (err) {
    console.warn('No se pudo cargar volume_meta.json:', err);
  }

  const initialRegionConfig = activeRegionCfg();
  const initialDefaultWinKey =
    initialRegionConfig.defaultWindow || Object.keys(initialRegionConfig.windows)[0];
  const initialDefaultWin = initialRegionConfig.windows?.[initialDefaultWinKey];
  const [initialOrgans, ctViewer] = await Promise.all([
    loadAbdomenOrgans({
      glbUrl: currentCaseEntry.glbUrl,
      meta,
      organsList: initialRegionConfig.organs,
      compartments: initialRegionConfig.compartments,
    }),
    createCTViewer2D(ctCanvas, {
      ctUrl: currentCaseEntry.ctUrl,
      labelUrl: currentCaseEntry.labelUrl,
      meta,
      organsList: initialRegionConfig.organs,
      viewerMode: initialRegionConfig.modality === 'xray' ? 'xray' : 'slice',
      xrayAngleDeg: Number.isFinite(initialRegionConfig.defaultAngle)
        ? initialRegionConfig.defaultAngle
        : 0,
      xrayTiltDeg: Number.isFinite(initialRegionConfig.defaultTilt)
        ? initialRegionConfig.defaultTilt
        : 0,
      xrayPresetKey: initialDefaultWin?.xrayPreset || 'rx_standard',
      xrayFrontalLabel: initialRegionConfig.frontalLabel || 'PA',
    }),
  ]);

  let organs = initialOrgans;
  if (typeof organs.setLiteMode === 'function') {
    organs.setLiteMode(liteMode);
  }
  studio.scene.add(organs.group);
  studio.requestRender();
  if (loadingBadge) {
    loadingBadge.classList.add('hidden');
  }

  const sound = createSoundFX();
  const engine = createGameEngine({ storage, region: currentRegion });

  // DOM references
  const brandTitle = document.getElementById('brandTitle');
  const brandSubtitle = document.getElementById('brandSubtitle');
  const regionTabs = Array.from(document.querySelectorAll('[data-region]'));
  const modeTabs = Array.from(document.querySelectorAll('[data-mode]'));
  const layoutTabs = Array.from(document.querySelectorAll('[data-layout]'));
  const planeTabs = Array.from(document.querySelectorAll('[data-plane]'));
  const modeQuizTab = modeTabs.find((tab) => tab.dataset.mode === 'quiz');
  const layoutCtTab = layoutTabs.find((tab) => tab.dataset.layout === 'ct');

  const ctPlaneGroup = document.getElementById('ctPlaneGroup');
  const xrayProjectionGroup = document.getElementById('xrayProjectionGroup');
  const xrayProjBtns = Array.from(document.querySelectorAll('[data-xray-proj]'));
  const btnXrayFrontal = document.getElementById('btnXrayFrontal');
  const xrayYawTag = document.getElementById('xrayYawTag');
  const xrayTiltRow = document.getElementById('xrayTiltRow');
  const xrayTiltSlider = document.getElementById('xrayTiltSlider');
  const btnXrayTiltPrev = document.getElementById('btnXrayTiltPrev');
  const btnXrayTiltNext = document.getElementById('btnXrayTiltNext');
  const xrayTiltCounter = document.getElementById('xrayTiltCounter');

  const caseSelect = document.getElementById('caseSelect');
  const btnNextCase = document.getElementById('btnNextCase');
  const compartmentFilter = document.getElementById('compartmentFilter');
  const btnExplode = document.getElementById('btnExplode');
  const btnSkeletonRef = document.getElementById('btnSkeletonRef');
  const btnSlicePlane = document.getElementById('btnSlicePlane');
  const btnPreset = document.getElementById('btnPreset');
  const btnView = document.getElementById('btnView');
  const btnSound = document.getElementById('btnSound');
  const btnLiteMode = document.getElementById('btnLiteMode');
  const btnFullscreen = document.getElementById('btnFullscreen');

  const ctPanelTitle = document.getElementById('ctPanelTitle');
  const sliceSlider = document.getElementById('sliceSlider');
  const sliceCounter = document.getElementById('sliceCounter');
  const btnSlicePrev = document.getElementById('btnSlicePrev');
  const btnSliceNext = document.getElementById('btnSliceNext');
  const windowBtnGroup = document.getElementById('windowBtnGroup');
  let windowBtns = Array.from(document.querySelectorAll('[data-window]'));
  const overlayBtns = Array.from(document.querySelectorAll('[data-overlay]'));
  const btnCtSharpen = document.getElementById('btnCtSharpen');
  const btnCtZoomOut = document.getElementById('btnCtZoomOut');
  const btnCtZoomReset = document.getElementById('btnCtZoomReset');
  const btnCtZoomIn = document.getElementById('btnCtZoomIn');
  const ctHuReadout = document.getElementById('ctHuReadout');
  const ctOrganReadout = document.getElementById('ctOrganReadout');

  const sidePanel = document.getElementById('sidePanel');
  const btnCollapsePanel = document.getElementById('btnCollapsePanel');
  const btnExpandPanel = document.getElementById('btnExpandPanel');
  const panelHeaderTitle = document.getElementById('panelHeaderTitle');

  const exploreCard = document.getElementById('exploreCard');
  const exploreEmpty = document.getElementById('exploreEmpty');
  const exploreEmptyTitle = document.getElementById('exploreEmptyTitle');
  const exploreEmptyDesc = document.getElementById('exploreEmptyDesc');
  const exploreDetail = document.getElementById('exploreDetail');
  const detailName = document.getElementById('detailName');
  const detailLatin = document.getElementById('detailLatin');
  const detailCompartment = document.getElementById('detailCompartment');
  const detailHU = document.getElementById('detailHU');
  const detailDifficulty = document.getElementById('detailDifficulty');
  const detailDesc = document.getElementById('detailDesc');
  const detailLandmarksLabel = document.getElementById('detailLandmarksLabel');
  const detailLandmarks = document.getElementById('detailLandmarks');
  const detailPearl = document.getElementById('detailPearl');
  const btnFocusOrgan = document.getElementById('btnFocusOrgan');
  const btnExtractOrgan = document.getElementById('btnExtractOrgan');
  const btnGhostOrgan = document.getElementById('btnGhostOrgan');
  const btnRestoreOrgans = document.getElementById('btnRestoreOrgans');

  const challengeCard = document.getElementById('challengeCard');
  const statScore = document.getElementById('statScore');
  const statStreak = document.getElementById('statStreak');
  const statAccuracy = document.getElementById('statAccuracy');
  const difficultyFilter = document.getElementById('difficultyFilter');
  const timerModule = document.getElementById('timerModule');
  const timedToggle = document.getElementById('timedToggle');
  const timerStatusBadge = document.getElementById('timerStatusBadge');
  const timerPill = document.getElementById('timerPill');
  const timerBarFill = document.getElementById('timerBarFill');
  const timerDurationBtns = Array.from(document.querySelectorAll('[data-timer-duration]'));
  const btnTimerPause = document.getElementById('btnTimerPause');
  const btnTimerReset = document.getElementById('btnTimerReset');
  const ctFloatingTimer = document.getElementById('ctFloatingTimer');
  const targetPromptLabel = document.getElementById('targetPromptLabel');
  const targetOrganName = document.getElementById('targetOrganName');
  const targetOrganMeta = document.getElementById('targetOrganMeta');
  const feedbackBanner = document.getElementById('feedbackBanner');
  const btnHint = document.getElementById('btnHint');
  const btnSkipTarget = document.getElementById('btnSkipTarget');
  const btnRestartRound = document.getElementById('btnRestartRound');

  const organListSection = document.getElementById('organListSection');
  const organListTitle = document.getElementById('organListTitle');
  const organListCount = document.getElementById('organListCount');
  const btnRestoreAllList = document.getElementById('btnRestoreAllList');
  const roundProgressText = document.getElementById('roundProgressText');
  const organSearch = document.getElementById('organSearch');
  const organList = document.getElementById('organList');

  const attributionNote = document.getElementById('attributionNote');
  const masteryLabel = document.getElementById('masteryLabel');
  const masteryBar = document.getElementById('masteryBar');
  const btnResetProgress = document.getElementById('btnResetProgress');

  const hoverTooltip = document.getElementById('hoverTooltip');
  const tooltipName = document.getElementById('tooltipName');
  const tooltipSub = document.getElementById('tooltipSub');

  // App state
  let layoutMode = 'split';
  let exploded = false;
  let skeletonRefVisible = true;
  let slicePlaneVisible = true;
  let currentWindowKey = initialRegionConfig.defaultWindow || 'abdomen';
  let exploreOverlayMode = 'contour';
  let activeOverlayMode = 'contour';

  let hoveredOrganId = null;
  let wrongHighlightId = null;
  let wrongTimerId = null;
  let lastCtClickOverlap = null;
  let feedbackState = { kind: '', text: '' };
  let wasTimerExpired = false;
  let lastTimerTickMs = performance.now();
  let lastUrgentSecond = null;
  let isLoadingCase = false;
  const pressedKeys = new Set();

  function populateCasesForRegion(regionId = currentRegion, selectedId = currentCaseId) {
    const cases = getCasesForRegion(regionId);
    if (caseSelect) {
      caseSelect.innerHTML = '';
      for (const c of cases) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.label;
        if (c.description) opt.title = c.description;
        caseSelect.appendChild(opt);
      }
      if (cases.some((c) => c.id === selectedId)) {
        caseSelect.value = selectedId;
      }
    }
    if (btnNextCase) {
      btnNextCase.disabled = cases.length <= 1;
    }
  }

  function populateCompartmentsForRegion(regionId = currentRegion) {
    if (!compartmentFilter) return;
    const comps = getRegionConfig(regionId).compartments;
    compartmentFilter.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'Todos los compartimentos';
    compartmentFilter.appendChild(allOpt);

    Object.values(comps).forEach((comp) => {
      const opt = document.createElement('option');
      opt.value = comp.id;
      opt.textContent = comp.name;
      compartmentFilter.appendChild(opt);
    });
  }

  function renderWindowButtonsForRegion(regionId = currentRegion) {
    if (!windowBtnGroup) return;
    const windows = getRegionConfig(regionId).windows;
    windowBtnGroup.innerHTML = '';
    for (const w of Object.values(windows)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.window = w.id;
      btn.textContent = w.shortLabel || w.label;
      btn.title = w.xrayPreset
        ? `Filtro radiográfico ${w.label}`
        : `Ventana ${w.label} (${w.ww}/${w.wl})`;
      btn.addEventListener('click', () => {
        sound.unlock();
        sound.playToggle();
        setWindow(w.id);
      });
      windowBtnGroup.appendChild(btn);
    }
    windowBtns = Array.from(windowBtnGroup.querySelectorAll('[data-window]'));
  }

  function syncRegionBranding() {
    const cfg = activeRegionCfg();
    const isXray = cfg.modality === 'xray';
    const isMri = cfg.modality === 'mri';

    appShell.dataset.region = currentRegion;
    document.title = cfg.pageTitle || cfg.brandTitle || 'AbdoTAC 3D';
    if (brandTitle) brandTitle.textContent = cfg.brandTitle;
    if (brandSubtitle) brandSubtitle.textContent = cfg.brandSubtitle;
    if (ctPanelTitle) ctPanelTitle.textContent = cfg.viewerTitle || 'Visor TAC 2D';
    if (ctPlaneGroup) ctPlaneGroup.classList.toggle('hidden', isXray);
    if (xrayProjectionGroup) xrayProjectionGroup.classList.toggle('hidden', !isXray);
    if (xrayYawTag) xrayYawTag.classList.toggle('hidden', !isXray);
    if (xrayTiltRow) xrayTiltRow.classList.toggle('hidden', !isXray);
    if (btnSlicePrev) {
      btnSlicePrev.title = isXray ? 'Rotación D↔I -5° (rueda)' : 'Corte anterior';
    }
    if (btnSliceNext) {
      btnSliceNext.title = isXray ? 'Rotación D↔I +5° (rueda)' : 'Corte siguiente';
    }
    if (btnXrayFrontal) btnXrayFrontal.textContent = cfg.frontalLabel || 'PA';
    if (btnSlicePlane) {
      btnSlicePlane.textContent = isXray
        ? 'Placa RX (P)'
        : isMri
          ? 'Plano RM (P)'
          : 'Plano TAC (P)';
    }
    if (modeQuizTab) {
      modeQuizTab.textContent = isXray
        ? 'Desafío RX'
        : isMri
          ? 'Desafío RM'
          : 'Desafío TAC';
    }
    if (layoutCtTab) {
      layoutCtTab.textContent = isXray ? 'Solo RX' : isMri ? 'Solo RM' : 'Solo TAC';
    }
    if (exploreEmptyTitle) exploreEmptyTitle.textContent = cfg.emptyTitle;
    if (exploreEmptyDesc) exploreEmptyDesc.textContent = cfg.emptyDesc;
    if (detailLandmarksLabel) {
      detailLandmarksLabel.textContent = cfg.landmarksLabel || 'Referencias en TAC';
    }
    if (organListTitle) {
      organListTitle.textContent = cfg.listTitle || 'Órganos segmentados';
    }
    if (organSearch) {
      organSearch.placeholder = cfg.searchPlaceholder || 'Buscar órgano en español o latín...';
      organSearch.setAttribute('aria-label', cfg.listTitle || 'Buscar estructura');
    }
    if (btnFocusOrgan) {
      btnFocusOrgan.textContent = cfg.focusButtonLabel || 'Sincronizar corte TAC y cámara 3D';
    }
    if (attributionNote) {
      attributionNote.textContent = formatRegionAttribution(currentRegion, currentCaseId);
    }
    if (hoveredOrganId === null) {
      const intensityLbl = cfg.intensityLabel || 'HU';
      if (ctHuReadout) ctHuReadout.textContent = `${intensityLbl}: —`;
      if (ctOrganReadout) {
        ctOrganReadout.textContent =
          cfg.hoverPrompt ||
          (isMri ? 'Pasa el cursor por la RM' : 'Pasa el cursor por el TAC');
        ctOrganReadout.title = '';
      }
    }
    regionTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.region === currentRegion);
      const hasCases = getCasesForRegion(tab.dataset.region).length > 0;
      tab.disabled = isLoadingCase || !hasCases;
    });
  }

  populateCasesForRegion(currentRegion, currentCaseId);
  populateCompartmentsForRegion(currentRegion);
  renderWindowButtonsForRegion(currentRegion);
  syncRegionBranding();

  // 3D Raycasting
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos = null;
  let hoverDebounceTimer = null;
  let hoverThrottleRaf = null;
  let hoverThrottleTimer = null;
  let lastHoverRaycastTime = 0;
  let pendingHoverCoords = null;

  function cancelPendingHoverRaycast() {
    if (hoverDebounceTimer !== null) {
      window.clearTimeout(hoverDebounceTimer);
      hoverDebounceTimer = null;
    }
    if (hoverThrottleRaf !== null) {
      window.cancelAnimationFrame(hoverThrottleRaf);
      hoverThrottleRaf = null;
    }
    if (hoverThrottleTimer !== null) {
      window.clearTimeout(hoverThrottleTimer);
      hoverThrottleTimer = null;
    }
    pendingHoverCoords = null;
  }

  function setFeedback(kind, text) {
    feedbackState = { kind, text };
  }

  function clearFeedback() {
    feedbackState = { kind: '', text: '' };
  }

  function clearHover({ refreshHighlights = false } = {}) {
    cancelPendingHoverRaycast();
    const hadHover = hoveredOrganId !== null;
    hoveredOrganId = null;
    hoverTooltip.classList.remove('visible');
    studio.renderer.domElement.style.cursor = 'grab';
    const cfg = activeRegionCfg();
    const intensityLbl = cfg.intensityLabel || 'HU';
    ctHuReadout.textContent = `${intensityLbl}: —`;
    ctOrganReadout.textContent =
      cfg.hoverPrompt ||
      (cfg.modality === 'mri' ? 'Pasa el cursor por la RM' : 'Pasa el cursor por el TAC');
    ctOrganReadout.title = '';
    if (refreshHighlights && hadHover) {
      syncHighlights();
    }
  }

  function flashWrongOrgan(organId) {
    wrongHighlightId = organId;
    if (wrongTimerId !== null) {
      window.clearTimeout(wrongTimerId);
    }
    wrongTimerId = window.setTimeout(() => {
      wrongHighlightId = null;
      wrongTimerId = null;
      syncHighlights();
    }, 750);
  }

  function syncSlicePlane() {
    const info = ctViewer.getSliceInfo();
    const sliceCanvas = typeof ctViewer.getSliceCanvas === 'function' ? ctViewer.getSliceCanvas() : null;
    if (typeof organs.setSlicePlane === 'function') {
      organs.setSlicePlane({
        plane: info.plane,
        normalizedPos: info.normalizedPos,
        visible: slicePlaneVisible,
        canvas: sliceCanvas,
        viewerMode: info.viewerMode,
        xrayAngleDeg: info.xrayAngleDeg,
        xrayTiltDeg: info.xrayTiltDeg,
      });
    }
    sliceSlider.min = '0';
    sliceSlider.max = String(Math.max(0, info.maxIndex));
    sliceSlider.value = String(info.index);
    if (info.viewerMode === 'xray') {
      const deg = Number.isFinite(info.xrayAngleDeg) ? info.xrayAngleDeg : 0;
      const tiltDeg = Number.isFinite(info.xrayTiltDeg) ? info.xrayTiltDeg : 0;
      sliceCounter.textContent = `${deg}° · ${resolveProjectionPresetName(deg, info.xrayFrontalLabel)}`;
      if (xrayTiltSlider) {
        xrayTiltSlider.min = '0';
        xrayTiltSlider.max = '71';
        xrayTiltSlider.value = String(
          Number.isFinite(info.tiltIndex) ? info.tiltIndex : Math.floor(tiltDeg / 5) % 72
        );
      }
      if (xrayTiltCounter) {
        xrayTiltCounter.textContent = `${tiltDeg}° · ${resolveTiltPresetName(tiltDeg)}`;
      }
      xrayProjBtns.forEach((btn) => {
        const preset = XRAY_PROJECTION_PRESETS[btn.dataset.xrayProj];
        const isActive = Boolean(preset && preset.angleDeg === deg && preset.tiltDeg === tiltDeg);
        btn.classList.toggle('active', isActive);
      });
    } else {
      sliceCounter.textContent = `${info.index + 1} / ${info.total}`;
    }
    planeTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.plane === info.plane);
    });
    studio.requestRender();
  }

  function syncHighlights() {
    const state = engine.getState();
    const hl = {
      hoveredId: hoveredOrganId,
      selectedId: state.mode === 'explore' ? state.selectedOrganId : null,
      correctIds: state.correctIds,
      wrongId: wrongHighlightId,
      hintId: state.activeHintOrganId,
    };
    organs.highlightOrgan(hl);
    ctViewer.setHighlight(hl);
    syncSlicePlane();
  }

  const organVisibilityOverrides = new Map();

  function toggleOrganVisibilityOverride(organId, targetState) {
    if (!organId) return;
    const current = organVisibilityOverrides.get(organId) || 'normal';
    if (current === targetState) {
      organVisibilityOverrides.delete(organId);
    } else {
      organVisibilityOverrides.set(organId, targetState);
    }
    if (hoveredOrganId === organId && targetState === 'hidden' && current !== 'hidden') {
      clearHover();
    }
    syncAll();
  }

  function restoreAllOrganVisibility() {
    if (organVisibilityOverrides.size === 0) return;
    organVisibilityOverrides.clear();
    syncAll();
  }

  function syncOrgansState(state) {
    organs.setCompartmentFilter(state.compartment);
    if (typeof organs.setSkeletonRefVisible === 'function') {
      organs.setSkeletonRefVisible(skeletonRefVisible);
    }

    if (state.mode === 'assembly') {
      const placedSet = new Set(state.placedIds);
      for (const organ of activeRegionCfg().organs) {
        organs.setOrganVisibility(organ.id, placedSet.has(organ.id) ? 'normal' : 'ghost');
      }
    } else {
      organs.resetAllVisibility();
      if (state.mode === 'explore') {
        for (const [organId, visState] of organVisibilityOverrides.entries()) {
          if (visState === 'hidden' || visState === 'ghost') {
            organs.setOrganVisibility(organId, visState);
          }
        }
      }
    }

    syncHighlights();
  }

  function formatOrganListBadge(organ) {
    const raw = String(organ?.huTypical || 'TAC').trim();
    if (/^T1:/i.test(raw)) {
      if (/muy hipointenso|\bLCR\b/i.test(raw)) return 'T1 ↓ LCR';
      if (/marcadamente hiperintenso/i.test(raw)) return 'T1 ↑↑';
      if (/hiperintensa.*intermedia|folias|arbor vitae/i.test(raw)) return 'T1 ↑/Iso';
      if (/ligeramente alta/i.test(raw)) return 'T1 Iso-↑';
      return 'T1 Iso';
    }
    if (/^T2:/i.test(raw)) {
      if (/muy hiperintenso|\bLCR\b/i.test(raw)) return 'T2 ↑↑ LCR';
      if (/hiperintenso|núcleo pulposo/i.test(raw)) return 'T2 ↑ Disco';
      if (/hipointenso|deshidratación/i.test(raw)) return 'T2 ↓';
      return 'T2 Iso';
    }
    if (/^RM(\s*T1)?:/i.test(raw)) {
      if (/hiperintenso|realce|grasa|médula/i.test(raw)) return 'RM T1 ↑';
      if (/hipointenso|líquido|bilis|luz|vacío/i.test(raw)) return 'RM T1 ↓';
      return 'RM T1 Iso';
    }
    const compact = raw
      .split('(')[0]
      .split('/')[0]
      .replace(/\bsimple\b/gi, '')
      .trim();
    return compact || 'TAC';
  }

  function renderOrganList(state) {
    const query = (organSearch.value || '').trim().toLowerCase();
    const regionComps = activeRegionCfg().compartments;
    const compOrgans = getRegionOrgansByCompartment(currentRegion, state.compartment);
    const filtered = query
      ? compOrgans.filter(
          (o) =>
            o.name.toLowerCase().includes(query) ||
            o.latin.toLowerCase().includes(query) ||
            (regionComps[o.compartment]?.name || '').toLowerCase().includes(query)
        )
      : compOrgans;

    organListCount.textContent = String(filtered.length);
    const overrideCount = state.mode === 'explore' ? organVisibilityOverrides.size : 0;
    if (btnRestoreAllList) {
      btnRestoreAllList.classList.toggle('hidden', overrideCount === 0);
      btnRestoreAllList.textContent = `Restaurar (${overrideCount})`;
    }
    const discoveredSet = new Set(state.discoveredIds);
    const masteredSet = new Set(state.masteredIds);

    organList.innerHTML = '';
    for (const organ of filtered) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'organ-item';
      item.dataset.organId = organ.id;
      item.title = `${organ.name} (${organ.latin})`;
      if (state.selectedOrganId === organ.id) {
        item.classList.add('selected');
      }
      const visOverride = state.mode === 'explore' ? organVisibilityOverrides.get(organ.id) : null;
      if (visOverride === 'hidden') {
        item.classList.add('vis-hidden');
      } else if (visOverride === 'ghost') {
        item.classList.add('vis-ghost');
      }

      const leftWrap = document.createElement('span');
      leftWrap.className = 'organ-item-left';

      const swatch = document.createElement('span');
      swatch.className = 'organ-swatch';
      swatch.style.background = organ.colorHex || '#22d3ee';

      const textWrap = document.createElement('span');
      textWrap.className = 'organ-item-text';
      const nameEl = document.createElement('span');
      nameEl.className = 'organ-item-name';
      nameEl.textContent = organ.name;
      const latinEl = document.createElement('span');
      latinEl.className = 'organ-item-latin';
      latinEl.textContent = organ.latin;
      textWrap.appendChild(nameEl);
      textWrap.appendChild(latinEl);

      leftWrap.appendChild(swatch);
      leftWrap.appendChild(textWrap);

      const statusEl = document.createElement('span');
      statusEl.className = 'organ-item-status';
      if (visOverride === 'hidden') {
        statusEl.classList.add('vis-hidden');
        statusEl.textContent = 'Extraído';
      } else if (visOverride === 'ghost') {
        statusEl.classList.add('vis-ghost');
        statusEl.textContent = 'Transp.';
      } else if (masteredSet.has(organ.id)) {
        statusEl.classList.add('mastered');
        statusEl.textContent = 'Dominado';
      } else if (discoveredSet.has(organ.id)) {
        statusEl.classList.add('discovered');
        statusEl.textContent = 'Visto';
      } else {
        statusEl.textContent = formatOrganListBadge(organ);
        statusEl.title = organ.huTypical || '';
      }

      item.appendChild(leftWrap);
      item.appendChild(statusEl);
      item.addEventListener('click', () => {
        sound.unlock();
        selectOrgan(organ.id);
      });

      organList.appendChild(item);
    }
  }

  function renderExploreCard(state) {
    const organ = state.selectedOrgan;
    if (!organ) {
      exploreEmpty.classList.remove('hidden');
      exploreDetail.classList.add('hidden');
      return;
    }

    exploreEmpty.classList.add('hidden');
    exploreDetail.classList.remove('hidden');

    const cfg = activeRegionCfg();
    const compInfo = cfg.compartments[organ.compartment];
    detailName.textContent = organ.name;
    detailLatin.textContent = organ.latin;
    detailCompartment.textContent = compInfo ? compInfo.name : organ.compartment;
    detailHU.textContent = `${cfg.detailIntensityPrefix || 'UH'}: ${organ.huTypical || 'Variable'}`;
    detailDifficulty.textContent = `Nivel: ${DIFFICULTY_LABELS[organ.difficulty] || organ.difficulty}`;
    detailDesc.textContent = organ.description;
    detailLandmarks.textContent = organ.ctLandmarks;
    detailPearl.textContent = `Perla clínica: ${organ.clinicalPearl}`;

    const visOverride = organVisibilityOverrides.get(organ.id) || 'normal';
    if (btnExtractOrgan) {
      const isHidden = visOverride === 'hidden';
      btnExtractOrgan.classList.toggle('active', isHidden);
      btnExtractOrgan.textContent = isHidden ? 'Restaurar órgano' : 'Extraer órgano';
    }
    if (btnGhostOrgan) {
      const isGhost = visOverride === 'ghost';
      btnGhostOrgan.classList.toggle('active', isGhost);
      btnGhostOrgan.textContent = isGhost ? 'Hacer sólido' : 'Transparente';
    }
    if (btnRestoreOrgans) {
      const count = organVisibilityOverrides.size;
      btnRestoreOrgans.classList.toggle('hidden', count === 0);
      btnRestoreOrgans.textContent = `Restaurar todos (${count})`;
    }
  }

  function formatTimerClock(seconds) {
    const total = Math.max(0, Math.ceil(Number(seconds) || 0));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function updateTimerUI(state) {
    if (!state) return;

    const duration = Math.max(1, Number(state.timerDuration) || 60);
    let timerVisualState = 'off';
    if (state.timedMode) {
      if (state.timerExpired) {
        timerVisualState = 'expired';
      } else if (state.roundCompleted) {
        timerVisualState = 'done';
      } else if (state.timerPaused) {
        timerVisualState = 'paused';
      } else if (state.timeRemaining <= 5) {
        timerVisualState = 'critical';
      } else if (state.timeRemaining <= 15) {
        timerVisualState = 'warning';
      } else {
        timerVisualState = 'running';
      }
    }

    if (timedToggle) {
      timedToggle.setAttribute('aria-checked', state.timedMode ? 'true' : 'false');
    }

    if (timerModule) {
      timerModule.dataset.state = timerVisualState;
    }

    timerDurationBtns.forEach((btn) => {
      const btnDuration = Number(btn.dataset.timerDuration);
      btn.classList.toggle('active', btnDuration === duration);
    });

    const displayedSeconds = state.timedMode ? state.timeRemaining : duration;
    const formattedClock = formatTimerClock(displayedSeconds);

    if (timerPill) {
      timerPill.classList.remove('hidden');
      timerPill.textContent = `${state.timerPaused ? '⏸' : '⏱'} ${formattedClock}`;
    }

    if (timerStatusBadge) {
      const statusMap = {
        off: 'Desactivado',
        expired: 'Agotado',
        done: 'Completada',
        paused: 'Pausado',
        critical: '¡Últimos seg!',
        warning: 'Poco tiempo',
        running: 'En curso',
      };
      timerStatusBadge.textContent = statusMap[timerVisualState] || 'En curso';
    }

    if (timerBarFill) {
      const ratio = state.timedMode
        ? Math.max(0, Math.min(1, Number(state.timeRemaining || 0) / duration))
        : 1;
      timerBarFill.style.width = `${Math.round(ratio * 1000) / 10}%`;
    }

    if (btnTimerPause) {
      const pauseDisabled = !state.timedMode || state.roundCompleted || state.timerExpired;
      btnTimerPause.disabled = pauseDisabled;
      btnTimerPause.textContent = state.timerPaused ? 'Reanudar' : 'Pausar';
      btnTimerPause.classList.toggle('active', Boolean(state.timerPaused));
    }

    if (btnTimerReset) {
      btnTimerReset.disabled = !state.timedMode && !state.roundCompleted;
    }

    if (ctFloatingTimer) {
      const showFloating = Boolean(state.timedMode && state.mode !== 'explore');
      ctFloatingTimer.classList.toggle('hidden', !showFloating);
      ctFloatingTimer.dataset.state = timerVisualState;
      ctFloatingTimer.textContent = `${state.timerPaused ? '⏸' : '⏱'} ${formatTimerClock(state.timeRemaining)}`;
    }
  }

  function renderChallengeCard(state) {
    statScore.textContent = String(state.score);
    statStreak.textContent = String(state.streak);
    statAccuracy.textContent = `${state.accuracy}%`;
    difficultyFilter.value = String(state.maxDifficulty);
    updateTimerUI(state);

    const total = state.totalQuestions;
    const done = state.completedCount;
    const currentQuestion = Math.min((state.deckIndex || 0) + 1, total);
    roundProgressText.textContent = `${done}/${total}`;

    if (state.roundCompleted) {
      targetPromptLabel.textContent = state.timerExpired ? 'Tiempo agotado' : 'Ronda completada';
      targetOrganName.textContent = `${done} de ${total} estructuras acertadas`;
      targetOrganMeta.textContent = `Puntuación: ${state.score} pts · Mejor racha: ${state.bestStreak}`;
    } else if (state.targetOrgan) {
      targetPromptLabel.textContent =
        state.mode === 'assembly'
          ? `Correlaciona en 3D (${currentQuestion}/${total})`
          : `Localiza en TAC / 3D (${currentQuestion}/${total})`;
      targetOrganName.textContent = state.targetOrgan.name;
      const compName =
        activeRegionCfg().compartments[state.targetOrgan.compartment]?.name ||
        state.targetOrgan.compartment;
      targetOrganMeta.textContent = state.hintText
        ? `Pista: ${state.hintText}`
        : `Compartimento: ${compName} · ${state.targetOrgan.latin}`;
    } else {
      targetPromptLabel.textContent = 'Sin objetivos';
      targetOrganName.textContent = 'Ajusta los filtros';
      targetOrganMeta.textContent = '';
    }

    const disableChallengeActions = state.roundCompleted || !state.targetOrgan;
    if (btnHint) btnHint.disabled = disableChallengeActions;
    if (btnSkipTarget) btnSkipTarget.disabled = disableChallengeActions;

    if (feedbackState.text) {
      feedbackBanner.textContent = feedbackState.text;
      feedbackBanner.className = `feedback-banner visible ${feedbackState.kind}`;
    } else {
      feedbackBanner.className = 'feedback-banner';
      feedbackBanner.textContent = '';
    }
  }

  function syncUI() {
    const state = engine.getState();

    modeTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.mode === state.mode);
    });

    layoutTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.layout === layoutMode);
    });

    compartmentFilter.value = state.compartment;
    windowBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.window === currentWindowKey);
    });
    overlayBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.overlay === activeOverlayMode);
    });
    if (btnCtSharpen) {
      const sharp = typeof ctViewer.getSharpen === 'function' ? ctViewer.getSharpen() : true;
      btnCtSharpen.classList.toggle('active', sharp);
      btnCtSharpen.setAttribute('aria-pressed', sharp ? 'true' : 'false');
    }

    const ctZoom = typeof ctViewer.getZoom === 'function' ? ctViewer.getZoom() : 1;
    if (btnCtZoomReset) {
      btnCtZoomReset.textContent = `${Math.round(ctZoom * 100)}%`;
      btnCtZoomReset.classList.toggle('active', ctZoom > 1.001);
    }
    if (btnCtZoomOut) {
      btnCtZoomOut.disabled = ctZoom <= 1.001;
    }
    if (btnCtZoomIn) {
      btnCtZoomIn.disabled = ctZoom >= 2.999;
    }
    if (ctCanvas) {
      ctCanvas.style.cursor = ctZoom > 1.001 ? 'grab' : 'crosshair';
    }

    btnExplode.classList.toggle('active', exploded);
    btnSkeletonRef.classList.toggle('active', skeletonRefVisible);
    btnSlicePlane.classList.toggle('active', slicePlaneVisible);

    const preset = studio.getPreset();
    btnPreset.textContent = `Preset (T): ${PRESET_SHORT_LABELS[preset.id] || preset.label}`;

    const camState = studio.getCameraState();
    btnView.textContent = `Vista (C): ${VIEW_LABELS[camState.viewMode] || camState.viewMode}`;

    const muted = sound.isMuted();
    btnSound.classList.toggle('active', !muted);
    btnSound.textContent = muted ? 'Silencio (M)' : 'Sonido (M)';

    if (btnLiteMode) {
      btnLiteMode.classList.toggle('active', liteMode);
      btnLiteMode.textContent = liteMode ? 'Modo ligero (L): ON' : 'Modo ligero (L)';
      btnLiteMode.setAttribute('aria-pressed', liteMode ? 'true' : 'false');
    }

    if (btnFullscreen) {
      const fs = isFullscreen();
      btnFullscreen.classList.toggle('active', fs);
      btnFullscreen.textContent = fs ? 'Salir pantalla (F)' : 'Pantalla (F)';
      btnFullscreen.setAttribute('aria-pressed', fs ? 'true' : 'false');
    }

    updateTimerUI(state);

    if (state.mode === 'explore') {
      panelHeaderTitle.textContent = 'Ficha Radiológica';
      exploreCard.classList.remove('hidden');
      challengeCard.classList.add('hidden');
      organListSection.classList.remove('hidden');
      roundProgressText.textContent = '';
      renderExploreCard(state);
      renderOrganList(state);
    } else {
      const cfgMod = activeRegionCfg().modality;
      const quizTitle =
        cfgMod === 'xray' ? 'Desafío RX' : cfgMod === 'mri' ? 'Desafío RM' : 'Desafío TAC';
      panelHeaderTitle.textContent = state.mode === 'assembly' ? 'Correlación 3D' : quizTitle;
      exploreCard.classList.add('hidden');
      challengeCard.classList.remove('hidden');
      organListSection.classList.add('hidden');
      renderChallengeCard(state);
    }

    const { discoveredCount, masteredCount, totalCount, percentMastered } = state.mastery;
    masteryLabel.textContent = `Dominio: ${discoveredCount}/${totalCount} descubiertos · ${masteredCount}/${totalCount} dominados`;
    masteryBar.style.width = `${percentMastered}%`;
  }

  function syncAll() {
    const state = engine.getState();
    syncOrgansState(state);
    syncUI();
  }

  function focusOrgan(organId) {
    const organ = getRegionOrganById(currentRegion, organId);
    if (!organ) return;
    if (typeof organs.getOrganFocus === 'function') {
      const liveFocus = organs.getOrganFocus(organ.id);
      if (liveFocus && Array.isArray(liveFocus.focusPoint)) {
        const dist = Math.max(0.75, Math.min(2.2, (liveFocus.radius || 0.2) * 3.8));
        const offset =
          Array.isArray(organ.cameraOffset) && organ.cameraOffset.length === 3
            ? organ.cameraOffset
            : [dist * 0.25, dist * 0.14, dist];
        studio.focusOn(liveFocus.focusPoint, offset);
      }
    }
    if (typeof ctViewer.jumpToOrgan === 'function') {
      ctViewer.jumpToOrgan(organ.id);
      syncSlicePlane();
    }
  }

  function jumpCTToTarget(state) {
    if (state.targetOrganId && typeof ctViewer.jumpToOrgan === 'function') {
      ctViewer.jumpToOrgan(state.targetOrganId);
      syncSlicePlane();
    }
  }

  function processOrganClick(organId) {
    const result = engine.handleOrganClick(organId);

    if (result.outcome === 'inspected') {
      sound.playSelect();
      clearFeedback();
      if (result.organ) {
        focusOrgan(result.organ.id);
      }
    } else if (result.outcome === 'correct') {
      wrongHighlightId = null;
      sound.playCorrect(result.state.streak);
      setFeedback(
        'correct',
        `¡Correcto! ${result.organ?.name || organId} (+${result.pointsDelta} pts · Racha ${result.state.streak})`
      );
      jumpCTToTarget(result.state);
    } else if (result.outcome === 'completed') {
      wrongHighlightId = null;
      if (result.pointsDelta > 0) {
        sound.playVictory();
        setFeedback(
          'correct',
          `¡Completado! ${result.organ?.name || ''} (+${result.pointsDelta} pts). Puntuación final: ${result.state.score} pts.`
        );
      } else if (result.state.timerExpired) {
        setFeedback('wrong', 'El tiempo ha expirado. Pulsa "Nueva ronda" para reintentar.');
      } else {
        setFeedback('info', 'La ronda ya ha finalizado. Pulsa "Nueva ronda" para jugar otra vez.');
      }
    } else if (result.outcome === 'wrong') {
      sound.playWrong();
      flashWrongOrgan(organId);
      setFeedback(
        'wrong',
        `Incorrecto: seleccionaste ${result.organ?.name || organId}. Busca ${result.targetOrgan?.name || ''}.`
      );
    } else if (result.outcome === 'already_placed') {
      sound.playToggle();
      setFeedback('info', `${result.organ?.name || organId} ya estaba correlacionado.`);
    }

    syncAll();
    return result;
  }

  function selectOrgan(organId) {
    clearHover();
    if (engine.getState().mode !== 'explore') {
      setMode('explore');
    }
    return processOrganClick(organId);
  }

  function setOverlayMode(mode) {
    if (mode !== 'off' && mode !== 'contour' && mode !== 'fill') return activeOverlayMode;
    activeOverlayMode = mode;
    if (engine.getState().mode === 'explore') {
      exploreOverlayMode = mode;
    }
    ctViewer.setOverlayMode(mode);
    syncSlicePlane();
    syncUI();
    return mode;
  }

  function setMode(mode) {
    if (mode !== 'explore' && mode !== 'quiz' && mode !== 'assembly') return engine.getState();
    sound.playToggle();
    clearHover();
    clearFeedback();
    wrongHighlightId = null;
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const state = engine.setMode(mode);

    if (mode === 'quiz') {
      activeOverlayMode = 'off';
      ctViewer.setOverlayMode('off');
      studio.resetView('front');
      jumpCTToTarget(state);
    } else if (mode === 'assembly') {
      activeOverlayMode = 'off';
      ctViewer.setOverlayMode('off');
      studio.resetView('front');
      jumpCTToTarget(state);
    } else {
      activeOverlayMode = exploreOverlayMode;
      ctViewer.setOverlayMode(exploreOverlayMode);
    }

    syncAll();
    return engine.getState();
  }

  function setLayout(nextLayout) {
    if (nextLayout !== 'split' && nextLayout !== 'ct' && nextLayout !== '3d') return layoutMode;
    layoutMode = nextLayout;
    appShell.dataset.layout = layoutMode;
    clearHover({ refreshHighlights: true });
    sound.playToggle();
    window.requestAnimationFrame(() => {
      studio.resize();
      ctViewer.render();
      syncSlicePlane();
      studio.requestRender();
    });
    syncUI();
    return layoutMode;
  }

  function setPlane(plane) {
    ctViewer.setPlane(plane);
    syncSlicePlane();
    return ctViewer.getPlane();
  }

  function setSlice(index) {
    ctViewer.setSliceIndex(Number(index));
    syncSlicePlane();
    return ctViewer.getSliceInfo();
  }

  function setWindow(windowKey) {
    const cfg = activeRegionCfg();
    const regionWindows = cfg.windows;
    if (!regionWindows[windowKey]) return currentWindowKey;
    currentWindowKey = windowKey;
    const { ww, wl } = getWindowConfig(currentRegion, windowKey);
    if (cfg.modality === 'xray' && regionWindows[windowKey].xrayPreset && typeof ctViewer.setXrayPreset === 'function') {
      ctViewer.setXrayPreset(regionWindows[windowKey].xrayPreset);
    }
    ctViewer.setWindow(ww, wl);
    syncSlicePlane();
    syncUI();
    return currentWindowKey;
  }

  function cyclePreset() {
    const preset = studio.cyclePreset();
    organs.setVisualPreset(preset.id);
    studio.requestRender();
    sound.playToggle();
    syncUI();
    return preset;
  }

  function toggleExplode() {
    exploded = !exploded;
    organs.setExploded(exploded ? 1 : 0);
    clearHover({ refreshHighlights: true });
    studio.requestRender();
    sound.playToggle();
    syncUI();
    return exploded;
  }

  function toggleSkeletonRef() {
    skeletonRefVisible = !skeletonRefVisible;
    if (typeof organs.setSkeletonRefVisible === 'function') {
      organs.setSkeletonRefVisible(skeletonRefVisible);
    }
    studio.requestRender();
    sound.playToggle();
    syncUI();
    return skeletonRefVisible;
  }

  function toggleSlicePlane() {
    slicePlaneVisible = !slicePlaneVisible;
    syncSlicePlane();
    sound.playToggle();
    syncUI();
    return slicePlaneVisible;
  }

  function setView(viewMode) {
    const next = studio.resetView(viewMode);
    clearHover({ refreshHighlights: true });
    sound.playToggle();
    syncUI();
    return next;
  }

  function cycleView() {
    const next = studio.cycleView();
    clearHover({ refreshHighlights: true });
    sound.playToggle();
    syncUI();
    return next;
  }

  function triggerHint() {
    const state = engine.getState();
    if (state.mode === 'explore' || state.roundCompleted) return null;
    const hint = engine.useHint();
    sound.playSelect();
    if (hint.organ) {
      setFeedback('info', `Pista: ${hint.clue}`);
      focusOrgan(hint.organ.id);
    }
    syncAll();
    return hint;
  }

  function toggleMute() {
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    if (!nextMuted) {
      sound.unlock();
      sound.playToggle();
    }
    syncUI();
    return nextMuted;
  }

  function setLiteMode(enabled, { persist = true } = {}) {
    liteMode = Boolean(enabled);
    appShell.dataset.perf = liteMode ? 'lite' : 'full';
    if (typeof studio.setLiteMode === 'function') {
      studio.setLiteMode(liteMode);
    }
    if (typeof organs.setLiteMode === 'function') {
      organs.setLiteMode(liteMode);
    }
    if (persist) {
      persistLiteMode(storage, liteMode);
    }
    cancelPendingHoverRaycast();
    studio.requestRender();
    syncUI();
    return liteMode;
  }

  function toggleLiteMode() {
    const next = setLiteMode(!liteMode);
    sound.playToggle();
    return next;
  }

  function isFullscreen() {
    return Boolean(
      document.fullscreenElement || document.webkitFullscreenElement
    );
  }

  async function toggleFullscreen() {
    sound.playToggle();
    try {
      if (isFullscreen()) {
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exitFn === 'function') {
          await exitFn.call(document);
        }
      } else {
        const target = document.documentElement;
        const reqFn = target?.requestFullscreen || target?.webkitRequestFullscreen;
        if (typeof reqFn === 'function') {
          await reqFn.call(target);
        }
      }
    } catch {
      // Ignore fullscreen permission / gesture errors
    }
    syncUI();
    return isFullscreen();
  }

  function triggerSkip() {
    const res = engine.skipTarget();
    if (res.outcome === 'ignored') return res;

    wrongHighlightId = null;
    sound.playToggle();

    if (res.outcome === 'completed') {
      setFeedback(
        'info',
        `Última estructura saltada (${res.skippedOrgan?.name || ''}). Ronda finalizada: ${res.state.completedCount}/${res.state.totalQuestions} aciertos · ${res.state.score} pts.`
      );
    } else {
      setFeedback(
        'info',
        `Saltado: ${res.skippedOrgan?.name || ''}. Siguiente estructura: ${res.nextOrgan?.name || ''}.`
      );
      jumpCTToTarget(res.state);
    }

    syncAll();
    return res;
  }

  let caseLoadToken = 0;
  let activeLoadController = null;

  async function loadCase(caseId, { regionId = currentRegion, nextWindowKey = null } = {}) {
    const regionCases = getCasesForRegion(regionId);
    const regionCfg = getRegionConfig(regionId);
    const entry = regionCases.find((c) => c.id === caseId);
    if (!entry) return null;

    const token = ++caseLoadToken;
    if (activeLoadController) {
      try {
        activeLoadController.abort();
      } catch {
        // Ignore abort errors
      }
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeLoadController = controller;
    const signal = controller ? controller.signal : undefined;

    isLoadingCase = true;
    if (loadingBadgeText) {
      loadingBadgeText.textContent = `Cargando ${entry.label}...`;
    }
    if (loadingBadge) {
      loadingBadge.classList.remove('hidden');
    }
    if (caseSelect) caseSelect.disabled = true;
    if (btnNextCase) btnNextCase.disabled = true;
    regionTabs.forEach((tab) => {
      tab.disabled = true;
    });

    const isRegionSwitch = regionId !== currentRegion;
    const targetWindowKey =
      nextWindowKey && regionCfg.windows[nextWindowKey]
        ? nextWindowKey
        : isRegionSwitch
          ? regionCfg.defaultWindow || Object.keys(regionCfg.windows)[0]
          : currentWindowKey;
    const { ww, wl } = getWindowConfig(regionId, targetWindowKey);
    const targetOverlayMode = isRegionSwitch
      ? engine.getState().mode !== 'explore'
        ? 'off'
        : exploreOverlayMode
      : activeOverlayMode;

    try {
      const metaResp = await fetch(entry.metaUrl, signal ? { signal } : undefined);
      if (!metaResp.ok) {
        throw new Error(`No se pudo cargar ${entry.metaUrl} (HTTP ${metaResp.status})`);
      }
      const nextMeta = await metaResp.json();

      if (token !== caseLoadToken || signal?.aborted) {
        return null;
      }

      const [nextOrgans, volumeResult] = await Promise.all([
        loadAbdomenOrgans({
          glbUrl: entry.glbUrl,
          meta: nextMeta,
          organsList: regionCfg.organs,
          compartments: regionCfg.compartments,
        }),
        ctViewer.loadVolume({
          ctUrl: entry.ctUrl,
          labelUrl: entry.labelUrl,
          meta: nextMeta,
          organsList: regionCfg.organs,
          ww,
          wl,
          overlayMode: targetOverlayMode,
          plane:
            isRegionSwitch && regionCfg.modality !== 'xray'
              ? regionCfg.defaultPlane || 'axial'
              : null,
          viewerMode: regionCfg.modality === 'xray' ? 'xray' : 'slice',
          xrayAngleDeg:
            isRegionSwitch && regionCfg.modality === 'xray'
              ? Number.isFinite(regionCfg.defaultAngle)
                ? regionCfg.defaultAngle
                : 0
              : null,
          xrayTiltDeg:
            isRegionSwitch && regionCfg.modality === 'xray'
              ? Number.isFinite(regionCfg.defaultTilt)
                ? regionCfg.defaultTilt
                : 0
              : null,
          xrayPresetKey:
            regionCfg.modality === 'xray'
              ? regionCfg.windows?.[targetWindowKey]?.xrayPreset || 'rx_standard'
              : null,
          xrayFrontalLabel:
            regionCfg.modality === 'xray' ? regionCfg.frontalLabel || 'PA' : null,
          signal,
        }),
      ]);

      if (token !== caseLoadToken || !volumeResult) {
        if (nextOrgans && typeof nextOrgans.dispose === 'function') {
          nextOrgans.dispose();
        }
        return null;
      }

      if (wrongTimerId !== null) {
        window.clearTimeout(wrongTimerId);
        wrongTimerId = null;
      }
      lastCtClickOverlap = null;

      if (isRegionSwitch) {
        currentRegion = regionId;
        engine.setRegion(regionId);
        clearFeedback();
        wrongHighlightId = null;
        wasTimerExpired = false;
        lastUrgentSecond = null;
        lastTimerTickMs = performance.now();
        if (organSearch) {
          organSearch.value = '';
        }
        populateCasesForRegion(regionId, entry.id);
        populateCompartmentsForRegion(regionId);
        renderWindowButtonsForRegion(regionId);
        activeOverlayMode = targetOverlayMode;
      }

      const prevOrgans = organs;
      if (prevOrgans) {
        studio.scene.remove(prevOrgans.group);
        if (typeof prevOrgans.dispose === 'function') {
          prevOrgans.dispose();
        }
      }

      organs = nextOrgans;
      organVisibilityOverrides.clear();
      if (typeof organs.setLiteMode === 'function') {
        organs.setLiteMode(liteMode);
      }
      organs.setVisualPreset(studio.getPreset().id);
      organs.setExploded(exploded ? 1 : 0);
      studio.scene.add(organs.group);
      studio.resetView(studio.getCameraState().viewMode);

      currentWindowKey = targetWindowKey;
      currentCaseId = entry.id;
      currentCaseEntry = entry;
      if (caseSelect) {
        caseSelect.value = currentCaseId;
      }
      syncRegionBranding();

      clearHover();
      wrongHighlightId = null;

      const curState = engine.getState();
      if (curState.mode !== 'explore' && curState.targetOrganId) {
        jumpCTToTarget(curState);
      } else if (curState.selectedOrganId) {
        focusOrgan(curState.selectedOrganId);
      }

      syncAll();
      studio.requestRender();
      return entry;
    } catch (err) {
      if (token !== caseLoadToken || err?.name === 'AbortError') {
        return null;
      }
      console.warn(`No se pudo cargar el caso ${entry.id}:`, err);
      if (caseSelect) {
        caseSelect.value = currentCaseId;
      }
      setFeedback('wrong', `No se pudo cargar ${entry.label}. Inténtalo de nuevo.`);
      syncUI();
      return null;
    } finally {
      if (token === caseLoadToken) {
        activeLoadController = null;
        isLoadingCase = false;
        lastTimerTickMs = performance.now();
        if (loadingBadge) {
          loadingBadge.classList.add('hidden');
        }
        if (caseSelect) caseSelect.disabled = false;
        if (btnNextCase) btnNextCase.disabled = getCasesForRegion(currentRegion).length <= 1;
        regionTabs.forEach((tab) => {
          tab.disabled = getCasesForRegion(tab.dataset.region).length === 0;
        });
      }
    }
  }

  async function setRegion(nextRegion, { preferredCaseId = null } = {}) {
    if (!VALID_REGIONS.includes(nextRegion)) return engine.getState();
    const regionCases = getCasesForRegion(nextRegion);
    if (regionCases.length === 0) return engine.getState();
    if (nextRegion === currentRegion && !preferredCaseId) return engine.getState();

    const nextCfg = getRegionConfig(nextRegion);
    const targetCase =
      (preferredCaseId && regionCases.find((c) => c.id === preferredCaseId)) ||
      regionCases.find((c) => c.id === manifestRegions[nextRegion]?.defaultCaseId) ||
      regionCases[0];
    if (!targetCase) return engine.getState();

    const targetWindowKey = nextCfg.defaultWindow || Object.keys(nextCfg.windows)[0];

    sound.playToggle();
    clearHover();
    await loadCase(targetCase.id, {
      regionId: nextRegion,
      nextWindowKey: targetWindowKey,
    });
    return engine.getState();
  }

  function nextCase() {
    if (isLoadingCase) return null;
    const cases = getCasesForRegion(currentRegion);
    if (cases.length <= 1) return null;
    const idx = cases.findIndex((c) => c.id === currentCaseId);
    const nextEntry = cases[(idx + 1) % cases.length];
    sound.playToggle();
    return loadCase(nextEntry.id);
  }

  // Event listeners: top controls & filters
  regionTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      sound.unlock();
      setRegion(tab.dataset.region);
    });
  });

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      sound.unlock();
      setMode(tab.dataset.mode);
    });
  });

  layoutTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      sound.unlock();
      setLayout(tab.dataset.layout);
    });
  });

  planeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      setPlane(tab.dataset.plane);
    });
  });

  xrayProjBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      lastCtClickOverlap = null;
      if (typeof ctViewer.setXrayProjection === 'function') {
        ctViewer.setXrayProjection(btn.dataset.xrayProj);
      }
      syncSlicePlane();
    });
  });

  if (caseSelect) {
    caseSelect.addEventListener('change', () => {
      sound.unlock();
      sound.playToggle();
      loadCase(caseSelect.value);
    });
  }

  if (btnNextCase) {
    btnNextCase.addEventListener('click', () => {
      sound.unlock();
      nextCase();
    });
  }

  compartmentFilter.addEventListener('change', () => {
    sound.unlock();
    clearFeedback();
    wrongHighlightId = null;
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const state = engine.setCompartment(compartmentFilter.value);
    if (state.mode !== 'explore') {
      jumpCTToTarget(state);
    }
    syncAll();
  });

  difficultyFilter.addEventListener('change', () => {
    sound.unlock();
    clearFeedback();
    wrongHighlightId = null;
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const state = engine.setDifficulty(Number(difficultyFilter.value));
    if (state.mode !== 'explore') {
      jumpCTToTarget(state);
    }
    syncAll();
  });

  timedToggle.addEventListener('click', () => {
    sound.unlock();
    sound.playToggle();
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const prevState = engine.getState();
    const enableTimed = !prevState.timedMode;
    const nextState = engine.setTimedMode(enableTimed);
    if (enableTimed && prevState.roundCompleted && nextState.mode !== 'explore') {
      clearFeedback();
      wrongHighlightId = null;
      jumpCTToTarget(nextState);
      syncAll();
    } else {
      syncUI();
    }
  });

  timerDurationBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      wasTimerExpired = false;
      lastUrgentSecond = null;
      lastTimerTickMs = performance.now();
      const prevCompleted = engine.getState().roundCompleted;
      const durationSeconds = Number(btn.dataset.timerDuration);
      const nextState = engine.setTimerDuration(durationSeconds, { autoEnable: true });
      if (prevCompleted && nextState.mode !== 'explore') {
        clearFeedback();
        wrongHighlightId = null;
        jumpCTToTarget(nextState);
        syncAll();
      } else {
        syncUI();
      }
    });
  });

  if (btnTimerPause) {
    btnTimerPause.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      lastTimerTickMs = performance.now();
      engine.toggleTimerPaused();
      syncUI();
    });
  }

  if (btnTimerReset) {
    btnTimerReset.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      wasTimerExpired = false;
      lastUrgentSecond = null;
      lastTimerTickMs = performance.now();
      const prevCompleted = engine.getState().roundCompleted;
      const nextState = engine.resetTimer();
      if (prevCompleted && nextState.mode !== 'explore') {
        clearFeedback();
        wrongHighlightId = null;
        jumpCTToTarget(nextState);
        syncAll();
      } else {
        syncUI();
      }
    });
  }

  btnExplode.addEventListener('click', () => {
    sound.unlock();
    toggleExplode();
  });

  btnSkeletonRef.addEventListener('click', () => {
    sound.unlock();
    toggleSkeletonRef();
  });

  btnSlicePlane.addEventListener('click', () => {
    sound.unlock();
    toggleSlicePlane();
  });

  btnPreset.addEventListener('click', () => {
    sound.unlock();
    cyclePreset();
  });

  btnView.addEventListener('click', () => {
    sound.unlock();
    cycleView();
  });

  btnSound.addEventListener('click', () => {
    toggleMute();
  });

  if (btnLiteMode) {
    btnLiteMode.addEventListener('click', () => {
      sound.unlock();
      toggleLiteMode();
    });
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', () => {
      sound.unlock();
      toggleFullscreen();
    });
  }

  const onFullscreenChange = () => {
    syncUI();
    window.requestAnimationFrame(() => {
      studio.resize();
      ctViewer.render();
      syncSlicePlane();
      studio.requestRender();
    });
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  sliceSlider.addEventListener('input', () => {
    sound.unlock();
    setSlice(Number(sliceSlider.value));
  });

  btnSlicePrev.addEventListener('click', () => {
    sound.unlock();
    ctViewer.stepSlice(-1);
    syncSlicePlane();
  });

  btnSliceNext.addEventListener('click', () => {
    sound.unlock();
    ctViewer.stepSlice(1);
    syncSlicePlane();
  });

  if (xrayTiltSlider) {
    xrayTiltSlider.addEventListener('input', () => {
      sound.unlock();
      lastCtClickOverlap = null;
      if (typeof ctViewer.setXrayTilt === 'function') {
        ctViewer.setXrayTilt(Number(xrayTiltSlider.value) * 5);
      }
      syncSlicePlane();
    });
  }

  if (btnXrayTiltPrev) {
    btnXrayTiltPrev.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      lastCtClickOverlap = null;
      if (typeof ctViewer.stepXrayTilt === 'function') {
        ctViewer.stepXrayTilt(-5);
      }
      syncSlicePlane();
    });
  }

  if (btnXrayTiltNext) {
    btnXrayTiltNext.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      lastCtClickOverlap = null;
      if (typeof ctViewer.stepXrayTilt === 'function') {
        ctViewer.stepXrayTilt(5);
      }
      syncSlicePlane();
    });
  }

  overlayBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      setOverlayMode(btn.dataset.overlay);
    });
  });

  if (btnCtSharpen) {
    btnCtSharpen.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      const nextSharp =
        typeof ctViewer.getSharpen === 'function' ? !ctViewer.getSharpen() : false;
      if (typeof ctViewer.setSharpen === 'function') {
        ctViewer.setSharpen(nextSharp);
      }
      syncSlicePlane();
      syncUI();
    });
  }

  if (btnCtZoomOut) {
    btnCtZoomOut.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      if (typeof ctViewer.stepZoom === 'function') ctViewer.stepZoom(-0.25);
      syncUI();
    });
  }

  if (btnCtZoomReset) {
    btnCtZoomReset.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      if (typeof ctViewer.resetZoom === 'function') ctViewer.resetZoom();
      syncUI();
    });
  }

  if (btnCtZoomIn) {
    btnCtZoomIn.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      if (typeof ctViewer.stepZoom === 'function') ctViewer.stepZoom(0.25);
      syncUI();
    });
  }

  btnHint.addEventListener('click', () => {
    sound.unlock();
    triggerHint();
  });

  if (btnSkipTarget) {
    btnSkipTarget.addEventListener('click', () => {
      sound.unlock();
      triggerSkip();
    });
  }

  btnRestartRound.addEventListener('click', () => {
    sound.unlock();
    sound.playToggle();
    clearFeedback();
    wrongHighlightId = null;
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const curMode = engine.getState().mode;
    const state = curMode === 'assembly' ? engine.startAssembly() : engine.startQuiz();
    jumpCTToTarget(state);
    syncAll();
  });

  btnFocusOrgan.addEventListener('click', () => {
    sound.unlock();
    const organ = engine.getState().selectedOrgan;
    if (organ) focusOrgan(organ.id);
  });

  if (btnExtractOrgan) {
    btnExtractOrgan.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      const organ = engine.getState().selectedOrgan;
      if (organ) toggleOrganVisibilityOverride(organ.id, 'hidden');
    });
  }

  if (btnGhostOrgan) {
    btnGhostOrgan.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      const organ = engine.getState().selectedOrgan;
      if (organ) toggleOrganVisibilityOverride(organ.id, 'ghost');
    });
  }

  if (btnRestoreOrgans) {
    btnRestoreOrgans.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      restoreAllOrganVisibility();
    });
  }

  if (btnRestoreAllList) {
    btnRestoreAllList.addEventListener('click', () => {
      sound.unlock();
      sound.playToggle();
      restoreAllOrganVisibility();
    });
  }

  btnResetProgress.addEventListener('click', () => {
    sound.unlock();
    sound.playToggle();
    clearFeedback();
    wrongHighlightId = null;
    wasTimerExpired = false;
    lastUrgentSecond = null;
    lastTimerTickMs = performance.now();
    const state = engine.resetProgress();
    if (state.mode !== 'explore') {
      jumpCTToTarget(state);
    }
    syncAll();
  });

  organSearch.addEventListener('input', () => {
    renderOrganList(engine.getState());
  });

  function setPanelCollapsed(collapsed) {
    sidePanel.classList.toggle('collapsed', collapsed);
    btnExpandPanel.classList.toggle('visible', collapsed);
    window.requestAnimationFrame(() => {
      studio.resize();
      ctViewer.render();
      studio.requestRender();
    });
  }

  btnCollapsePanel.addEventListener('click', () => setPanelCollapsed(true));
  btnExpandPanel.addEventListener('click', () => setPanelCollapsed(false));

  // 2D CT Canvas interactions
  let ctPanState = null;
  let suppressCtClick = false;

  ctCanvas.addEventListener('pointerdown', (e) => {
    suppressCtClick = false;
    const z = typeof ctViewer.getZoom === 'function' ? ctViewer.getZoom() : 1;
    if (e.button === 0 && z > 1.001) {
      ctPanState = {
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    } else {
      ctPanState = null;
    }
  });

  ctCanvas.addEventListener('pointermove', (e) => {
    if (ctPanState) {
      if ((e.buttons & 1) === 0) {
        ctPanState = null;
      } else {
        const dx = e.clientX - ctPanState.lastX;
        const dy = e.clientY - ctPanState.lastY;
        ctPanState.lastX = e.clientX;
        ctPanState.lastY = e.clientY;
        if (!ctPanState.moved && Math.hypot(e.clientX - ctPanState.startX, e.clientY - ctPanState.startY) >= 5) {
          ctPanState.moved = true;
          suppressCtClick = true;
        }
        if (ctPanState.moved) {
          ctCanvas.style.cursor = 'grabbing';
          if (typeof ctViewer.panByClientDelta === 'function') {
            ctViewer.panByClientDelta(dx, dy);
          }
          return;
        }
      }
    }

    const sample = ctViewer.sampleAtClientPos(e.clientX, e.clientY);
    if (!sample || !sample.inBounds) {
      const intensityLbl = activeRegionCfg().intensityLabel || 'HU';
      ctHuReadout.textContent = `${intensityLbl}: —`;
      ctOrganReadout.textContent = 'Fuera de imagen';
      ctOrganReadout.title = '';
      if (hoveredOrganId !== null) {
        hoveredOrganId = null;
        syncHighlights();
      }
      return;
    }

    const cfg = activeRegionCfg();
    const intensityLbl = cfg.intensityLabel || 'HU';
    if (cfg.modality === 'xray') {
      ctHuReadout.textContent = `${intensityLbl}: ${
        Number.isFinite(sample.attenuationPct) ? `${Math.round(sample.attenuationPct)}%` : '—'
      }`;
    } else {
      ctHuReadout.textContent = `${intensityLbl}: ${
        Number.isFinite(sample.hu) ? Math.round(sample.hu) : '—'
      }`;
    }
    const mode = engine.getState().mode;
    const regionComps = cfg.compartments;
    const organ = sample.organId ? getRegionOrganById(currentRegion, sample.organId) : null;
    if (mode === 'explore') {
      const overlaps = Array.isArray(sample.overlappingIds) ? sample.overlappingIds : [];
      if (cfg.modality === 'xray' && organ && overlaps.length > 1) {
        ctOrganReadout.textContent = `${organ.name} (+${overlaps.length - 1} superp.)`;
        const overlapNames = overlaps
          .map((id) => getRegionOrganById(currentRegion, id)?.name || id)
          .filter(Boolean);
        ctOrganReadout.title = `Superposición RX: ${overlapNames.join(' · ')}`;
      } else {
        ctOrganReadout.textContent = organ ? organ.name : 'Parénquima / Fondo';
        ctOrganReadout.title = '';
      }
    } else {
      ctOrganReadout.textContent = organ
        ? `Compartimento: ${regionComps[organ.compartment]?.name || organ.compartment}`
        : 'Sin estructura objetivo';
      ctOrganReadout.title = '';
    }

    const nextHoverId = organ ? organ.id : null;
    if (nextHoverId !== hoveredOrganId) {
      hoveredOrganId = nextHoverId;
      syncHighlights();
    }
  });

  const endCtPan = () => {
    ctPanState = null;
    const z = typeof ctViewer.getZoom === 'function' ? ctViewer.getZoom() : 1;
    ctCanvas.style.cursor = z > 1.001 ? 'grab' : 'crosshair';
  };

  ctCanvas.addEventListener('pointerup', endCtPan);
  ctCanvas.addEventListener('pointercancel', endCtPan);
  window.addEventListener('pointerup', endCtPan);

  ctCanvas.addEventListener('pointerleave', () => {
    const cfg = activeRegionCfg();
    const intensityLbl = cfg.intensityLabel || 'HU';
    ctHuReadout.textContent = `${intensityLbl}: —`;
    ctOrganReadout.textContent =
      cfg.hoverPrompt ||
      (cfg.modality === 'mri' ? 'Pasa el cursor por la RM' : 'Pasa el cursor por el TAC');
    ctOrganReadout.title = '';
    if (hoveredOrganId !== null) {
      hoveredOrganId = null;
      syncHighlights();
    }
  });

  ctCanvas.addEventListener('click', (e) => {
    if (suppressCtClick) {
      suppressCtClick = false;
      return;
    }
    sound.unlock();
    const sample = ctViewer.sampleAtClientPos(e.clientX, e.clientY);
    if (sample && sample.organId) {
      const cfg = activeRegionCfg();
      const overlaps = Array.isArray(sample.overlappingIds) ? sample.overlappingIds : [];
      let clickedId = sample.organId;

      if (cfg.modality === 'xray' && overlaps.length > 1) {
        const curState = engine.getState();
        if (curState.mode !== 'explore') {
          if (curState.targetOrganId && overlaps.includes(curState.targetOrganId)) {
            clickedId = curState.targetOrganId;
          }
          lastCtClickOverlap = null;
        } else {
          const overlapKey = overlaps.join(',');
          const sameSpot =
            lastCtClickOverlap &&
            lastCtClickOverlap.key === overlapKey &&
            Math.hypot(e.clientX - lastCtClickOverlap.x, e.clientY - lastCtClickOverlap.y) <= 6;
          const nextIdx = sameSpot ? (lastCtClickOverlap.idx + 1) % overlaps.length : 0;
          clickedId = overlaps[nextIdx];
          lastCtClickOverlap = { x: e.clientX, y: e.clientY, key: overlapKey, idx: nextIdx };
        }
      } else {
        lastCtClickOverlap = null;
      }

      processOrganClick(clickedId);
    } else {
      lastCtClickOverlap = null;
    }
  });

  ctCanvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      sound.unlock();
      if (e.ctrlKey && typeof ctViewer.stepZoom === 'function') {
        ctViewer.stepZoom(e.deltaY < 0 ? 0.25 : -0.25);
        syncUI();
      } else if (
        e.shiftKey &&
        typeof ctViewer.getViewerMode === 'function' &&
        ctViewer.getViewerMode() === 'xray' &&
        typeof ctViewer.stepXrayTilt === 'function'
      ) {
        lastCtClickOverlap = null;
        ctViewer.stepXrayTilt(e.deltaY > 0 ? 5 : -5);
        syncSlicePlane();
      } else {
        ctViewer.stepSlice(e.deltaY > 0 ? 1 : -1);
        syncSlicePlane();
      }
    },
    { passive: false }
  );

  // 3D Raycasting & Pointer Interactions
  function raycastOrganAt(clientX, clientY) {
    if (layoutMode === 'ct') return null;
    const rect = studio.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    const visibleMeshes = organs.hitMeshes.filter((mesh) => mesh && mesh.visible);
    if (visibleMeshes.length === 0) return null;

    raycaster.setFromCamera(pointerNdc, studio.camera);
    const hits = raycaster.intersectObjects(visibleMeshes, false);

    const curState = engine.getState();
    const activeComp = curState.compartment;
    const isGhostInExplore = (oid) =>
      curState.mode === 'explore' && organVisibilityOverrides.get(oid) === 'ghost';

    if (activeComp && activeComp !== 'all') {
      for (const hit of hits) {
        const oid = hit.object?.visible && hit.object?.userData?.organId;
        if (!oid || isGhostInExplore(oid)) continue;
        const organ = getRegionOrganById(currentRegion, oid);
        if (organ && organ.compartment === activeComp) {
          return oid;
        }
      }
    }

    for (const hit of hits) {
      const oid = hit.object?.visible && hit.object?.userData?.organId;
      if (oid && !isGhostInExplore(oid)) {
        return oid;
      }
    }

    if (activeComp && activeComp !== 'all') {
      for (const hit of hits) {
        const oid = hit.object?.visible && hit.object?.userData?.organId;
        if (!oid) continue;
        const organ = getRegionOrganById(currentRegion, oid);
        if (organ && organ.compartment === activeComp) {
          return oid;
        }
      }
    }

    for (const hit of hits) {
      if (hit.object && hit.object.visible && hit.object.userData && hit.object.userData.organId) {
        return hit.object.userData.organId;
      }
    }
    return null;
  }

  function updateTooltip(organId, clientX, clientY) {
    if (!organId) {
      hoverTooltip.classList.remove('visible');
      return;
    }
    const organ = getRegionOrganById(currentRegion, organId);
    if (!organ) {
      hoverTooltip.classList.remove('visible');
      return;
    }

    const mode = engine.getState().mode;
    if (mode === 'explore') {
      tooltipName.textContent = organ.name;
      tooltipSub.textContent = `${organ.latin} · ${organ.huTypical || ''}`.trim();
    } else {
      const compName =
        activeRegionCfg().compartments[organ.compartment]?.name || organ.compartment;
      tooltipName.textContent = `Compartimento: ${compName}`;
      tooltipSub.textContent = 'Clic para seleccionar estructura';
    }

    const maxX = window.innerWidth - 230;
    const maxY = window.innerHeight - 64;
    hoverTooltip.style.left = `${Math.min(clientX, maxX)}px`;
    hoverTooltip.style.top = `${Math.min(clientY, maxY)}px`;
    hoverTooltip.classList.add('visible');
  }

  const canvasEl = studio.renderer.domElement;

  function runHoverRaycast(clientX, clientY) {
    lastHoverRaycastTime = performance.now();
    const hitId = raycastOrganAt(clientX, clientY);
    if (hitId !== hoveredOrganId) {
      hoveredOrganId = hitId;
      canvasEl.style.cursor = hoveredOrganId ? 'pointer' : 'grab';
      syncHighlights();
    }
    updateTooltip(hoveredOrganId, clientX, clientY);
  }

  canvasEl.addEventListener('pointerdown', (e) => {
    sound.unlock();
    cancelPendingHoverRaycast();
    hoverTooltip.classList.remove('visible');
    pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
  });

  canvasEl.addEventListener('pointermove', (e) => {
    if (e.buttons !== 0 || pointerDownPos !== null || layoutMode === 'ct') {
      cancelPendingHoverRaycast();
      hoverTooltip.classList.remove('visible');
      return;
    }

    pendingHoverCoords = { x: e.clientX, y: e.clientY };

    if (liteMode) {
      if (hoverDebounceTimer !== null) {
        window.clearTimeout(hoverDebounceTimer);
      }
      hoverDebounceTimer = window.setTimeout(() => {
        hoverDebounceTimer = null;
        if (!pendingHoverCoords || pointerDownPos !== null || layoutMode === 'ct') return;
        const { x, y } = pendingHoverCoords;
        pendingHoverCoords = null;
        runHoverRaycast(x, y);
      }, 110);
      return;
    }

    const elapsedSinceHover = performance.now() - lastHoverRaycastTime;
    if (elapsedSinceHover >= 55) {
      if (hoverThrottleTimer !== null) {
        window.clearTimeout(hoverThrottleTimer);
        hoverThrottleTimer = null;
      }
      if (hoverThrottleRaf === null) {
        hoverThrottleRaf = window.requestAnimationFrame(() => {
          hoverThrottleRaf = null;
          if (!pendingHoverCoords || pointerDownPos !== null || layoutMode === 'ct') return;
          const { x, y } = pendingHoverCoords;
          pendingHoverCoords = null;
          runHoverRaycast(x, y);
        });
      }
    } else if (hoverThrottleTimer === null) {
      hoverThrottleTimer = window.setTimeout(() => {
        hoverThrottleTimer = null;
        if (!pendingHoverCoords || pointerDownPos !== null || layoutMode === 'ct') return;
        const { x, y } = pendingHoverCoords;
        pendingHoverCoords = null;
        runHoverRaycast(x, y);
      }, Math.max(10, 55 - elapsedSinceHover));
    }
  });

  canvasEl.addEventListener('pointerleave', () => {
    cancelPendingHoverRaycast();
    clearHover({ refreshHighlights: true });
  });

  canvasEl.addEventListener('pointercancel', () => {
    pointerDownPos = null;
    cancelPendingHoverRaycast();
    hoverTooltip.classList.remove('visible');
  });

  canvasEl.addEventListener('pointerup', (e) => {
    cancelPendingHoverRaycast();
    if (!pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    const wasPrimary = pointerDownPos.button === 0 && e.button === 0;
    pointerDownPos = null;

    if (wasPrimary && dist < 6) {
      const clickedId = raycastOrganAt(e.clientX, e.clientY);
      if (clickedId) {
        processOrganClick(clickedId);
      }
    }
  });

  // Keyboard shortcuts
  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  window.addEventListener('keydown', (e) => {
    if (isTypingTarget(e.target)) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }

    pressedKeys.add(e.code);
    pressedKeys.add(e.key);

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key === '1') {
      sound.unlock();
      setMode('explore');
    } else if (key === '2') {
      sound.unlock();
      setMode('quiz');
    } else if (key === '3') {
      sound.unlock();
      setMode('assembly');
    } else if (key === 't') {
      sound.unlock();
      cyclePreset();
    } else if (key === 'c') {
      sound.unlock();
      cycleView();
    } else if (key === 'r') {
      sound.unlock();
      toggleExplode();
    } else if (key === 'b') {
      sound.unlock();
      toggleSkeletonRef();
    } else if (key === 'p') {
      sound.unlock();
      toggleSlicePlane();
    } else if (key === 'h') {
      sound.unlock();
      triggerHint();
    } else if (key === 'n') {
      sound.unlock();
      triggerSkip();
    } else if (key === 'k') {
      sound.unlock();
      nextCase();
    } else if (key === 'm') {
      toggleMute();
    } else if (key === 'l') {
      sound.unlock();
      toggleLiteMode();
    } else if (key === 'f') {
      sound.unlock();
      toggleFullscreen();
    }
  });

  window.addEventListener('keyup', (e) => {
    pressedKeys.delete(e.code);
    pressedKeys.delete(e.key);
  });

  window.addEventListener('blur', () => {
    pressedKeys.clear();
    pointerDownPos = null;
    cancelPendingHoverRaycast();
  });

  // Expose debug API
  window.__abdoDebug = {
    getState() {
      const state = engine.getState();
      const cam = studio.getCameraState();
      return {
        ...state,
        region: currentRegion,
        caseId: currentCaseId,
        availableCases: getCasesForRegion(currentRegion).map((c) => c.id),
        layoutMode,
        liteMode,
        exploded,
        skeletonRefVisible,
        slicePlaneVisible,
        windowKey: currentWindowKey,
        overlayMode: activeOverlayMode,
        presetId: cam.presetId,
        viewMode: cam.viewMode,
      };
    },
    getModelInfo() {
      let totalMeshes = 0;
      organs.group.traverse((obj) => {
        if (obj.isMesh && (obj.userData?.organId || obj.userData?.isSkeletonRef)) {
          totalMeshes += 1;
        }
      });
      const hitMeshCount =
        typeof organs.meshCount === 'number' ? organs.meshCount : organs.hitMeshes.length;
      return {
        region: currentRegion,
        modelType: organs.modelType || 'procedural',
        meshCount: Math.max(totalMeshes, hitMeshCount),
        hitMeshCount,
        organCount: activeRegionCfg().organs.length,
      };
    },
    getCTState() {
      const sliceInfo = ctViewer.getSliceInfo();
      const volumeStats = typeof ctViewer.getVolumeStats === 'function' ? ctViewer.getVolumeStats() : null;
      return {
        ...sliceInfo,
        windowKey: currentWindowKey,
        overlayMode: activeOverlayMode,
        sharpenEnabled:
          typeof ctViewer.getSharpen === 'function' ? ctViewer.getSharpen() : true,
        volumeStats,
      };
    },
    selectOrgan(organId) {
      return selectOrgan(organId);
    },
    clickOrgan(organId) {
      return processOrganClick(organId);
    },
    skipTarget() {
      return triggerSkip();
    },
    setRegion(regionId, opts) {
      return setRegion(regionId, opts);
    },
    loadCase(caseId) {
      return loadCase(caseId);
    },
    nextCase() {
      return nextCase();
    },
    setMode(mode) {
      return setMode(mode);
    },
    setPlane(plane) {
      return setPlane(plane);
    },
    setXrayProjection(proj) {
      lastCtClickOverlap = null;
      const next =
        typeof ctViewer.setXrayProjection === 'function' ? ctViewer.setXrayProjection(proj) : null;
      syncSlicePlane();
      return next;
    },
    setXrayAngle(deg) {
      lastCtClickOverlap = null;
      const next =
        typeof ctViewer.setXrayAngle === 'function' ? ctViewer.setXrayAngle(deg) : null;
      syncSlicePlane();
      return next;
    },
    setXrayTilt(deg) {
      lastCtClickOverlap = null;
      const next =
        typeof ctViewer.setXrayTilt === 'function' ? ctViewer.setXrayTilt(deg) : null;
      syncSlicePlane();
      return next;
    },
    setSlice(index) {
      return setSlice(index);
    },
    setWindow(windowKey) {
      return setWindow(windowKey);
    },
    setOverlayMode(mode) {
      return setOverlayMode(mode);
    },
    setSharpen(enabled) {
      const next =
        typeof ctViewer.setSharpen === 'function' ? ctViewer.setSharpen(enabled) : true;
      syncSlicePlane();
      syncUI();
      return next;
    },
    setZoom(z) {
      const next = typeof ctViewer.setZoom === 'function' ? ctViewer.setZoom(z) : 1;
      syncUI();
      return next;
    },
    cyclePreset() {
      return cyclePreset();
    },
    toggleExplode() {
      return toggleExplode();
    },
    setView(viewMode) {
      return setView(viewMode);
    },
    setLiteMode(enabled) {
      return setLiteMode(enabled);
    },
    toggleLiteMode() {
      return toggleLiteMode();
    },
    setTimedMode(enabled) {
      wasTimerExpired = false;
      lastUrgentSecond = null;
      lastTimerTickMs = performance.now();
      const prevCompleted = engine.getState().roundCompleted;
      const nextState = engine.setTimedMode(enabled);
      if (enabled && prevCompleted && nextState.mode !== 'explore') {
        clearFeedback();
        wrongHighlightId = null;
        jumpCTToTarget(nextState);
        syncAll();
      } else {
        syncUI();
      }
      return nextState;
    },
    setTimerDuration(seconds, opts = { autoEnable: true }) {
      wasTimerExpired = false;
      lastUrgentSecond = null;
      lastTimerTickMs = performance.now();
      const prevCompleted = engine.getState().roundCompleted;
      const nextState = engine.setTimerDuration(seconds, opts);
      if (prevCompleted && nextState.mode !== 'explore') {
        clearFeedback();
        wrongHighlightId = null;
        jumpCTToTarget(nextState);
        syncAll();
      } else {
        syncUI();
      }
      return nextState;
    },
    toggleTimerPaused() {
      lastTimerTickMs = performance.now();
      const nextState = engine.toggleTimerPaused();
      syncUI();
      return nextState;
    },
    resetTimer() {
      wasTimerExpired = false;
      lastUrgentSecond = null;
      lastTimerTickMs = performance.now();
      const prevCompleted = engine.getState().roundCompleted;
      const nextState = engine.resetTimer();
      if (prevCompleted && nextState.mode !== 'explore') {
        clearFeedback();
        wrongHighlightId = null;
        jumpCTToTarget(nextState);
        syncAll();
      } else {
        syncUI();
      }
      return nextState;
    },
    getCameraState() {
      return studio.getCameraState();
    },
    getOrganIds() {
      return activeRegionCfg().organs.map((o) => o.id);
    },
    get organIds() {
      return activeRegionCfg().organs.map((o) => o.id);
    },
  };

  // Initialize defaults
  organs.setVisualPreset(VISUAL_PRESETS[0].id);
  setWindow(initialRegionConfig.defaultWindow || Object.keys(initialRegionConfig.windows)[0]);
  setOverlayMode('contour');
  if (
    initialRegionConfig.modality !== 'xray' &&
    initialRegionConfig.defaultPlane &&
    initialRegionConfig.defaultPlane !== ctViewer.getPlane()
  ) {
    ctViewer.setPlane(initialRegionConfig.defaultPlane);
  }
  clearHover();
  syncAll();

  // Independent wall-clock timer ticker + 3D render loop
  let prev3DTime = performance.now();
  let lastRenderTime = -Infinity;
  let elapsed = 0;

  function stepWallClockTimer(nowMs = performance.now()) {
    const elapsedSec = Math.max(0, (nowMs - lastTimerTickMs) / 1000);
    lastTimerTickMs = nowMs;

    const preState = engine.getState();
    if (
      !preState.timedMode ||
      preState.mode === 'explore' ||
      preState.roundCompleted ||
      preState.timerExpired ||
      preState.timerPaused ||
      document.hidden ||
      isLoadingCase
    ) {
      return;
    }

    const dtTimer = Math.min(elapsedSec, 1.0);
    if (dtTimer <= 0) return;

    const nextState = engine.tickTimer(dtTimer);
    const nextWholeSec = Math.ceil(nextState.timeRemaining);
    if (!nextState.timerExpired && nextWholeSec >= 1 && nextWholeSec <= 5 && nextWholeSec !== lastUrgentSecond) {
      lastUrgentSecond = nextWholeSec;
      if (typeof sound.playTick === 'function') {
        sound.playTick(nextWholeSec <= 3);
      }
    }

    updateTimerUI(nextState);

    if (nextState.timerExpired && !wasTimerExpired) {
      wasTimerExpired = true;
      lastUrgentSecond = null;
      sound.playWrong();
      setFeedback(
        'wrong',
        `Tiempo agotado (${nextState.timerDuration}s). Pulsa "↻" o "Nueva ronda" para volver a intentar.`
      );
      syncUI();
    }
  }

  window.setInterval(() => {
    stepWallClockTimer(performance.now());
  }, 100);

  document.addEventListener('visibilitychange', () => {
    const now = performance.now();
    lastTimerTickMs = now;
    prev3DTime = now;
    if (!document.hidden) {
      studio.requestRender();
    }
  });

  function animate(now) {
    requestAnimationFrame(animate);
    stepWallClockTimer(performance.now());

    const skip3D = shouldSkip3DFrame({
      layoutMode,
      documentHidden: document.hidden,
      liteMode,
      elapsedSinceLastRenderMs: now - lastRenderTime,
      minLiteFrameIntervalMs: LITE_FRAME_INTERVAL_MS,
    });

    if (!skip3D) {
      try {
        const raw3DDt = (now - prev3DTime) / 1000;
        prev3DTime = now;
        const dt3D = Math.min(Math.max(raw3DDt, 0.001), 0.05);
        elapsed += dt3D;

        const organsAnimated = Boolean(organs.updateAnimation(dt3D, elapsed));
        const didRender = studio.update(
          dt3D,
          elapsed,
          { keys: pressedKeys },
          { forceRender: organsAnimated }
        );
        if (didRender) {
          lastRenderTime = now;
        }
      } catch (err) {
        console.warn('3D render frame skipped:', err);
      }
    }
  }

  requestAnimationFrame(animate);
}

initApp();
