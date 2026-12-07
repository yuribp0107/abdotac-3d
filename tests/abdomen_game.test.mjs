import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  COMPARTMENTS,
  CT_WINDOWS,
  ORGANS,
  getOrganById,
  getOrganByLabel,
  getOrgansByCompartment,
  getOrgansByDifficulty,
  validateAbdomenDataset,
  createQuizDeck,
  computeMasteryStats,
  applyWindowLevel,
} from '../src/abdomen_data.js';
import {
  THORAX_COMPARTMENTS,
  THORAX_WINDOWS,
  THORAX_ORGANS,
  BRAIN_COMPARTMENTS,
  BRAIN_WINDOWS,
  BRAIN_ORGANS,
  MSK_COMPARTMENTS,
  MSK_WINDOWS,
  MSK_ORGANS,
  SKULL_COMPARTMENTS,
  SKULL_WINDOWS,
  SKULL_ORGANS,
  UPPER_LIMB_COMPARTMENTS,
  UPPER_LIMB_WINDOWS,
  UPPER_LIMB_ORGANS,
  LOWER_LIMB_COMPARTMENTS,
  LOWER_LIMB_WINDOWS,
  LOWER_LIMB_ORGANS,
  LUMBAR_MRI_COMPARTMENTS,
  LUMBAR_MRI_WINDOWS,
  LUMBAR_MRI_ORGANS,
  ABDOMEN_MRI_COMPARTMENTS,
  ABDOMEN_MRI_WINDOWS,
  ABDOMEN_MRI_ORGANS,
  KNEE_MRI_COMPARTMENTS,
  KNEE_MRI_WINDOWS,
  KNEE_MRI_ORGANS,
  SHOULDER_MRI_COMPARTMENTS,
  SHOULDER_MRI_WINDOWS,
  SHOULDER_MRI_ORGANS,
  XRAY_WINDOWS,
  REGIONS,
  VALID_REGIONS,
  getRegionOrganById,
  getRegionOrgansByCompartment,
  validateRegionDataset,
  formatRegionAttribution,
} from '../src/regions_data.js';
import {
  XRAY_PROJECTIONS,
  XRAY_PROJECTION_PRESETS,
  XRAY_PRESETS,
  detectPosteriorTableY,
  computeProjectionBasis,
  computeRadiographProjection,
  renderRadiographGrayscale,
  pixelHasLabel,
  getOverlappingLabelsAt,
  resolveProjectionPresetName,
  resolveTiltPresetName,
  getProjectionEdgeLabels,
} from '../src/xray_projector.js';
import { createCTViewer2D } from '../src/ct_viewer_2d.js';

import { createSoundFX, createGameEngine } from '../src/gameplay.js';
import {
  LITE_MODE_STORAGE_KEY,
  LITE_FRAME_INTERVAL_MS,
  isSoftwareWebGLRenderer,
  resolveInitialLiteMode,
  persistLiteMode,
  shouldSkip3DFrame,
} from '../src/perf_mode.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

const EXPECTED_ORGAN_IDS = [
  'higado',
  'vesicula',
  'bazo',
  'pancreas',
  'estomago',
  'duodeno',
  'rinon_derecho',
  'rinon_izquierdo',
  'suprarrenal_derecha',
  'suprarrenal_izquierda',
  'intestino_delgado',
  'colon',
  'vejiga',
  'aorta',
  'vena_cava',
  'vena_porta',
  'arterias_iliacas',
  'venas_iliacas',
];

test('COMPARTMENTS and CT_WINDOWS define all 5 compartments and 4 radiology presets', () => {
  assert.deepEqual(Object.keys(COMPARTMENTS), [
    'supramesocolico',
    'retroperitoneal',
    'digestivo_bajo',
    'pelvico',
    'vascular',
  ]);
  for (const [id, comp] of Object.entries(COMPARTMENTS)) {
    assert.equal(comp.id, id);
    assert.ok(comp.name.length > 0);
    assert.match(comp.color, /^#[0-9a-fA-F]{6}$/);
    assert.match(comp.accent, /^#[0-9a-fA-F]{6}$/);
  }

  assert.deepEqual(Object.keys(CT_WINDOWS), ['abdomen', 'liver', 'bone', 'lung']);
  assert.equal(CT_WINDOWS.abdomen.ww, 400);
  assert.equal(CT_WINDOWS.abdomen.wl, 40);
  assert.equal(CT_WINDOWS.liver.ww, 150);
  assert.equal(CT_WINDOWS.liver.wl, 60);
});

test('ORGANS defines 18 abdominal structures with labels 1..18 and passes validateAbdomenDataset', () => {
  assert.equal(ORGANS.length, 18);
  assert.deepEqual(
    ORGANS.map((o) => o.id),
    EXPECTED_ORGAN_IDS,
  );
  assert.deepEqual(
    ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 18 }, (_, i) => i + 1),
  );

  const validation = validateAbdomenDataset(ORGANS);
  assert.equal(validation.valid, true);
  assert.deepEqual(validation.errors, []);

  assert.equal(validateAbdomenDataset([]).valid, false);
  const bad = [
    { ...ORGANS[0] },
    { ...ORGANS[0] },
    {
      ...ORGANS[1],
      id: 'bad_organ',
      labelIndex: 99,
      compartment: 'unknown',
      difficulty: 4,
      explodeOffset: [0, NaN, 0],
      ctLandmarks: '',
    },
  ];
  const badRes = validateAbdomenDataset(bad);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.some((e) => e.includes('duplicado')));
  assert.ok(badRes.errors.some((e) => e.includes('labelIndex')));
  assert.ok(badRes.errors.some((e) => e.includes('compartimento desconocido')));
  assert.ok(badRes.errors.some((e) => e.includes('difficulty')));
  assert.ok(badRes.errors.some((e) => e.includes('explodeOffset')));
  assert.ok(badRes.errors.some((e) => e.includes('ctLandmarks')));
});

test('getOrganById, getOrganByLabel, compartment/difficulty filters, and applyWindowLevel work accurately', () => {
  assert.equal(getOrganById('higado')?.labelIndex, 1);
  assert.equal(getOrganById('inexistente'), null);
  assert.equal(getOrganById(null), null);

  assert.equal(getOrganByLabel(14)?.id, 'aorta');
  assert.equal(getOrganByLabel(0), null);
  assert.equal(getOrganByLabel(19), null);

  assert.equal(getOrgansByCompartment('all').length, 18);
  const vascular = getOrgansByCompartment('vascular');
  assert.equal(vascular.length, 5);
  assert.ok(vascular.every((o) => o.compartment === 'vascular'));

  const d1 = getOrgansByDifficulty(1);
  const d2 = getOrgansByDifficulty(2);
  const d3 = getOrgansByDifficulty(3);
  assert.ok(d1.length > 0 && d1.every((o) => o.difficulty === 1));
  assert.ok(d2.length >= d1.length && d2.every((o) => o.difficulty <= 2));
  assert.equal(d3.length, 18);

  // Window/Level math (Abdomen: WW=400, WL=40 -> [-160, 240])
  assert.equal(applyWindowLevel(-160, 400, 40), 0);
  assert.equal(applyWindowLevel(-1000, 400, 40), 0);
  assert.equal(applyWindowLevel(40, 400, 40), 128);
  assert.equal(applyWindowLevel(240, 400, 40), 255);
  assert.equal(applyWindowLevel(1000, 400, 40), 255);
  assert.equal(applyWindowLevel(NaN, 400, 40), 0);
});

test('createQuizDeck is deterministic with seed and computeMasteryStats computes percentages', () => {
  const deckA = createQuizDeck({ compartment: 'all', maxDifficulty: 3, seed: 2026 });
  const deckB = createQuizDeck({ compartment: 'all', maxDifficulty: 3, seed: 2026 });
  const deckC = createQuizDeck({ compartment: 'all', maxDifficulty: 3, seed: 999 });

  assert.equal(deckA.length, 18);
  assert.deepEqual(deckA, deckB);
  assert.notDeepEqual(deckA, deckC);
  assert.deepEqual([...deckA].sort(), [...EXPECTED_ORGAN_IDS].sort());

  const stats = computeMasteryStats(['higado', 'bazo', 'higado'], ['higado'], 18);
  assert.deepEqual(stats, {
    discoveredCount: 2,
    masteredCount: 1,
    totalCount: 18,
    percentDiscovered: 11,
    percentMastered: 6,
  });

  assert.deepEqual(computeMasteryStats([], [], 0), {
    discoveredCount: 0,
    masteredCount: 0,
    totalCount: 0,
    percentDiscovered: 0,
    percentMastered: 0,
  });
});

test('createSoundFX degrades safely as no-op in Node without AudioContext', () => {
  const sfx = createSoundFX();
  assert.equal(sfx.isMuted(), false);
  assert.equal(sfx.unlock(), false);
  assert.doesNotThrow(() => {
    sfx.playSelect();
    sfx.playCorrect(1);
    sfx.playCorrect(6);
    sfx.playWrong();
    sfx.playVictory();
    sfx.playToggle();
    sfx.setMuted(true);
    assert.equal(sfx.isMuted(), true);
    sfx.playSelect();
  });
});

test('GameEngine explore, quiz, assembly, hints, 60s timer, and resetProgress behave accurately', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  // Explore + persistence
  assert.equal(engine.getState().mode, 'explore');
  const exp = engine.handleOrganClick('higado');
  assert.equal(exp.outcome, 'inspected');
  assert.equal(exp.pointsDelta, 0);
  assert.deepEqual(exp.state.discoveredIds, ['higado']);

  const reloaded = createGameEngine({ storage });
  assert.deepEqual(reloaded.getState().discoveredIds, ['higado']);

  // Quiz mode on 4-organ compartment ('supramesocolico': higado, vesicula, bazo, estomago)
  engine.setCompartment('supramesocolico');
  engine.setDifficulty(3);
  const q0 = engine.startQuiz({ seed: 10 });
  assert.equal(q0.mode, 'quiz');
  assert.equal(q0.totalQuestions, 4);

  const wrongId = q0.deck.find((id) => id !== q0.targetOrganId);
  const w1 = engine.handleOrganClick(wrongId);
  assert.equal(w1.outcome, 'wrong');
  assert.equal(w1.pointsDelta, 0);
  assert.equal(w1.state.streak, 0);

  const c1 = engine.handleOrganClick(q0.targetOrganId);
  assert.equal(c1.outcome, 'correct');
  assert.equal(c1.pointsDelta, 100);
  assert.equal(c1.state.streak, 1);

  const hint = engine.useHint();
  assert.equal(hint.organId, c1.state.targetOrganId);
  assert.ok(hint.clue.length > 0);
  assert.equal(hint.state.hintsUsedCount, 1);

  const c2 = engine.handleOrganClick(c1.state.targetOrganId);
  assert.equal(c2.outcome, 'correct');
  assert.equal(c2.pointsDelta, 63); // round(125 * 0.5)
  assert.equal(c2.state.streak, 2);

  const wrong2 = c2.state.deck.find((id) => id !== c2.state.targetOrganId);
  const w2 = engine.handleOrganClick(wrong2);
  assert.equal(w2.outcome, 'wrong');
  assert.equal(w2.pointsDelta, -15);
  assert.equal(w2.state.streak, 0);

  const c3 = engine.handleOrganClick(w2.state.targetOrganId);
  assert.equal(c3.outcome, 'correct');
  assert.equal(c3.pointsDelta, 100);

  const c4 = engine.handleOrganClick(c3.state.targetOrganId);
  assert.equal(c4.outcome, 'completed');
  assert.equal(c4.pointsDelta, 125);
  assert.equal(c4.state.roundCompleted, true);
  assert.equal(c4.state.targetOrganId, null);

  // Assembly mode: placement, already_placed, completion
  const a0 = engine.startAssembly({ seed: 7 });
  assert.equal(a0.mode, 'assembly');
  assert.equal(a0.totalQuestions, 4);

  const ar1 = engine.handleOrganClick(a0.targetOrganId);
  assert.equal(ar1.outcome, 'correct');
  assert.equal(ar1.pointsDelta, 120);
  assert.deepEqual(ar1.state.placedIds, [a0.targetOrganId]);

  const dup = engine.handleOrganClick(a0.targetOrganId);
  assert.equal(dup.outcome, 'already_placed');
  assert.equal(dup.pointsDelta, 0);
  assert.equal(dup.state.attempts, 1);

  const ar2 = engine.handleOrganClick(dup.state.targetOrganId);
  assert.equal(ar2.outcome, 'correct');
  assert.equal(ar2.pointsDelta, 150);

  const ar3 = engine.handleOrganClick(ar2.state.targetOrganId);
  assert.equal(ar3.outcome, 'correct');
  assert.equal(ar3.pointsDelta, 180);

  const ar4 = engine.handleOrganClick(ar3.state.targetOrganId);
  assert.equal(ar4.outcome, 'completed');
  assert.equal(ar4.pointsDelta, 210);
  assert.equal(ar4.state.placedIds.length, 4);

  // 60s timer expiration
  engine.setTimedMode(true);
  const t0 = engine.startQuiz({ seed: 3 });
  assert.equal(t0.timeRemaining, 60);
  const t1 = engine.tickTimer(25);
  assert.equal(t1.timeRemaining, 35);
  const t2 = engine.tickTimer(40);
  assert.equal(t2.timeRemaining, 0);
  assert.equal(t2.timerExpired, true);
  assert.equal(t2.roundCompleted, true);
  assert.equal(engine.handleOrganClick(t0.targetOrganId).outcome, 'completed');

  // Reset progress + invalid args
  assert.throws(() => engine.setMode('invalid'));
  assert.throws(() => engine.setCompartment('invalid'));
  const reset = engine.resetProgress();
  assert.equal(reset.score, 0);
  assert.equal(reset.bestScore, 0);
  assert.deepEqual(reset.discoveredIds, []);
  assert.deepEqual(reset.masteredIds, []);
  assert.equal(storage.getItem('abdo_tac_3d_progress_v1'), null);
});

test('Disk CT/label volumes and volume_meta.json match dims, HU range, and all 18 labels > 0 voxels', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const assetsDir = path.resolve(testDir, '../assets');

  const meta = JSON.parse(await fs.readFile(path.join(assetsDir, 'volume_meta.json'), 'utf8'));
  assert.equal(meta.caseId, 's0004');
  assert.equal(meta.dims.length, 3);
  const [nx, ny, nz] = meta.dims;
  const voxelCount = nx * ny * nz;
  assert.ok(voxelCount > 500000);

  const ctGz = await fs.readFile(path.join(assetsDir, 'ct_volume.i16.gz'));
  const ctBuf = zlib.gunzipSync(ctGz);
  assert.equal(ctBuf.byteLength, voxelCount * 2);

  const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
  let minHu = Infinity;
  let maxHu = -Infinity;
  for (let i = 0; i < ctInt16.length; i += 1) {
    const v = ctInt16[i];
    if (v < minHu) minHu = v;
    if (v > maxHu) maxHu = v;
  }
  assert.ok(minHu < -500 && maxHu > 500, `Unexpected HU range [${minHu}, ${maxHu}]`);
  assert.deepEqual([minHu, maxHu], meta.huRange);

  const labelGz = await fs.readFile(path.join(assetsDir, 'label_volume.u8.gz'));
  const labelBuf = zlib.gunzipSync(labelGz);
  assert.equal(labelBuf.byteLength, voxelCount);

  const labelCounts = new Uint32Array(19);
  for (let i = 0; i < labelBuf.length; i += 1) {
    const lbl = labelBuf[i];
    assert.ok(lbl <= 18, `Unexpected label ${lbl} > 18`);
    labelCounts[lbl] += 1;
  }

  for (const organ of ORGANS) {
    const count = labelCounts[organ.labelIndex];
    assert.ok(count > 0, `Label ${organ.labelIndex} (${organ.id}) has 0 voxels`);
    assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
    assert.equal(meta.organSlices[organ.id]?.voxels, count);
  }
});

test('organs_abdomen.glb is valid glTF 2.0 binary with all 18 organ nodes + esqueleto_ref', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const glbPath = path.resolve(testDir, '../assets/organs_abdomen.glb');
  const buf = await fs.readFile(glbPath);

  assert.ok(buf.byteLength > 100000, 'GLB should not be empty');
  assert.ok(buf.byteLength < 3 * 1024 * 1024, 'GLB should be < 3 MB');

  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'Invalid glTF magic');
  assert.equal(buf.readUInt32LE(4), 2, 'Expected glTF 2.0');
  const chunk0Length = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'Chunk 0 must be JSON');

  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
  const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));

  for (const id of [...EXPECTED_ORGAN_IDS, 'esqueleto_ref']) {
    const node = nodeByName.get(id);
    assert.ok(node, `Missing GLB node "${id}"`);
    assert.equal(typeof node.mesh, 'number', `Node "${id}" missing mesh index`);
    const mesh = gltf.meshes[node.mesh];
    assert.ok(mesh && mesh.primitives && mesh.primitives.length > 0);
    const prim = mesh.primitives[0];
    assert.equal(typeof prim.attributes?.POSITION, 'number');
    assert.equal(typeof prim.attributes?.NORMAL, 'number');
    assert.equal(typeof prim.indices, 'number');
  }
});

test('perf_mode resolves Lite mode precedence (URL > storage > hardware auto-detect)', () => {
  const storage = createMemoryStorage();
  persistLiteMode(storage, true);
  assert.equal(storage.getItem(LITE_MODE_STORAGE_KEY), '1');

  // URL overrides storage and hardware auto-detection
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '?lite=0',
      storage,
      hardwareConcurrency: 2,
      deviceMemory: 2,
      prefersReducedMotion: true,
    }),
    { enabled: false, source: 'url' }
  );
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '?lite=false',
      storage,
      hardwareConcurrency: 2,
    }),
    { enabled: false, source: 'url' }
  );

  persistLiteMode(storage, false);
  assert.equal(storage.getItem(LITE_MODE_STORAGE_KEY), '0');
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '?lite=1',
      storage,
      hardwareConcurrency: 16,
      deviceMemory: 32,
    }),
    { enabled: true, source: 'url' }
  );
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '?lite=TRUE',
      storage,
    }),
    { enabled: true, source: 'url' }
  );

  // Storage overrides auto-detection
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '',
      storage,
      hardwareConcurrency: 2,
      deviceMemory: 2,
      prefersReducedMotion: true,
    }),
    { enabled: false, source: 'storage' }
  );
  persistLiteMode(storage, true);
  assert.deepEqual(
    resolveInitialLiteMode({
      search: '',
      storage,
      hardwareConcurrency: 16,
      deviceMemory: 32,
    }),
    { enabled: true, source: 'storage' }
  );

  // Auto-detection when neither URL nor storage specifies
  const emptyStorage = createMemoryStorage();
  assert.deepEqual(
    resolveInitialLiteMode({
      storage: emptyStorage,
      prefersReducedMotion: true,
      hardwareConcurrency: 16,
      deviceMemory: 32,
    }),
    { enabled: true, source: 'auto' }
  );
  assert.deepEqual(
    resolveInitialLiteMode({
      storage: emptyStorage,
      deviceMemory: 4,
      hardwareConcurrency: 8,
    }),
    { enabled: true, source: 'auto' }
  );
  assert.deepEqual(
    resolveInitialLiteMode({
      storage: emptyStorage,
      hardwareConcurrency: 4,
      deviceMemory: 8,
    }),
    { enabled: true, source: 'auto' }
  );
  assert.deepEqual(
    resolveInitialLiteMode({
      storage: emptyStorage,
      hardwareConcurrency: 8,
      deviceMemory: 16,
      prefersReducedMotion: false,
    }),
    { enabled: false, source: 'default' }
  );
});

test('isSoftwareWebGLRenderer detects software renderers and ignores hardware GPUs', () => {
  assert.equal(isSoftwareWebGLRenderer('Google SwiftShader'), true);
  assert.equal(isSoftwareWebGLRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftwareWebGLRenderer('Microsoft Basic Render Driver'), true);
  assert.equal(isSoftwareWebGLRenderer('ANGLE (Microsoft, WARP)'), true);

  assert.equal(isSoftwareWebGLRenderer('NVIDIA GeForce RTX 3060'), false);
  assert.equal(isSoftwareWebGLRenderer('Apple M2'), false);
  assert.equal(isSoftwareWebGLRenderer(''), false);
  assert.equal(isSoftwareWebGLRenderer(null), false);
});

test('shouldSkip3DFrame enforces CT-only, hidden-tab, and Lite FPS cap rules', () => {
  assert.equal(shouldSkip3DFrame({ layoutMode: 'ct', documentHidden: false, liteMode: false }), true);
  assert.equal(shouldSkip3DFrame({ layoutMode: 'split', documentHidden: true, liteMode: false }), true);
  assert.equal(
    shouldSkip3DFrame({
      layoutMode: 'split',
      documentHidden: false,
      liteMode: true,
      elapsedSinceLastRenderMs: LITE_FRAME_INTERVAL_MS - 1,
    }),
    true
  );
  assert.equal(
    shouldSkip3DFrame({
      layoutMode: 'split',
      documentHidden: false,
      liteMode: true,
      elapsedSinceLastRenderMs: LITE_FRAME_INTERVAL_MS,
    }),
    false
  );
  assert.equal(
    shouldSkip3DFrame({
      layoutMode: '3d',
      documentHidden: false,
      liteMode: false,
      elapsedSinceLastRenderMs: 1,
    }),
    false
  );
});

test('index.html prevents CT canvas clipping, includes fullscreen/case/skip controls, and keeps expand/loading outside 3D viewport', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const html = await fs.readFile(path.resolve(testDir, '../index.html'), 'utf8');

  const ctCanvasRuleMatch = html.match(/#ctCanvas\s*\{([^}]*)\}/);
  assert.ok(ctCanvasRuleMatch, 'Missing #ctCanvas CSS rule');
  assert.match(ctCanvasRuleMatch[1], /position:\s*absolute\s*;/);
  assert.match(ctCanvasRuleMatch[1], /inset:\s*0\s*;/);

  assert.match(html, /id="btnFullscreen"/);
  assert.match(html, /id="btnExpandPanel"/);
  assert.match(html, /id="caseSelect"/);
  assert.match(html, /id="btnNextCase"/);
  assert.match(html, /id="btnSkipTarget"/);
  assert.match(html, /id="loadingBadge"/);
  assert.match(html, /data-window="abdomen"/);
  assert.match(html, /data-overlay="contour"/);
  assert.match(html, /id="btnCtZoomIn"/);
  assert.match(html, /id="btnCtZoomOut"/);
  assert.match(html, /id="btnCtZoomReset"/);

  const canvasWrapMatch = html.match(/<div class="ct-canvas-wrap">([\s\S]*?)<div class="ct-slice-row">/);
  assert.ok(canvasWrapMatch, 'Missing .ct-canvas-wrap container');
  assert.equal(
    canvasWrapMatch[1].includes('class="ct-readout"'),
    true,
    '.ct-readout must live inside .ct-canvas-wrap so it does not consume vertical space below the CT image'
  );

  const viewportMatch = html.match(/<section class="viewport-wrap"[\s\S]*?<\/section>/);
  assert.ok(viewportMatch, 'Missing .viewport-wrap section');
  assert.equal(
    viewportMatch[0].includes('id="btnExpandPanel"'),
    false,
    'btnExpandPanel must stay outside .viewport-wrap so it works in Solo TAC mode'
  );
  assert.equal(
    viewportMatch[0].includes('id="loadingBadge"'),
    false,
    'loadingBadge must stay outside .viewport-wrap so it works in Solo TAC mode'
  );
});

test('GameEngine skipTarget advances quiz and assembly rounds without points and handles final skip', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  // Ignored in explore mode
  const expSkip = engine.skipTarget();
  assert.equal(expSkip.outcome, 'ignored');
  assert.equal(expSkip.skippedOrgan, null);
  assert.equal(expSkip.nextOrgan, null);

  // Quiz mode on 4-organ compartment ('supramesocolico')
  engine.setCompartment('supramesocolico');
  engine.setDifficulty(3);
  const q0 = engine.startQuiz({ seed: 19 });
  assert.equal(q0.totalQuestions, 4);

  // Answer first organ correctly to build streak=1 & score=100
  const c1 = engine.handleOrganClick(q0.targetOrganId);
  assert.equal(c1.outcome, 'correct');
  assert.equal(c1.state.streak, 1);
  assert.equal(c1.state.score, 100);

  // Use hint on second organ, then skip it
  const secondId = c1.state.targetOrganId;
  engine.useHint();
  const s2 = engine.skipTarget();
  assert.equal(s2.outcome, 'skipped');
  assert.equal(s2.skippedOrgan?.id, secondId);
  assert.equal(s2.nextOrgan?.id, q0.deck[2]);
  assert.equal(s2.state.streak, 0);
  assert.equal(s2.state.score, 100);
  assert.equal(s2.state.hintUsed, false);
  assert.equal(s2.state.activeHintOrganId, null);
  assert.equal(s2.state.completedCount, 1);
  assert.equal(s2.state.deckIndex, 2);
  assert.deepEqual(s2.state.skippedIds, [secondId]);
  assert.equal(s2.state.skippedCount, 1);

  // Skip third and fourth organs -> fourth completes the round
  const s3 = engine.skipTarget();
  assert.equal(s3.outcome, 'skipped');
  assert.equal(s3.state.deckIndex, 3);
  const s4 = engine.skipTarget();
  assert.equal(s4.outcome, 'completed');
  assert.equal(s4.nextOrgan, null);
  assert.equal(s4.state.roundCompleted, true);
  assert.equal(s4.state.targetOrganId, null);
  assert.equal(s4.state.completedCount, 1);
  assert.equal(s4.state.skippedCount, 3);

  // Assembly mode: skipping must not add skipped organ to placedIds
  const a0 = engine.startAssembly({ seed: 11 });
  const skippedAssemblyId = a0.targetOrganId;
  const sa1 = engine.skipTarget();
  assert.equal(sa1.outcome, 'skipped');
  assert.equal(sa1.state.placedIds.includes(skippedAssemblyId), false);
  assert.deepEqual(sa1.state.skippedIds, [skippedAssemblyId]);
});

test('cases_manifest.json lists >= 3 valid real CT cases with 18 organs, radiological orientation, and valid GLB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.equal(manifest.defaultCaseId, 's0004');
  assert.ok(Array.isArray(manifest.cases) && manifest.cases.length >= 3);
  assert.equal(manifest.cases[0].id, 's0004');

  for (const entry of manifest.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.dims.length, 3);
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 500000, `${entry.id} voxelCount too small`);

    const ctGz = await fs.readFile(path.resolve(rootDir, entry.ctUrl));
    const ctBuf = zlib.gunzipSync(ctGz);
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} CT length mismatch`);

    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      const v = ctInt16[i];
      if (v < minHu) minHu = v;
      if (v > maxHu) maxHu = v;
    }
    assert.ok(minHu < -500 && maxHu > 500, `${entry.id} unexpected HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelGz = await fs.readFile(path.resolve(rootDir, entry.labelUrl));
    const labelBuf = zlib.gunzipSync(labelGz);
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} label length mismatch`);

    const labelCounts = new Uint32Array(19);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 18, `${entry.id} unexpected label ${lbl} > 18`);
      labelCounts[lbl] += 1;
    }
    for (const organ of ORGANS) {
      const count = labelCounts[organ.labelIndex];
      assert.ok(count > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) has 0 voxels`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, count);
    }

    assert.ok(
      meta.organSlices.higado.sagittal < meta.organSlices.bazo.sagittal,
      `${entry.id}: invalid X radiological orientation`
    );
    assert.ok(
      meta.organSlices.estomago.coronal < meta.organSlices.aorta.coronal,
      `${entry.id}: invalid Y radiological orientation`
    );
    assert.ok(
      meta.organSlices.higado.axial > meta.organSlices.vejiga.axial,
      `${entry.id}: invalid Z radiological orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength > 100000, `${entry.id}: GLB empty`);
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id}: GLB >= 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id}: invalid glTF magic`);
    assert.equal(glbBuf.readUInt32LE(4), 2, `${entry.id}: expected glTF 2.0`);
    const chunk0Length = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id}: chunk 0 must be JSON`);

    const gltf = JSON.parse(glbBuf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...EXPECTED_ORGAN_IDS, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('SoundFX playTick degrades safely as no-op in Node without AudioContext', () => {
  const sfx = createSoundFX();
  assert.doesNotThrow(() => {
    sfx.playTick(false);
    sfx.playTick(true);
  });
});

test('GameEngine supports duration selection, pause/resume, resetTimer, and re-enabling timedMode after expiration', () => {
  const engine = createGameEngine();
  engine.setCompartment('supramesocolico');

  // Default duration is 60s
  const initState = engine.startQuiz({ seed: 21 });
  assert.equal(initState.timerDuration, 60);
  assert.equal(initState.timerPaused, false);

  // Duration clamping & autoEnable
  const clampedLow = engine.setTimerDuration(5, { autoEnable: false });
  assert.equal(clampedLow.timerDuration, 15);
  assert.equal(clampedLow.timedMode, false);

  const clampedHigh = engine.setTimerDuration(999, { autoEnable: true });
  assert.equal(clampedHigh.timerDuration, 600);
  assert.equal(clampedHigh.timedMode, true);
  assert.equal(clampedHigh.timeRemaining, 600);

  const custom30 = engine.setTimerDuration(30, { autoEnable: true });
  assert.equal(custom30.timerDuration, 30);
  assert.equal(custom30.timeRemaining, 30);

  // Pause & resume prevent tickTimer from decrementing while paused
  const paused = engine.setTimerPaused(true);
  assert.equal(paused.timerPaused, true);
  const pausedTick = engine.tickTimer(10);
  assert.equal(pausedTick.timeRemaining, 30);

  const resumed = engine.toggleTimerPaused();
  assert.equal(resumed.timerPaused, false);
  const activeTick = engine.tickTimer(12);
  assert.equal(activeTick.timeRemaining, 18);

  // Expire the round
  const expired = engine.tickTimer(20);
  assert.equal(expired.timeRemaining, 0);
  assert.equal(expired.timerExpired, true);
  assert.equal(expired.roundCompleted, true);
  assert.equal(expired.timerPaused, false);

  // Re-enabling setTimedMode(true) after expiration must restart active challenge round instead of freezing
  engine.setTimedMode(false);
  const restartedFromToggle = engine.setTimedMode(true);
  assert.equal(restartedFromToggle.roundCompleted, false);
  assert.equal(restartedFromToggle.timerExpired, false);
  assert.equal(restartedFromToggle.timeRemaining, 30);
  const tickAfterRestart = engine.tickTimer(5);
  assert.equal(tickAfterRestart.timeRemaining, 25);

  // Expire again and verify resetTimer() recovers cleanly
  const expiredAgain = engine.tickTimer(30);
  assert.equal(expiredAgain.timerExpired, true);
  assert.equal(expiredAgain.roundCompleted, true);

  const afterReset = engine.resetTimer();
  assert.equal(afterReset.roundCompleted, false);
  assert.equal(afterReset.timerExpired, false);
  assert.equal(afterReset.timerPaused, false);
  assert.equal(afterReset.timeRemaining, 30);
  assert.equal(engine.tickTimer(4).timeRemaining, 26);
});

test('index.html includes Contrarreloj timer controls, floating CT timer, and preserves .hud-select caret padding at <=780px height', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const html = await fs.readFile(path.resolve(testDir, '../index.html'), 'utf8');

  assert.match(html, /id="timerModule"/);
  assert.match(html, /id="timedToggle"/);
  assert.match(html, /id="timerPill"/);
  assert.match(html, /id="timerBarFill"/);
  assert.match(html, /id="btnTimerPause"/);
  assert.match(html, /id="btnTimerReset"/);
  assert.match(html, /id="ctFloatingTimer"/);
  assert.match(html, /data-timer-duration="30"/);
  assert.match(html, /data-timer-duration="60"/);
  assert.match(html, /data-timer-duration="90"/);
  assert.match(html, /data-timer-duration="120"/);

  const mediaMatch = html.match(/@media \(max-height: 780px\) \{([\s\S]*?)^\s{4}\}/m);
  assert.ok(mediaMatch, 'Missing @media (max-height: 780px) block');
  assert.match(
    mediaMatch[1],
    /\.hud-select\s*\{[^}]*padding:\s*4px\s+22px\s+4px\s+7px\s*;/,
    '.hud-select in max-height: 780px must preserve right padding for dropdown arrow'
  );
  assert.match(html, /data-region="abdomen"/);
  assert.match(html, /data-region="thorax"/);
  assert.match(html, /id="windowBtnGroup"/);
});

test('THORAX_ORGANS defines 15 thoracic structures (1..15) and passes validateRegionDataset + THORAX_WINDOWS', () => {
  assert.equal(THORAX_ORGANS.length, 15);
  assert.deepEqual(
    THORAX_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 15 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(THORAX_ORGANS, THORAX_COMPARTMENTS);
  assert.equal(res.valid, true, `Validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(THORAX_WINDOWS), ['mediastinum', 'lung', 'vascular', 'bone']);
  assert.equal(THORAX_WINDOWS.mediastinum.ww, 350);
  assert.equal(THORAX_WINDOWS.mediastinum.wl, 50);
  assert.equal(THORAX_WINDOWS.lung.ww, 1500);
  assert.equal(THORAX_WINDOWS.lung.wl, -600);
  assert.equal(THORAX_WINDOWS.vascular.ww, 600);
  assert.equal(THORAX_WINDOWS.vascular.wl, 150);

  assert.equal(getRegionOrganById('thorax', 'traquea')?.labelIndex, 6);
  assert.equal(getRegionOrgansByCompartment('thorax', 'pulmonar').length, 5);
  assert.equal(getRegionOrgansByCompartment('thorax', 'cardiaco').length, 5);
  assert.equal(REGIONS.thorax.defaultWindow, 'mediastinum');
});

test('GameEngine setRegion switches cleanly between abdomen and thorax with isolated storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  // Discover one organ in abdomen
  const aClick = engine.handleOrganClick('higado');
  assert.equal(aClick.outcome, 'inspected');
  assert.deepEqual(aClick.state.discoveredIds, ['higado']);

  // Switch to thorax: starts clean and persists separately
  const thState = engine.setRegion('thorax');
  assert.equal(thState.region, 'thorax');
  assert.equal(thState.mastery.totalCount, 15);
  assert.deepEqual(thState.discoveredIds, []);

  // Validate thoracic compartment filtering and quiz deck
  engine.setCompartment('cardiaco');
  const tq = engine.startQuiz({ seed: 12 });
  assert.equal(tq.region, 'thorax');
  assert.equal(tq.totalQuestions, 5);
  const hit = engine.handleOrganClick(tq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  // Switch back to abdomen: abdomen discovery must still be intact
  const backAbdo = engine.setRegion('abdomen');
  assert.equal(backAbdo.region, 'abdomen');
  assert.equal(backAbdo.mastery.totalCount, 18);
  assert.deepEqual(backAbdo.discoveredIds, ['higado']);

  assert.ok(storage.getItem('abdo_tac_3d_progress_v1'));
  assert.ok(storage.getItem('abdo_tac_3d_thorax_progress_v1'));
  assert.throws(() => engine.setRegion('craneo'));
});

test('cases_manifest.json thorax cases have valid CT/label volumes, 15 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.equal(manifest.defaultRegion, 'abdomen');
  assert.ok(manifest.regions?.thorax?.cases?.length >= 2);
  assert.equal(manifest.regions.thorax.defaultCaseId, 's0011');

  const expectedThoraxIds = THORAX_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.thorax.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'thorax');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 400000, `${entry.id} thorax voxelCount too small`);

    const ctBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} CT size mismatch`);
    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      if (ctInt16[i] < minHu) minHu = ctInt16[i];
      if (ctInt16[i] > maxHu) maxHu = ctInt16[i];
    }
    assert.ok(minHu < -700 && maxHu > 500, `${entry.id} unexpected HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} label size mismatch`);
    const counts = new Uint32Array(16);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 15, `${entry.id} unexpected label ${lbl} > 15`);
      counts[lbl] += 1;
    }

    for (const organ of THORAX_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    assert.ok(
      meta.organSlices.pulmon_sup_der.sagittal < meta.organSlices.pulmon_sup_izq.sagittal,
      `${entry.id}: invalid thorax X orientation`
    );
    assert.ok(
      meta.organSlices.ventriculo_derecho.coronal < meta.organSlices.esofago.coronal,
      `${entry.id}: invalid thorax Y orientation`
    );
    assert.ok(
      meta.organSlices.traquea.axial > meta.organSlices.pulmon_inf_der.axial,
      `${entry.id}: invalid thorax Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength > 100000, `${entry.id}: thorax GLB empty`);
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id}: thorax GLB >= 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67);
    assert.equal(glbBuf.readUInt32LE(4), 2);
    const chunk0Length = glbBuf.readUInt32LE(12);
    const gltf = JSON.parse(glbBuf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedThoraxIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing thorax GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('BRAIN_ORGANS defines 16 neuroanatomical structures (1..16) and passes validateRegionDataset + BRAIN_WINDOWS', () => {
  assert.equal(BRAIN_ORGANS.length, 16);
  assert.deepEqual(
    BRAIN_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 16 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(BRAIN_ORGANS, BRAIN_COMPARTMENTS);
  assert.equal(res.valid, true, `Brain validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(BRAIN_WINDOWS), ['brain_t1', 'grey_white', 'ventricles', 'wide']);
  assert.equal(BRAIN_WINDOWS.brain_t1.ww, 850);
  assert.equal(BRAIN_WINDOWS.brain_t1.wl, 450);

  assert.equal(getRegionOrganById('brain', 'cuerpo_calloso')?.labelIndex, 3);
  assert.equal(getRegionOrganById('brain', 'hipocampo')?.labelIndex, 12);
  assert.equal(getRegionOrgansByCompartment('brain', 'sistema_ventricular').length, 4);
  assert.equal(getRegionOrgansByCompartment('brain', 'nucleos_profundos').length, 6);
  assert.equal(getRegionOrgansByCompartment('brain', 'fosa_posterior').length, 3);
  assert.equal(REGIONS.brain.defaultWindow, 'brain_t1');
});

test('GameEngine setRegion("brain") tracks 16 structures in isolated brain storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  // Discover one organ in abdomen and one in thorax
  engine.handleOrganClick('higado');
  engine.setRegion('thorax');
  engine.handleOrganClick('traquea');

  // Switch to brain
  const brState = engine.setRegion('brain');
  assert.equal(brState.region, 'brain');
  assert.equal(brState.mastery.totalCount, 16);
  assert.deepEqual(brState.discoveredIds, []);

  engine.setCompartment('fosa_posterior');
  const bq = engine.startQuiz({ seed: 5 });
  assert.equal(bq.region, 'brain');
  assert.equal(bq.totalQuestions, 3);
  const hit = engine.handleOrganClick(bq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  // Abdomen and thorax discoveries remain isolated and intact
  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('thorax').discoveredIds, ['traquea']);
  assert.ok(storage.getItem('abdo_tac_3d_brain_progress_v1'));
});

test('cases_manifest.json brain cases have valid MRI T1/label volumes, 16 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.brain?.cases?.length >= 2);
  assert.equal(manifest.regions.brain.defaultCaseId, 'ixi_0');

  const expectedBrainIds = BRAIN_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.brain.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'brain');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 300000, `${entry.id} brain voxelCount too small`);

    const volBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(volBuf.byteLength, voxelCount * 2, `${entry.id} MRI volume size mismatch`);
    const volInt16 = new Int16Array(volBuf.buffer, volBuf.byteOffset, voxelCount);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < volInt16.length; i += 1) {
      if (volInt16[i] < minVal) minVal = volInt16[i];
      if (volInt16[i] > maxVal) maxVal = volInt16[i];
    }
    assert.ok(minVal >= 0 && maxVal >= 900, `${entry.id} unexpected MRI T1 range [${minVal}, ${maxVal}]`);
    assert.deepEqual([minVal, maxVal], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} label size mismatch`);
    const counts = new Uint32Array(17);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 16, `${entry.id} unexpected brain label ${lbl} > 16`);
      counts[lbl] += 1;
    }

    for (const organ of BRAIN_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    assert.ok(
      meta.organSlices.hemisferio_derecho.sagittal < meta.organSlices.hemisferio_izquierdo.sagittal,
      `${entry.id}: invalid brain hemisphere X orientation`
    );
    assert.ok(
      meta.organSlices.cerebelo_derecho.sagittal < meta.organSlices.cerebelo_izquierdo.sagittal,
      `${entry.id}: invalid brain cerebellum X orientation`
    );
    assert.ok(
      meta.organSlices.nucleo_caudado.coronal < meta.organSlices.cerebelo_derecho.coronal,
      `${entry.id}: invalid brain Y orientation`
    );
    assert.ok(
      meta.organSlices.cuerpo_calloso.axial > meta.organSlices.tronco_encefalico.axial,
      `${entry.id}: invalid brain Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength > 100000, `${entry.id}: brain GLB empty`);
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id}: brain GLB >= 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67);
    assert.equal(glbBuf.readUInt32LE(4), 2);
    const chunk0Length = glbBuf.readUInt32LE(12);
    const gltf = JSON.parse(glbBuf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedBrainIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing brain GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('index.html includes Brain, MSK, Skull, Upper Limb, Lower Limb, RM Lumbar, RM Abdomen, RM Rodilla, RM Hombro & 6 RX region selectors, ctPanelTitle header, xrayProjectionGroup, and PACS sharpen toggle', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const html = await fs.readFile(path.resolve(testDir, '../index.html'), 'utf8');
  assert.match(html, /data-region="brain"/);
  assert.match(html, /data-region="msk"/);
  assert.match(html, /data-region="skull"/);
  assert.match(html, /data-region="upper_limb"/);
  assert.match(html, /data-region="lower_limb"/);
  assert.match(html, /data-region="lumbar_mri"/);
  assert.match(html, /data-region="abdomen_mri"/);
  assert.match(html, /data-region="knee_mri"/);
  assert.match(html, /data-region="shoulder_mri"/);
  assert.match(html, /data-region="thorax_xray"/);
  assert.match(html, /data-region="abdomen_xray"/);
  assert.match(html, /data-region="msk_xray"/);
  assert.match(html, /data-region="skull_xray"/);
  assert.match(html, /data-region="upper_limb_xray"/);
  assert.match(html, /data-region="lower_limb_xray"/);
  assert.match(html, /id="xrayProjectionGroup"/);
  assert.match(html, /data-xray-proj="axial"/);
  assert.match(html, /id="xrayYawTag"/);
  assert.match(html, /id="xrayTiltRow"/);
  assert.match(html, /id="xrayTiltSlider"/);
  assert.match(html, /id="ctPanelTitle"/);
  assert.match(html, /id="btnCtSharpen"/);
});

test('Generated volume_meta.json assets have <=0.90mm knee MRI, <=1.30mm shoulder MRI, native 1.0mm brain, <=1.05mm lumbar MRI & axial skull, <=1.75mm abdomen MRI, <=1.95mm axial limb, and <=1.6mm axial abdomen/thorax/MSK spacing', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  for (const entry of manifest.regions.knee_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    for (const sp of meta.spacingMm) {
      assert.ok(sp <= 0.90, `${entry.id} knee_mri spacing ${sp}mm exceeds 0.90mm`);
    }
  }

  for (const entry of manifest.regions.shoulder_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    for (const sp of meta.spacingMm) {
      assert.ok(sp <= 1.30, `${entry.id} shoulder_mri spacing ${sp}mm exceeds 1.30mm`);
    }
  }

  for (const entry of manifest.regions.brain.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    for (const sp of meta.spacingMm) {
      assert.ok(sp <= 1.05, `${entry.id} brain spacing ${sp}mm exceeds 1.05mm`);
    }
  }

  for (const entry of manifest.regions.lumbar_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    for (const sp of meta.spacingMm) {
      assert.ok(sp <= 1.05, `${entry.id} lumbar_mri spacing ${sp}mm exceeds 1.05mm`);
    }
  }

  for (const entry of manifest.regions.abdomen_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    for (const sp of meta.spacingMm) {
      assert.ok(sp <= 1.75, `${entry.id} abdomen_mri spacing ${sp}mm exceeds 1.75mm`);
    }
  }

  for (const entry of manifest.regions.skull.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    assert.ok(meta.spacingMm[0] <= 1.05, `${entry.id} skull X spacing ${meta.spacingMm[0]}mm exceeds 1.05mm`);
    assert.ok(meta.spacingMm[1] <= 1.05, `${entry.id} skull Y spacing ${meta.spacingMm[1]}mm exceeds 1.05mm`);
    assert.ok(meta.spacingMm[2] <= 2.1, `${entry.id} skull Z spacing ${meta.spacingMm[2]}mm exceeds 2.1mm`);
  }

  for (const entry of manifest.regions.upper_limb.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    assert.ok(meta.spacingMm[0] <= 1.95, `${entry.id} upper_limb X spacing ${meta.spacingMm[0]}mm exceeds 1.95mm`);
    assert.ok(meta.spacingMm[1] <= 1.95, `${entry.id} upper_limb Y spacing ${meta.spacingMm[1]}mm exceeds 1.95mm`);
    assert.ok(meta.spacingMm[2] <= 2.1, `${entry.id} upper_limb Z spacing ${meta.spacingMm[2]}mm exceeds 2.1mm`);
  }

  for (const entry of manifest.regions.lower_limb.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(Array.isArray(meta.spacingMm) && meta.spacingMm.length === 3);
    assert.ok(meta.spacingMm[0] <= 1.95, `${entry.id} lower_limb X spacing ${meta.spacingMm[0]}mm exceeds 1.95mm`);
    assert.ok(meta.spacingMm[1] <= 1.95, `${entry.id} lower_limb Y spacing ${meta.spacingMm[1]}mm exceeds 1.95mm`);
    assert.ok(meta.spacingMm[2] <= 3.1, `${entry.id} lower_limb Z spacing ${meta.spacingMm[2]}mm exceeds 3.1mm`);
  }

  for (const entry of [
    ...manifest.regions.abdomen.cases,
    ...manifest.regions.thorax.cases,
    ...manifest.regions.msk.cases,
  ]) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.ok(meta.spacingMm[0] <= 1.6, `${entry.id} X spacing ${meta.spacingMm[0]}mm exceeds 1.6mm`);
    assert.ok(meta.spacingMm[1] <= 1.6, `${entry.id} Y spacing ${meta.spacingMm[1]}mm exceeds 1.6mm`);
    assert.ok(meta.spacingMm[2] <= 3.1, `${entry.id} Z spacing ${meta.spacingMm[2]}mm exceeds 3.1mm`);
  }
});

test('MSK_ORGANS defines 31 full-trunk musculoskeletal structures (1..31) and passes validateRegionDataset + MSK_WINDOWS', () => {
  assert.equal(MSK_ORGANS.length, 31);
  assert.deepEqual(
    MSK_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 31 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(MSK_ORGANS, MSK_COMPARTMENTS);
  assert.equal(res.valid, true, `MSK validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(MSK_WINDOWS), ['bone', 'muscle', 'spine', 'soft']);
  assert.equal(MSK_WINDOWS.bone.ww, 1800);
  assert.equal(MSK_WINDOWS.bone.wl, 400);
  assert.equal(MSK_WINDOWS.muscle.ww, 300);
  assert.equal(MSK_WINDOWS.muscle.wl, 50);

  assert.equal(getRegionOrganById('msk', 'clavicula_derecha')?.labelIndex, 1);
  assert.equal(getRegionOrganById('msk', 'vertebra_l4')?.labelIndex, 15);
  assert.equal(getRegionOrganById('msk', 'costillas_derechas')?.defaultOpacity, 0.72);
  assert.equal(getRegionOrganById('msk', 'gluteo_mayor_derecho')?.defaultOpacity, 0.42);
  assert.equal(getRegionOrgansByCompartment('msk', 'cintura_escapular_torax').length, 8);
  assert.equal(getRegionOrgansByCompartment('msk', 'columna_vertebral').length, 9);
  assert.equal(getRegionOrgansByCompartment('msk', 'pelvis_cadera').length, 4);
  assert.equal(getRegionOrgansByCompartment('msk', 'musculos_tronco').length, 4);
  assert.equal(getRegionOrgansByCompartment('msk', 'musculos_gluteos').length, 6);
  assert.equal(REGIONS.msk.defaultWindow, 'bone');
});

test('GameEngine setRegion("msk") tracks 31 structures in isolated MSK storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');
  engine.setRegion('brain');
  engine.handleOrganClick('hipocampo');

  const mskState = engine.setRegion('msk');
  assert.equal(mskState.region, 'msk');
  assert.equal(mskState.mastery.totalCount, 31);
  assert.deepEqual(mskState.discoveredIds, []);

  engine.setCompartment('pelvis_cadera');
  const mq = engine.startQuiz({ seed: 9 });
  assert.equal(mq.region, 'msk');
  assert.equal(mq.totalQuestions, 4);
  const hit = engine.handleOrganClick(mq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('brain').discoveredIds, ['hipocampo']);
  assert.ok(storage.getItem('abdo_tac_3d_msk_progress_v1'));
});

test('cases_manifest.json MSK cases have valid full-trunk CT/label volumes, 31 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.msk?.cases?.length >= 2);
  assert.equal(manifest.regions.msk.defaultCaseId, 's0004');
  assert.deepEqual(
    manifest.regions.msk.cases.map((c) => c.id),
    ['s0004', 's0019']
  );

  const expectedMskIds = MSK_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.msk.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'msk');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} full-trunk MSK voxelCount too small`);

    const ctBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} MSK CT size mismatch`);
    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      if (ctInt16[i] < minHu) minHu = ctInt16[i];
      if (ctInt16[i] > maxHu) maxHu = ctInt16[i];
    }
    assert.ok(minHu < -500 && maxHu > 500, `${entry.id} unexpected MSK HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} MSK label size mismatch`);
    const counts = new Uint32Array(32);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 31, `${entry.id} unexpected MSK label ${lbl} > 31`);
      counts[lbl] += 1;
    }

    for (const organ of MSK_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    assert.ok(
      meta.organSlices.clavicula_derecha.sagittal < meta.organSlices.clavicula_izquierda.sagittal,
      `${entry.id}: invalid MSK clavicle X orientation`
    );
    assert.ok(
      meta.organSlices.costillas_derechas.sagittal < meta.organSlices.costillas_izquierdas.sagittal,
      `${entry.id}: invalid MSK ribs X orientation`
    );
    assert.ok(
      meta.organSlices.coxal_derecho.sagittal < meta.organSlices.coxal_izquierdo.sagittal,
      `${entry.id}: invalid MSK pelvis X orientation`
    );
    assert.ok(
      meta.organSlices.femur_derecho.sagittal < meta.organSlices.femur_izquierdo.sagittal,
      `${entry.id}: invalid MSK femur X orientation`
    );
    assert.ok(
      meta.organSlices.clavicula_derecha.coronal < meta.organSlices.escapula_derecha.coronal &&
        meta.organSlices.iliopsoas_derecho.coronal < meta.organSlices.gluteo_mayor_derecho.coronal,
      `${entry.id}: invalid MSK Y orientation`
    );
    assert.ok(
      meta.organSlices.clavicula_derecha.axial > meta.organSlices.columna_toracica_med.axial &&
        meta.organSlices.columna_toracica_med.axial > meta.organSlices.vertebra_l1.axial &&
        meta.organSlices.vertebra_l1.axial > meta.organSlices.vertebra_l5.axial &&
        meta.organSlices.vertebra_l5.axial > meta.organSlices.sacro.axial &&
        meta.organSlices.sacro.axial > meta.organSlices.femur_derecho.axial,
      `${entry.id}: invalid MSK Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength > 100000, `${entry.id}: MSK GLB empty`);
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id}: MSK GLB >= 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67);
    assert.equal(glbBuf.readUInt32LE(4), 2);
    const chunk0Length = glbBuf.readUInt32LE(12);
    const gltf = JSON.parse(glbBuf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedMskIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing MSK GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('SKULL_ORGANS defines 22 cranio-cervical bone structures (1..22) and passes validateRegionDataset + SKULL_WINDOWS', () => {
  assert.equal(SKULL_ORGANS.length, 22);
  assert.deepEqual(
    SKULL_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 22 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(SKULL_ORGANS, SKULL_COMPARTMENTS);
  assert.equal(res.valid, true, `Skull validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(SKULL_WINDOWS), ['bone', 'cervical', 'brain_ct', 'soft_neck']);
  assert.equal(SKULL_WINDOWS.bone.ww, 2500);
  assert.equal(SKULL_WINDOWS.bone.wl, 500);
  assert.equal(SKULL_WINDOWS.cervical.ww, 1800);
  assert.equal(SKULL_WINDOWS.cervical.wl, 400);
  assert.equal(SKULL_WINDOWS.brain_ct.ww, 90);
  assert.equal(SKULL_WINDOWS.brain_ct.wl, 40);
  assert.equal(SKULL_WINDOWS.soft_neck.ww, 400);
  assert.equal(SKULL_WINDOWS.soft_neck.wl, 50);

  assert.equal(getRegionOrganById('skull', 'frontal')?.labelIndex, 1);
  assert.equal(getRegionOrganById('skull', 'mandibula')?.labelIndex, 15);
  assert.equal(getRegionOrganById('skull', 'vertebra_c1')?.labelIndex, 16);
  assert.equal(getRegionOrganById('skull', 'vertebra_c7')?.labelIndex, 22);

  assert.equal(getRegionOrgansByCompartment('skull', 'calota_craneal').length, 4);
  assert.equal(getRegionOrgansByCompartment('skull', 'base_craneo').length, 4);
  assert.equal(getRegionOrgansByCompartment('skull', 'macizo_facial').length, 7);
  assert.equal(getRegionOrgansByCompartment('skull', 'columna_cervical').length, 7);
  assert.equal(REGIONS.skull.defaultWindow, 'bone');
});

test('GameEngine setRegion("skull") tracks 22 structures in isolated skull storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');
  engine.setRegion('brain');
  engine.handleOrganClick('hipocampo');
  engine.setRegion('msk');
  engine.handleOrganClick('vertebra_l1');

  const skullState = engine.setRegion('skull');
  assert.equal(skullState.region, 'skull');
  assert.equal(skullState.mastery.totalCount, 22);
  assert.deepEqual(skullState.discoveredIds, []);

  engine.setCompartment('columna_cervical');
  const sq = engine.startQuiz({ seed: 14 });
  assert.equal(sq.region, 'skull');
  assert.equal(sq.totalQuestions, 7);
  const hit = engine.handleOrganClick(sq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('brain').discoveredIds, ['hipocampo']);
  assert.deepEqual(engine.setRegion('msk').discoveredIds, ['vertebra_l1']);
  assert.ok(storage.getItem('abdo_tac_3d_skull_progress_v1'));
});

test('cases_manifest.json skull cases have valid CT/label volumes, 22 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.skull?.cases?.length >= 2);
  assert.equal(manifest.regions.skull.defaultCaseId, 'vh_male');
  assert.deepEqual(
    manifest.regions.skull.cases.map((c) => c.id),
    ['vh_male', 'vh_female']
  );

  const expectedSkullIds = SKULL_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.skull.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'skull');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} skull voxelCount too small`);

    const ctBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} skull CT size mismatch`);
    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      if (ctInt16[i] < minHu) minHu = ctInt16[i];
      if (ctInt16[i] > maxHu) maxHu = ctInt16[i];
    }
    assert.ok(minHu < -500 && maxHu > 500, `${entry.id} unexpected skull HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} skull label size mismatch`);
    const counts = new Uint32Array(23);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 22, `${entry.id} unexpected skull label ${lbl} > 22`);
      counts[lbl] += 1;
    }

    for (const organ of SKULL_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // X orientation (Right < Left)
    assert.ok(
      meta.organSlices.parietal_derecho.sagittal < meta.organSlices.parietal_izquierdo.sagittal,
      `${entry.id}: invalid parietal X orientation`
    );
    assert.ok(
      meta.organSlices.temporal_derecho.sagittal < meta.organSlices.temporal_izquierdo.sagittal,
      `${entry.id}: invalid temporal X orientation`
    );
    assert.ok(
      meta.organSlices.maxilar_derecho.sagittal < meta.organSlices.maxilar_izquierdo.sagittal,
      `${entry.id}: invalid maxilla X orientation`
    );
    assert.ok(
      meta.organSlices.cigomatico_derecho.sagittal < meta.organSlices.cigomatico_izquierdo.sagittal,
      `${entry.id}: invalid zygomatic X orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.huesos_nasales.coronal < meta.organSlices.frontal.coronal &&
        meta.organSlices.frontal.coronal < meta.organSlices.esfenoides.coronal &&
        meta.organSlices.esfenoides.coronal < meta.organSlices.occipital.coronal,
      `${entry.id}: invalid skull Y orientation`
    );
    assert.ok(
      meta.organSlices.mandibula.coronal < meta.organSlices.vertebra_c2.coronal,
      `${entry.id}: invalid mandible vs C2 Y orientation`
    );

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.parietal_derecho.axial > meta.organSlices.frontal.axial &&
        meta.organSlices.frontal.axial > meta.organSlices.maxilar_derecho.axial &&
        meta.organSlices.maxilar_derecho.axial > meta.organSlices.mandibula.axial &&
        meta.organSlices.mandibula.axial > meta.organSlices.vertebra_c7.axial,
      `${entry.id}: invalid craniofacial Z orientation`
    );
    assert.ok(
      meta.organSlices.occipital.axial > meta.organSlices.vertebra_c1.axial &&
        meta.organSlices.vertebra_c1.axial > meta.organSlices.vertebra_c2.axial &&
        meta.organSlices.vertebra_c2.axial > meta.organSlices.vertebra_c3.axial &&
        meta.organSlices.vertebra_c3.axial > meta.organSlices.vertebra_c4.axial &&
        meta.organSlices.vertebra_c4.axial > meta.organSlices.vertebra_c5.axial &&
        meta.organSlices.vertebra_c5.axial > meta.organSlices.vertebra_c6.axial &&
        meta.organSlices.vertebra_c6.axial > meta.organSlices.vertebra_c7.axial,
      `${entry.id}: invalid cervical spine C1-C7 Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength > 100000, `${entry.id}: skull GLB empty`);
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id}: skull GLB >= 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67);
    assert.equal(glbBuf.readUInt32LE(4), 2);
    const chunk0Length = glbBuf.readUInt32LE(12);
    const gltf = JSON.parse(glbBuf.toString('utf8', 20, 20 + chunk0Length).trimEnd());
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedSkullIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing skull GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('LOWER_LIMB_ORGANS covers 22 sequential lower-limb & foot bone structures and valid LOWER_LIMB_WINDOWS', () => {
  assert.equal(LOWER_LIMB_ORGANS.length, 22);
  assert.deepEqual(
    LOWER_LIMB_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 22 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(LOWER_LIMB_ORGANS, LOWER_LIMB_COMPARTMENTS);
  assert.equal(res.valid, true, `Lower-limb validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(LOWER_LIMB_WINDOWS), ['bone', 'joint', 'muscle', 'soft']);
  assert.equal(LOWER_LIMB_WINDOWS.bone.ww, 2000);
  assert.equal(LOWER_LIMB_WINDOWS.bone.wl, 450);
  assert.equal(LOWER_LIMB_WINDOWS.joint.ww, 1500);
  assert.equal(LOWER_LIMB_WINDOWS.joint.wl, 350);
  assert.equal(LOWER_LIMB_WINDOWS.muscle.ww, 350);
  assert.equal(LOWER_LIMB_WINDOWS.muscle.wl, 50);
  assert.equal(LOWER_LIMB_WINDOWS.soft.ww, 400);
  assert.equal(LOWER_LIMB_WINDOWS.soft.wl, 40);

  assert.equal(getRegionOrganById('lower_limb', 'coxal')?.labelIndex, 1);
  assert.equal(getRegionOrganById('lower_limb', 'femur')?.labelIndex, 2);
  assert.equal(getRegionOrganById('lower_limb', 'rotula')?.labelIndex, 3);
  assert.equal(getRegionOrganById('lower_limb', 'tibia')?.labelIndex, 4);
  assert.equal(getRegionOrganById('lower_limb', 'perone')?.labelIndex, 5);
  assert.equal(getRegionOrganById('lower_limb', 'astragalo')?.labelIndex, 6);
  assert.equal(getRegionOrganById('lower_limb', 'metatarsiano_1')?.labelIndex, 13);
  assert.equal(getRegionOrganById('lower_limb', 'falanges_dedo_5')?.labelIndex, 22);

  assert.equal(getRegionOrgansByCompartment('lower_limb', 'cadera_muslo').length, 3);
  assert.equal(getRegionOrgansByCompartment('lower_limb', 'pierna').length, 2);
  assert.equal(getRegionOrgansByCompartment('lower_limb', 'tarso').length, 7);
  assert.equal(getRegionOrgansByCompartment('lower_limb', 'metatarso').length, 5);
  assert.equal(getRegionOrgansByCompartment('lower_limb', 'falanges_pie').length, 5);
  assert.equal(REGIONS.lower_limb.defaultWindow, 'bone');
});

test('GameEngine setRegion("lower_limb") tracks 22 structures in isolated lower_limb storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');
  engine.setRegion('brain');
  engine.handleOrganClick('hipocampo');
  engine.setRegion('msk');
  engine.handleOrganClick('vertebra_l1');
  engine.setRegion('skull');
  engine.handleOrganClick('frontal');

  const lowerState = engine.setRegion('lower_limb');
  assert.equal(lowerState.region, 'lower_limb');
  assert.equal(lowerState.mastery.totalCount, 22);
  assert.deepEqual(lowerState.discoveredIds, []);

  engine.setCompartment('tarso');
  const sq = engine.startQuiz({ seed: 18 });
  assert.equal(sq.region, 'lower_limb');
  assert.equal(sq.totalQuestions, 7);
  const hit = engine.handleOrganClick(sq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('brain').discoveredIds, ['hipocampo']);
  assert.deepEqual(engine.setRegion('msk').discoveredIds, ['vertebra_l1']);
  assert.deepEqual(engine.setRegion('skull').discoveredIds, ['frontal']);
  assert.ok(storage.getItem('abdo_tac_3d_lower_limb_progress_v1'));
});

test('cases_manifest.json lower_limb cases have valid CT/label volumes, 22 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.lower_limb?.cases?.length >= 2);
  assert.equal(manifest.regions.lower_limb.defaultCaseId, 'vh_male');
  assert.deepEqual(
    manifest.regions.lower_limb.cases.map((c) => c.id),
    ['vh_male', 'vh_female']
  );

  const expectedLowerLimbIds = LOWER_LIMB_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.lower_limb.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'lower_limb');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} lower_limb voxelCount too small`);

    const ctBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} lower_limb CT size mismatch`);
    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      if (ctInt16[i] < minHu) minHu = ctInt16[i];
      if (ctInt16[i] > maxHu) maxHu = ctInt16[i];
    }
    assert.ok(minHu < -500 && maxHu > 500, `${entry.id} unexpected lower_limb HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} lower_limb label size mismatch`);
    const counts = new Uint32Array(23);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 22, `${entry.id} unexpected lower_limb label ${lbl} > 22`);
      counts[lbl] += 1;
    }

    for (const organ of LOWER_LIMB_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // X orientation (Right Lateral < Medial)
    assert.ok(
      meta.organSlices.perone.sagittal < meta.organSlices.tibia.sagittal,
      `${entry.id}: invalid fibula/tibia X orientation`
    );
    assert.ok(
      meta.organSlices.cuboides.sagittal < meta.organSlices.cuneiforme_medial.sagittal,
      `${entry.id}: invalid cuboid/medial cuneiform X orientation`
    );
    assert.ok(
      meta.organSlices.metatarsiano_5.sagittal < meta.organSlices.metatarsiano_1.sagittal,
      `${entry.id}: invalid metatarsal 5/1 X orientation`
    );
    assert.ok(
      meta.organSlices.falanges_dedo_5.sagittal < meta.organSlices.falanges_dedo_1.sagittal,
      `${entry.id}: invalid toe phalanges 5/1 X orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.rotula.coronal < meta.organSlices.femur.coronal,
      `${entry.id}: invalid patella/femur Y orientation`
    );
    assert.ok(
      meta.organSlices.falanges_dedo_1.coronal < meta.organSlices.metatarsiano_1.coronal &&
        meta.organSlices.metatarsiano_1.coronal < meta.organSlices.navicular.coronal &&
        meta.organSlices.navicular.coronal < meta.organSlices.calcaneo.coronal,
      `${entry.id}: invalid foot AP Y orientation`
    );

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.coxal.axial > meta.organSlices.rotula.axial &&
        meta.organSlices.rotula.axial > meta.organSlices.astragalo.axial &&
        meta.organSlices.astragalo.axial > meta.organSlices.metatarsiano_1.axial &&
        meta.organSlices.metatarsiano_1.axial > meta.organSlices.falanges_dedo_1.axial,
      `${entry.id}: invalid lower-limb superior->inferior Z orientation`
    );
    assert.ok(
      meta.organSlices.coxal.axial > meta.organSlices.femur.axial &&
        meta.organSlices.femur.axial > meta.organSlices.tibia.axial &&
        meta.organSlices.tibia.axial > meta.organSlices.calcaneo.axial &&
        meta.organSlices.calcaneo.axial > meta.organSlices.falanges_dedo_1.axial,
      `${entry.id}: invalid femur/tibia/calcaneus Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} lower_limb GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedLowerLimbIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing lower_limb GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('UPPER_LIMB_ORGANS covers 23 sequential upper-limb & hand bone structures and valid UPPER_LIMB_WINDOWS', () => {
  assert.equal(UPPER_LIMB_ORGANS.length, 23);
  assert.deepEqual(
    UPPER_LIMB_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 23 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(UPPER_LIMB_ORGANS, UPPER_LIMB_COMPARTMENTS);
  assert.equal(res.valid, true, `Upper-limb validation errors: ${res.errors.join('; ')}`);

  assert.deepEqual(Object.keys(UPPER_LIMB_WINDOWS), ['bone', 'joint', 'muscle', 'soft']);
  assert.equal(UPPER_LIMB_WINDOWS.bone.ww, 2000);
  assert.equal(UPPER_LIMB_WINDOWS.bone.wl, 450);
  assert.equal(UPPER_LIMB_WINDOWS.joint.ww, 1500);
  assert.equal(UPPER_LIMB_WINDOWS.joint.wl, 350);
  assert.equal(UPPER_LIMB_WINDOWS.muscle.ww, 350);
  assert.equal(UPPER_LIMB_WINDOWS.muscle.wl, 50);
  assert.equal(UPPER_LIMB_WINDOWS.soft.ww, 400);
  assert.equal(UPPER_LIMB_WINDOWS.soft.wl, 40);

  assert.equal(getRegionOrganById('upper_limb', 'clavicula')?.labelIndex, 1);
  assert.equal(getRegionOrganById('upper_limb', 'humero')?.labelIndex, 3);
  assert.equal(getRegionOrganById('upper_limb', 'radio')?.labelIndex, 4);
  assert.equal(getRegionOrganById('upper_limb', 'cubito')?.labelIndex, 5);
  assert.equal(getRegionOrganById('upper_limb', 'escafoides')?.labelIndex, 6);
  assert.equal(getRegionOrganById('upper_limb', 'pisiforme')?.labelIndex, 9);
  assert.equal(getRegionOrganById('upper_limb', 'ganchoso')?.labelIndex, 13);
  assert.equal(getRegionOrganById('upper_limb', 'metacarpiano_1')?.labelIndex, 14);
  assert.equal(getRegionOrganById('upper_limb', 'falanges_mano_5')?.labelIndex, 23);

  assert.equal(getRegionOrgansByCompartment('upper_limb', 'cintura_brazo').length, 3);
  assert.equal(getRegionOrgansByCompartment('upper_limb', 'antebrazo').length, 2);
  assert.equal(getRegionOrgansByCompartment('upper_limb', 'carpo').length, 8);
  assert.equal(getRegionOrgansByCompartment('upper_limb', 'metacarpo').length, 5);
  assert.equal(getRegionOrgansByCompartment('upper_limb', 'falanges_mano').length, 5);
  assert.equal(REGIONS.upper_limb.defaultWindow, 'bone');
});

test('GameEngine setRegion("upper_limb") tracks 23 structures in isolated upper_limb storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');
  engine.setRegion('brain');
  engine.handleOrganClick('hipocampo');
  engine.setRegion('msk');
  engine.handleOrganClick('vertebra_l1');
  engine.setRegion('skull');
  engine.handleOrganClick('frontal');
  engine.setRegion('lower_limb');
  engine.handleOrganClick('femur');

  const upperState = engine.setRegion('upper_limb');
  assert.equal(upperState.region, 'upper_limb');
  assert.equal(upperState.mastery.totalCount, 23);
  assert.deepEqual(upperState.discoveredIds, []);

  engine.setCompartment('carpo');
  const sq = engine.startQuiz({ seed: 22 });
  assert.equal(sq.region, 'upper_limb');
  assert.equal(sq.totalQuestions, 8);
  const hit = engine.handleOrganClick(sq.targetOrganId);
  assert.equal(hit.outcome, 'correct');

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('brain').discoveredIds, ['hipocampo']);
  assert.deepEqual(engine.setRegion('msk').discoveredIds, ['vertebra_l1']);
  assert.deepEqual(engine.setRegion('skull').discoveredIds, ['frontal']);
  assert.deepEqual(engine.setRegion('lower_limb').discoveredIds, ['femur']);
  assert.ok(storage.getItem('abdo_tac_3d_upper_limb_progress_v1'));
});

test('cases_manifest.json upper_limb cases have valid CT/label volumes, 23 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.upper_limb?.cases?.length >= 2);
  assert.equal(manifest.regions.upper_limb.defaultCaseId, 'vh_female');
  assert.deepEqual(
    manifest.regions.upper_limb.cases.map((c) => c.id),
    ['vh_female', 'vh_male']
  );

  const expectedUpperLimbIds = UPPER_LIMB_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.upper_limb.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'upper_limb');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} upper_limb voxelCount too small`);

    const ctBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(ctBuf.byteLength, voxelCount * 2, `${entry.id} upper_limb CT size mismatch`);
    const ctInt16 = new Int16Array(ctBuf.buffer, ctBuf.byteOffset, voxelCount);
    let minHu = Infinity;
    let maxHu = -Infinity;
    for (let i = 0; i < ctInt16.length; i += 1) {
      if (ctInt16[i] < minHu) minHu = ctInt16[i];
      if (ctInt16[i] > maxHu) maxHu = ctInt16[i];
    }
    assert.ok(minHu < -500 && maxHu > 500, `${entry.id} unexpected upper_limb HU range [${minHu}, ${maxHu}]`);
    assert.deepEqual([minHu, maxHu], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} upper_limb label size mismatch`);
    const counts = new Uint32Array(24);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 23, `${entry.id} unexpected upper_limb label ${lbl} > 23`);
      counts[lbl] += 1;
    }

    for (const organ of UPPER_LIMB_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // X orientation (Left Arm: Medial < Lateral)
    assert.ok(
      meta.organSlices.clavicula.sagittal < meta.organSlices.escapula.sagittal &&
        meta.organSlices.escapula.sagittal < meta.organSlices.humero.sagittal,
      `${entry.id}: invalid shoulder/humerus X orientation`
    );
    assert.ok(
      meta.organSlices.trapecio.sagittal < meta.organSlices.piramidal.sagittal,
      `${entry.id}: invalid trapezium/triquetrum X orientation`
    );
    assert.ok(
      meta.organSlices.metacarpiano_1.sagittal < meta.organSlices.metacarpiano_5.sagittal,
      `${entry.id}: invalid metacarpal 1/5 X orientation`
    );
    assert.ok(
      meta.organSlices.falanges_mano_1.sagittal < meta.organSlices.falanges_mano_5.sagittal,
      `${entry.id}: invalid hand phalanges 1/5 X orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.clavicula.coronal < meta.organSlices.escapula.coronal,
      `${entry.id}: invalid clavicle/scapula Y orientation`
    );
    assert.ok(
      meta.organSlices.metacarpiano_1.coronal < meta.organSlices.humero.coronal,
      `${entry.id}: invalid metacarpal 1/humerus Y orientation`
    );
    assert.ok(
      meta.organSlices.trapezoide.coronal < meta.organSlices.pisiforme.coronal,
      `${entry.id}: invalid trapezoid/pisiform Y orientation`
    );

    // Z orientation (Inferior/Distal < Superior/Proximal)
    assert.ok(
      meta.organSlices.clavicula.axial > meta.organSlices.radio.axial,
      `${entry.id}: invalid clavicle/radius Z orientation`
    );
    assert.ok(
      meta.organSlices.humero.axial > meta.organSlices.radio.axial &&
        meta.organSlices.radio.axial > meta.organSlices.escafoides.axial &&
        meta.organSlices.escafoides.axial > meta.organSlices.metacarpiano_3.axial &&
        meta.organSlices.metacarpiano_3.axial > meta.organSlices.falanges_mano_3.axial,
      `${entry.id}: invalid radial proximal->distal Z orientation`
    );
    assert.ok(
      meta.organSlices.escapula.axial > meta.organSlices.cubito.axial &&
        meta.organSlices.cubito.axial > meta.organSlices.semilunar.axial &&
        meta.organSlices.semilunar.axial > meta.organSlices.falanges_mano_2.axial,
      `${entry.id}: invalid ulnar proximal->distal Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} upper_limb GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedUpperLimbIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing upper_limb GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('formatRegionAttribution formats accurate non-duplicated attributions for all 17 regions and REGIONS defines frozen UI strings', () => {
  assert.equal(Object.isFrozen(REGIONS), true);
  assert.deepEqual(VALID_REGIONS, [
    'abdomen',
    'thorax',
    'brain',
    'msk',
    'skull',
    'upper_limb',
    'lower_limb',
    'lumbar_mri',
    'abdomen_mri',
    'knee_mri',
    'shoulder_mri',
    'thorax_xray',
    'abdomen_xray',
    'msk_xray',
    'skull_xray',
    'upper_limb_xray',
    'lower_limb_xray',
  ]);

  const requiredUiFields = [
    'pageTitle',
    'landmarksLabel',
    'listTitle',
    'searchPlaceholder',
    'focusButtonLabel',
    'hoverPrompt',
    'attributionPrefix',
  ];
  const mriLandmarksByRegion = {
    brain: 'Referencias en RM T1',
    lumbar_mri: 'Referencias en RM T2',
    abdomen_mri: 'Referencias en RM',
    knee_mri: 'Referencias en RM',
    shoulder_mri: 'Referencias en RM',
  };
  for (const regionId of VALID_REGIONS) {
    const cfg = REGIONS[regionId];
    assert.equal(Object.isFrozen(cfg), true, `REGIONS.${regionId} must be frozen`);
    for (const field of requiredUiFields) {
      assert.equal(typeof cfg[field], 'string', `REGIONS.${regionId}.${field} must be a string`);
      assert.ok(cfg[field].trim().length > 0, `REGIONS.${regionId}.${field} must be non-empty`);
    }
    if (cfg.modality === 'mri') {
      assert.equal(cfg.landmarksLabel, mriLandmarksByRegion[regionId]);
      assert.equal(cfg.focusButtonLabel, 'Sincronizar corte RM y cámara 3D');
      assert.equal(cfg.hoverPrompt, 'Pasa el cursor por la RM');
    } else if (cfg.modality === 'xray') {
      assert.equal(cfg.viewerTitle, 'Visor RX 2D (DRR)');
      assert.equal(cfg.intensityLabel, 'Aten. RX');
      assert.equal(cfg.landmarksLabel, 'Referencias en RX / TAC');
      assert.equal(cfg.focusButtonLabel, 'Sincronizar placa RX y cámara 3D');
      assert.equal(cfg.hoverPrompt, 'Pasa el cursor por la radiografía');
    } else {
      assert.equal(cfg.modality, 'ct');
      assert.equal(cfg.landmarksLabel, 'Referencias en TAC');
      assert.equal(cfg.focusButtonLabel, 'Sincronizar corte TAC y cámara 3D');
      assert.equal(cfg.hoverPrompt, 'Pasa el cursor por el TAC');
    }
  }

  assert.equal(
    formatRegionAttribution('abdomen', 's0004'),
    'TAC real: TotalSegmentator s0004 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('abdomen', ''),
    'TAC real: TotalSegmentator (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('thorax', 's0011'),
    'TAC real (Tórax): TotalSegmentator s0011 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('thorax', '   '),
    'TAC real (Tórax): TotalSegmentator (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('brain', 'ixi_0'),
    'RM cerebral real (T1): IXI Dataset · ixi_0 (CC-BY-SA-3.0)'
  );
  assert.equal(
    formatRegionAttribution('brain', ''),
    'RM cerebral real (T1): IXI Dataset (CC-BY-SA-3.0)'
  );

  const mskWithCase = formatRegionAttribution('msk', 's0004');
  assert.equal(mskWithCase, 'TAC MSK real: TotalSegmentator s0004 (CC-BY-4.0)');
  assert.equal(
    (mskWithCase.match(/TotalSegmentator/g) || []).length,
    1,
    'MSK attribution must not duplicate TotalSegmentator'
  );
  assert.equal(
    formatRegionAttribution('msk', ''),
    'TAC MSK real: TotalSegmentator (CC-BY-4.0)'
  );

  const skullAttr = formatRegionAttribution('skull', 'vh_male');
  assert.equal(
    skullAttr,
    'TAC Cráneo real: Visible Human / BodyParts3D · vh_male (CC-BY-4.0 / CC-BY-SA-2.1-JP)'
  );
  assert.equal(skullAttr.includes('TotalSegmentator'), false);
  assert.equal(
    formatRegionAttribution('skull', null),
    'TAC Cráneo real: Visible Human / BodyParts3D (CC-BY-4.0 / CC-BY-SA-2.1-JP)'
  );

  const upperAttr = formatRegionAttribution('upper_limb', 'vh_female');
  assert.equal(
    upperAttr,
    'TAC Ext. Sup. real: Visible Human / BoneHub · vh_female (CC-BY-4.0)'
  );
  assert.equal(upperAttr.includes('TotalSegmentator'), false);
  assert.equal(
    formatRegionAttribution('upper_limb', ''),
    'TAC Ext. Sup. real: Visible Human / BoneHub (CC-BY-4.0)'
  );

  const lowerAttr = formatRegionAttribution('lower_limb', 'vh_male');
  assert.equal(
    lowerAttr,
    'TAC Ext. Inf. real: Visible Human / BoneHub · vh_male (CC-BY-4.0)'
  );
  assert.equal(lowerAttr.includes('TotalSegmentator'), false);
  assert.equal(
    formatRegionAttribution('lower_limb', ''),
    'TAC Ext. Inf. real: Visible Human / BoneHub (CC-BY-4.0)'
  );

  assert.equal(
    formatRegionAttribution('lumbar_mri', 'spider_5'),
    'RM Columna Lumbar real (T2-SPACE): SPIDER Dataset · spider_5 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('lumbar_mri', ''),
    'RM Columna Lumbar real (T2-SPACE): SPIDER Dataset (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('abdomen_mri', 'amos_0554'),
    'RM Abdomen real: AMOS22 Dataset · amos_0554 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('abdomen_mri', ''),
    'RM Abdomen real: AMOS22 Dataset (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('knee_mri', 'oks003'),
    'RM Rodilla real (3D T1): Open Knee(s) · oks003 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('knee_mri', ''),
    'RM Rodilla real (3D T1): Open Knee(s) (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('shoulder_mri', 's1185'),
    'RM Hombro real (3D T1/Dixon): TotalSegmentator MRI + MuscleMap · s1185 (CC-BY-4.0 / MIT)'
  );
  assert.equal(
    formatRegionAttribution('shoulder_mri', ''),
    'RM Hombro real (3D T1/Dixon): TotalSegmentator MRI + MuscleMap (CC-BY-4.0 / MIT)'
  );

  assert.equal(
    formatRegionAttribution('thorax_xray', 's0011'),
    'RX Tórax (DRR física desde TAC real): TotalSegmentator · s0011 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('abdomen_xray', 's0004'),
    'RX Abdomen (DRR física desde TAC real): TotalSegmentator · s0004 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('msk_xray', 's0004'),
    'RX Columna/MSK (DRR física desde TAC real): TotalSegmentator · s0004 (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('skull_xray', 'vh_male'),
    'RX Cráneo (DRR física desde TAC real): Visible Human / BodyParts3D · vh_male (CC-BY-4.0 / CC-BY-SA-2.1-JP)'
  );
  assert.equal(
    formatRegionAttribution('upper_limb_xray', 'vh_female'),
    'RX Ext. Sup. (DRR física desde TAC real): Visible Human / BoneHub · vh_female (CC-BY-4.0)'
  );
  assert.equal(
    formatRegionAttribution('lower_limb_xray', 'vh_male'),
    'RX Ext. Inf. (DRR física desde TAC real): Visible Human / BoneHub · vh_male (CC-BY-4.0)'
  );

  assert.equal(
    formatRegionAttribution('unknown_region', 's0004'),
    'TAC real: TotalSegmentator s0004 (CC-BY-4.0)'
  );
});

test('createCTViewer2D discards out-of-order concurrent loadVolume calls and preserves volume and organ catalog on failure', async () => {
  function createMockCanvas(width = 240, height = 240) {
    const ctx = {
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      createImageData(w, h) {
        return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
      },
      putImageData() {},
      save() {},
      restore() {},
      fillRect() {},
      drawImage() {},
      strokeRect() {},
      beginPath() {},
      rect() {},
      clip() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      strokeText() {},
      fillText() {},
    };
    const canvas = {
      width,
      height,
      clientWidth: width,
      clientHeight: height,
      parentElement: null,
      getContext(type) {
        return type === '2d' ? ctx : null;
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, width: canvas.width, height: canvas.height };
      },
    };
    return canvas;
  }

  function makeGzipVolume({ dims, huValue, labelValue }) {
    const [nx, ny, nz] = dims;
    const count = nx * ny * nz;
    const ct = new Int16Array(count);
    ct.fill(huValue);
    const labels = new Uint8Array(count);
    labels.fill(labelValue);
    const ctGz = zlib.gzipSync(Buffer.from(ct.buffer, ct.byteOffset, ct.byteLength));
    const labelGz = zlib.gzipSync(Buffer.from(labels.buffer, labels.byteOffset, labels.byteLength));
    return {
      ctArrayBuffer: ctGz.buffer.slice(ctGz.byteOffset, ctGz.byteOffset + ctGz.byteLength),
      labelArrayBuffer: labelGz.buffer.slice(
        labelGz.byteOffset,
        labelGz.byteOffset + labelGz.byteLength
      ),
    };
  }

  const volInit = makeGzipVolume({ dims: [4, 4, 4], huValue: 45, labelValue: 1 });
  const volSlow = makeGzipVolume({ dims: [6, 6, 4], huValue: -500, labelValue: 1 });
  const volFast = makeGzipVolume({ dims: [5, 5, 5], huValue: 620, labelValue: 1 });
  const volBadDims = makeGzipVolume({ dims: [3, 3, 3], huValue: 100, labelValue: 1 });

  let releaseSlowFetch;
  const slowGate = new Promise((resolve) => {
    releaseSlowFetch = resolve;
  });

  const fetchedUrls = [];
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;

  const mockResponses = {
    'mem://init/ct': () => ({ ok: true, status: 200, arrayBuffer: async () => volInit.ctArrayBuffer }),
    'mem://init/label': () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => volInit.labelArrayBuffer,
    }),
    'mem://slow/ct': async () => {
      await slowGate;
      return { ok: true, status: 200, arrayBuffer: async () => volSlow.ctArrayBuffer };
    },
    'mem://slow/label': async () => {
      await slowGate;
      return { ok: true, status: 200, arrayBuffer: async () => volSlow.labelArrayBuffer };
    },
    'mem://fast/ct': () => ({ ok: true, status: 200, arrayBuffer: async () => volFast.ctArrayBuffer }),
    'mem://fast/label': () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => volFast.labelArrayBuffer,
    }),
    'mem://fail/ct': () => ({ ok: false, status: 500, arrayBuffer: async () => new ArrayBuffer(0) }),
    'mem://fail/label': () => ({ ok: false, status: 500, arrayBuffer: async () => new ArrayBuffer(0) }),
    'mem://baddims/ct': () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => volBadDims.ctArrayBuffer,
    }),
    'mem://baddims/label': () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => volBadDims.labelArrayBuffer,
    }),
  };

  try {
    globalThis.document = {
      createElement(tag) {
        return tag === 'canvas' ? createMockCanvas(240, 240) : null;
      },
    };
    globalThis.fetch = async (url, init) => {
      fetchedUrls.push({ url, signal: init?.signal || null });
      if (init?.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      const handler = mockResponses[url];
      if (!handler) {
        return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      }
      return await handler();
    };

    const canvas = createMockCanvas(240, 240);
    const viewer = await createCTViewer2D(canvas, {
      ctUrl: 'mem://init/ct',
      labelUrl: 'mem://init/label',
      meta: { dims: [4, 4, 4], spacingMm: [2, 2, 2], huRange: [-1000, 1000] },
      organsList: [{ id: 'higado', labelIndex: 1, colorHex: '#c45e3d' }],
      ww: 400,
      wl: 40,
      overlayMode: 'contour',
    });

    assert.deepEqual(viewer.getVolumeStats().dims, [4, 4, 4]);
    const initSample = viewer.sampleAtClientPos(120, 120);
    assert.equal(initSample.inBounds, true);
    assert.equal(initSample.organId, 'higado');
    assert.equal(initSample.hu, 45);

    // (a) Out-of-order concurrent loadVolume: Call A (slow) starts before Call B (fast)
    const callAPromise = viewer.loadVolume({
      ctUrl: 'mem://slow/ct',
      labelUrl: 'mem://slow/label',
      meta: { dims: [6, 6, 4], spacingMm: [1.5, 1.5, 2], huRange: [-1024, 1500] },
      organsList: [{ id: 'pulmon_sup_der', labelIndex: 1, colorHex: '#38bdf8' }],
      ww: 1500,
      wl: -600,
      overlayMode: 'contour',
    });

    const callBResult = await viewer.loadVolume({
      ctUrl: 'mem://fast/ct',
      labelUrl: 'mem://fast/label',
      meta: { dims: [5, 5, 5], spacingMm: [1, 1, 1], huRange: [0, 1200] },
      organsList: [{ id: 'cuerpo_calloso', labelIndex: 1, colorHex: '#a78bfa' }],
      ww: 850,
      wl: 450,
      overlayMode: 'fill',
    });

    assert.ok(callBResult, 'Fast call B must commit and return sliceInfo');
    assert.deepEqual(callBResult.dims, { nx: 5, ny: 5, nz: 5 });
    assert.equal(callBResult.ww, 850);
    assert.equal(callBResult.wl, 450);
    assert.equal(callBResult.overlayMode, 'fill');

    // Now resolve slow Call A after Call B has already committed
    releaseSlowFetch();
    const callAResult = await callAPromise;
    assert.equal(callAResult, null, 'Superseded slow Call A must resolve to null');

    // Verify Call B's volume, metadata, window/overlay, and organ catalog are completely intact
    assert.deepEqual(viewer.getVolumeStats().dims, [5, 5, 5]);
    assert.deepEqual(viewer.getVolumeStats().huRange, [0, 1200]);
    const afterRaceInfo = viewer.getSliceInfo();
    assert.equal(afterRaceInfo.ww, 850);
    assert.equal(afterRaceInfo.wl, 450);
    assert.equal(afterRaceInfo.overlayMode, 'fill');
    const afterRaceSample = viewer.sampleAtClientPos(120, 120);
    assert.equal(afterRaceSample.inBounds, true);
    assert.equal(afterRaceSample.organId, 'cuerpo_calloso');
    assert.equal(afterRaceSample.hu, 620);

    // (b) Failed loadVolume calls (HTTP 500, dimension mismatch, pre-aborted signal) must preserve prior volume & organ catalog
    await assert.rejects(
      viewer.loadVolume({
        ctUrl: 'mem://fail/ct',
        labelUrl: 'mem://fail/label',
        meta: { dims: [5, 5, 5], spacingMm: [1, 1, 1], huRange: [-1000, 2000] },
        organsList: [{ id: 'frontal', labelIndex: 1, colorHex: '#e2e8f0' }],
        ww: 2500,
        wl: 500,
        overlayMode: 'off',
      }),
      /HTTP 500/
    );

    await assert.rejects(
      viewer.loadVolume({
        ctUrl: 'mem://baddims/ct',
        labelUrl: 'mem://baddims/label',
        meta: { dims: [7, 7, 7], spacingMm: [1, 1, 1], huRange: [-1000, 2000] },
        organsList: [{ id: 'mandibula', labelIndex: 1, colorHex: '#f8fafc' }],
        ww: 2500,
        wl: 500,
        overlayMode: 'off',
      }),
      /Dimensiones inconsistentes/
    );

    const preAborted = new AbortController();
    preAborted.abort();
    const fetchCountBeforeAbort = fetchedUrls.length;
    const abortedResult = await viewer.loadVolume({
      ctUrl: 'mem://init/ct',
      labelUrl: 'mem://init/label',
      meta: { dims: [4, 4, 4], spacingMm: [2, 2, 2], huRange: [-1000, 1000] },
      organsList: [{ id: 'femur', labelIndex: 1, colorHex: '#cbd5e1' }],
      signal: preAborted.signal,
    });
    assert.equal(abortedResult, null);
    assert.equal(fetchedUrls.length, fetchCountBeforeAbort);

    // Prior volume and organ catalog (Call B) must remain untouched after all failures
    assert.deepEqual(viewer.getVolumeStats().dims, [5, 5, 5]);
    assert.deepEqual(viewer.getVolumeStats().huRange, [0, 1200]);
    const afterFailInfo = viewer.getSliceInfo();
    assert.equal(afterFailInfo.ww, 850);
    assert.equal(afterFailInfo.wl, 450);
    assert.equal(afterFailInfo.overlayMode, 'fill');
    const afterFailSample = viewer.sampleAtClientPos(120, 120);
    assert.equal(afterFailSample.inBounds, true);
    assert.equal(afterFailSample.organId, 'cuerpo_calloso');
    assert.equal(afterFailSample.hu, 620);
  } finally {
    if (origDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = origDocument;
    }
    globalThis.fetch = origFetch;
  }
});

test('index.html, src/main.js, src/regions_data.js, and src/organs_builder.js enforce multiregion UI, atomic load, dynamic intensity, and fallback contracts', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const [html, mainSrc, regionsSrc, organsBuilderSrc] = await Promise.all([
    fs.readFile(path.join(rootDir, 'index.html'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src/main.js'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src/regions_data.js'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src/organs_builder.js'), 'utf8'),
  ]);

  // Regions header comment lists all 10 regions
  const headerComment = regionsSrc.slice(0, 300);
  for (const label of [
    'Abdomen',
    'Tórax',
    'Cerebro',
    'MSK',
    'Cráneo',
    'Ext. Sup.',
    'Ext. Inf.',
    'RM Lumbar',
    'RM Abdomen',
    'RM Rodilla',
  ]) {
    assert.ok(headerComment.includes(label), `src/regions_data.js header missing "${label}"`);
  }

  // index.html exposes new dynamic multiregion IDs while preserving organListCount
  assert.match(html, /id="detailLandmarksLabel"/);
  assert.match(html, /id="organListTitle"/);
  assert.match(html, /id="organListCount"/);

  // main.js: Bug 1 attribution helper
  assert.match(mainSrc, /import\s*\{[\s\S]*formatRegionAttribution[\s\S]*\}\s*from\s*'\.\/regions_data\.js'/);
  assert.match(mainSrc, /formatRegionAttribution\(currentRegion,\s*currentCaseId\)/);

  // main.js: Bug 3 no hardcoded 'HU: —' anywhere and dynamic intensityLabel on out-of-bounds pointermove
  assert.equal(
    /['"]HU:\s*—['"]/.test(mainSrc),
    false,
    'src/main.js must not hardcode "HU: —"'
  );
  assert.match(
    mainSrc,
    /if\s*\(!sample\s*\|\|\s*!sample\.inBounds\)\s*\{[\s\S]*?activeRegionCfg\(\)\.intensityLabel[\s\S]*?ctHuReadout\.textContent\s*=\s*`\$\{intensityLbl\}:\s*—`/
  );

  // main.js: Bug 2 & Bug 4 atomic loadCase/setRegion, AbortController, regionTabs lock, and organSearch reset
  assert.match(mainSrc, /let\s+activeLoadController\s*=\s*null/);
  assert.match(mainSrc, /new\s+AbortController\(\)/);
  assert.match(mainSrc, /regionTabs\.forEach\(\(tab\)\s*=>\s*\{\s*tab\.disabled\s*=\s*true;\s*\}\)/);
  assert.match(mainSrc, /if\s*\(organSearch\)\s*\{\s*organSearch\.value\s*=\s*'';\s*\}/);

  const loadVolumeCallIdx = mainSrc.indexOf('ctViewer.loadVolume(');
  const engineSetRegionIdx = mainSrc.indexOf('engine.setRegion(regionId)');
  assert.ok(loadVolumeCallIdx > 0, 'Missing ctViewer.loadVolume call in src/main.js');
  assert.ok(engineSetRegionIdx > 0, 'Missing engine.setRegion(regionId) commit in src/main.js');
  assert.ok(
    engineSetRegionIdx > loadVolumeCallIdx,
    'engine.setRegion(regionId) must commit AFTER ctViewer.loadVolume resolves'
  );

  // main.js: Bug 6 dynamic branding fields
  assert.match(mainSrc, /document\.title\s*=\s*cfg\.pageTitle/);
  assert.match(mainSrc, /detailLandmarksLabel\.textContent\s*=\s*cfg\.landmarksLabel/);
  assert.match(mainSrc, /organListTitle\.textContent\s*=\s*cfg\.listTitle/);
  assert.match(mainSrc, /organSearch\.placeholder\s*=\s*cfg\.searchPlaceholder/);
  assert.match(mainSrc, /btnFocusOrgan\.textContent\s*=\s*cfg\.focusButtonLabel/);
  assert.match(mainSrc, /cfg\.hoverPrompt/);

  // organs_builder.js: Bug 5 metadata-driven + deterministic non-overlapping fallback (no [0, 0.6, 0] catch-all)
  assert.match(organsBuilderSrc, /function\s+resolveFallbackBox\s*\(/);
  assert.match(organsBuilderSrc, /meta\?\.organSlices/);
  assert.match(organsBuilderSrc, /meta\?\.worldBounds/);
  assert.match(organsBuilderSrc, /goldenAngle/);
  assert.equal(
    organsBuilderSrc.includes('[0, 0.6, 0, 0.05, 0.05, 0.05]'),
    false,
    'src/organs_builder.js must not fall back to a static [0, 0.6, 0, 0.05, 0.05, 0.05] stacking box'
  );
});

test('LUMBAR_MRI_ORGANS defines 15 lumbar MRI structures (1..15) and passes validateRegionDataset + LUMBAR_MRI_WINDOWS', () => {
  assert.equal(LUMBAR_MRI_ORGANS.length, 15);
  assert.deepEqual(
    LUMBAR_MRI_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 15 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(LUMBAR_MRI_ORGANS, LUMBAR_MRI_COMPARTMENTS);
  assert.equal(res.valid, true, `Lumbar MRI validation errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);

  assert.equal(Object.isFrozen(LUMBAR_MRI_WINDOWS), true);
  assert.ok(LUMBAR_MRI_WINDOWS.spine_t2);
  assert.equal(REGIONS.lumbar_mri.modality, 'mri');
  assert.equal(REGIONS.lumbar_mri.defaultWindow, 'spine_t2');
  assert.equal(REGIONS.lumbar_mri.defaultPlane, 'sagittal');

  assert.equal(getRegionOrganById('lumbar_mri', 'canal_espinal')?.labelIndex, 15);
  assert.equal(getRegionOrgansByCompartment('lumbar_mri', 'discos_intervertebrales').length, 7);
});

test('GameEngine setRegion("lumbar_mri") tracks 15 structures in isolated lumbar_mri storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');

  const lumbarState = engine.setRegion('lumbar_mri');
  assert.equal(lumbarState.region, 'lumbar_mri');
  assert.equal(lumbarState.mastery.totalCount, 15);
  assert.deepEqual(lumbarState.discoveredIds, []);

  const clickRes = engine.handleOrganClick('canal_espinal');
  assert.deepEqual(clickRes.state.discoveredIds, ['canal_espinal']);
  assert.ok(storage.getItem('abdo_tac_3d_lumbar_mri_progress_v1'));

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('lumbar_mri').discoveredIds, ['canal_espinal']);
});

test('cases_manifest.json lumbar_mri cases have valid MRI T2/label volumes, 15 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.lumbar_mri?.cases?.length >= 2);
  assert.equal(manifest.regions.lumbar_mri.defaultCaseId, 'spider_5');
  assert.deepEqual(
    manifest.regions.lumbar_mri.cases.map((c) => c.id),
    ['spider_5', 'spider_22']
  );

  const expectedLumbarIds = LUMBAR_MRI_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.lumbar_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'lumbar_mri');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} lumbar_mri voxelCount too small`);

    const volBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(volBuf.byteLength, voxelCount * 2, `${entry.id} lumbar_mri volume size mismatch`);
    const volInt16 = new Int16Array(volBuf.buffer, volBuf.byteOffset, voxelCount);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < volInt16.length; i += 1) {
      if (volInt16[i] < minVal) minVal = volInt16[i];
      if (volInt16[i] > maxVal) maxVal = volInt16[i];
    }
    assert.ok(minVal >= 0 && maxVal >= 900, `${entry.id} unexpected lumbar_mri range [${minVal}, ${maxVal}]`);
    assert.deepEqual([minVal, maxVal], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} lumbar_mri label size mismatch`);
    const counts = new Uint32Array(16);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 15, `${entry.id} unexpected lumbar_mri label ${lbl} > 15`);
      counts[lbl] += 1;
    }

    for (const organ of LUMBAR_MRI_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.vertebra_t11.axial > meta.organSlices.vertebra_t12.axial &&
        meta.organSlices.vertebra_t12.axial > meta.organSlices.vertebra_l1.axial &&
        meta.organSlices.vertebra_l1.axial > meta.organSlices.vertebra_l3.axial &&
        meta.organSlices.vertebra_l3.axial > meta.organSlices.vertebra_l5.axial &&
        meta.organSlices.vertebra_l5.axial > meta.organSlices.disco_l5_s1.axial,
      `${entry.id}: invalid lumbar MRI Z orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.canal_espinal.coronal > meta.organSlices.vertebra_l3.coronal &&
        meta.organSlices.canal_espinal.coronal > meta.organSlices.vertebra_l4.coronal,
      `${entry.id}: invalid lumbar MRI spinal canal AP Y orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} lumbar_mri GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedLumbarIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing lumbar_mri GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('ABDOMEN_MRI_ORGANS defines 13 abdominal MRI structures (1..13) and passes validateRegionDataset + ABDOMEN_MRI_WINDOWS', () => {
  assert.equal(ABDOMEN_MRI_ORGANS.length, 13);
  assert.deepEqual(
    ABDOMEN_MRI_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 13 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(ABDOMEN_MRI_ORGANS, ABDOMEN_MRI_COMPARTMENTS);
  assert.equal(res.valid, true, `Abdomen MRI validation errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);

  assert.equal(Object.isFrozen(ABDOMEN_MRI_WINDOWS), true);
  assert.ok(ABDOMEN_MRI_WINDOWS.abdomen_mri);
  assert.equal(REGIONS.abdomen_mri.modality, 'mri');
  assert.equal(REGIONS.abdomen_mri.defaultWindow, 'abdomen_mri');
  assert.equal(REGIONS.abdomen_mri.defaultPlane, 'axial');

  assert.equal(getRegionOrganById('abdomen_mri', 'higado')?.labelIndex, 1);
  assert.equal(getRegionOrgansByCompartment('abdomen_mri', 'vascular').length, 2);
});

test('GameEngine setRegion("abdomen_mri") tracks 13 structures in isolated abdomen_mri storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');

  const abdoMriState = engine.setRegion('abdomen_mri');
  assert.equal(abdoMriState.region, 'abdomen_mri');
  assert.equal(abdoMriState.mastery.totalCount, 13);
  assert.deepEqual(abdoMriState.discoveredIds, []);

  const clickRes = engine.handleOrganClick('bazo');
  assert.deepEqual(clickRes.state.discoveredIds, ['bazo']);
  assert.ok(storage.getItem('abdo_tac_3d_abdomen_mri_progress_v1'));

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('abdomen_mri').discoveredIds, ['bazo']);
});

test('cases_manifest.json abdomen_mri cases have valid MRI T1/label volumes, 13 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.abdomen_mri?.cases?.length >= 2);
  assert.equal(manifest.regions.abdomen_mri.defaultCaseId, 'amos_0554');
  assert.deepEqual(
    manifest.regions.abdomen_mri.cases.map((c) => c.id),
    ['amos_0554', 'amos_0590']
  );

  const expectedAbdoMriIds = ABDOMEN_MRI_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.abdomen_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'abdomen_mri');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} abdomen_mri voxelCount too small`);

    const volBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(volBuf.byteLength, voxelCount * 2, `${entry.id} abdomen_mri volume size mismatch`);
    const volInt16 = new Int16Array(volBuf.buffer, volBuf.byteOffset, voxelCount);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < volInt16.length; i += 1) {
      if (volInt16[i] < minVal) minVal = volInt16[i];
      if (volInt16[i] > maxVal) maxVal = volInt16[i];
    }
    assert.ok(minVal >= 0 && maxVal >= 900, `${entry.id} unexpected abdomen_mri range [${minVal}, ${maxVal}]`);
    assert.deepEqual([minVal, maxVal], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} abdomen_mri label size mismatch`);
    const counts = new Uint32Array(14);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 13, `${entry.id} unexpected abdomen_mri label ${lbl} > 13`);
      counts[lbl] += 1;
    }

    for (const organ of ABDOMEN_MRI_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // X orientation (Right < Left)
    assert.ok(
      meta.organSlices.higado.sagittal < meta.organSlices.bazo.sagittal &&
        meta.organSlices.rinon_derecho.sagittal < meta.organSlices.rinon_izquierdo.sagittal &&
        meta.organSlices.suprarrenal_derecha.sagittal < meta.organSlices.suprarrenal_izquierda.sagittal,
      `${entry.id}: invalid abdomen MRI right/left X orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.estomago.coronal < meta.organSlices.rinon_izquierdo.coronal &&
        meta.organSlices.pancreas.coronal < meta.organSlices.aorta.coronal,
      `${entry.id}: invalid abdomen MRI AP Y orientation`
    );

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.esofago.axial > meta.organSlices.duodeno.axial &&
        meta.organSlices.higado.axial > meta.organSlices.rinon_derecho.axial,
      `${entry.id}: invalid abdomen MRI IS Z orientation`
    );

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} abdomen_mri GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedAbdoMriIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing abdomen_mri GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('KNEE_MRI_ORGANS defines 16 knee MRI structures (1..16) and passes validateRegionDataset + KNEE_MRI_WINDOWS', () => {
  assert.equal(KNEE_MRI_ORGANS.length, 16);
  assert.deepEqual(
    KNEE_MRI_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 16 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(KNEE_MRI_ORGANS, KNEE_MRI_COMPARTMENTS);
  assert.equal(res.valid, true, `Knee MRI validation errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);

  assert.equal(Object.isFrozen(KNEE_MRI_WINDOWS), true);
  assert.ok(KNEE_MRI_WINDOWS.knee_t1);
  assert.equal(REGIONS.knee_mri.modality, 'mri');
  assert.equal(REGIONS.knee_mri.defaultWindow, 'knee_t1');
  assert.equal(REGIONS.knee_mri.defaultPlane, 'sagittal');

  assert.equal(getRegionOrganById('knee_mri', 'ligamento_cruzado_anterior')?.labelIndex, 11);
  assert.equal(getRegionOrgansByCompartment('knee_mri', 'huesos_rodilla').length, 4);
  assert.equal(getRegionOrgansByCompartment('knee_mri', 'cartilago_articular').length, 4);
  assert.equal(getRegionOrgansByCompartment('knee_mri', 'meniscos').length, 2);
  assert.equal(getRegionOrgansByCompartment('knee_mri', 'ligamentos_tendones').length, 6);
});

test('GameEngine setRegion("knee_mri") tracks 16 structures in isolated knee_mri storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');

  const kneeState = engine.setRegion('knee_mri');
  assert.equal(kneeState.region, 'knee_mri');
  assert.equal(kneeState.mastery.totalCount, 16);
  assert.deepEqual(kneeState.discoveredIds, []);

  const clickRes = engine.handleOrganClick('ligamento_cruzado_anterior');
  assert.deepEqual(clickRes.state.discoveredIds, ['ligamento_cruzado_anterior']);
  assert.ok(storage.getItem('abdo_tac_3d_knee_mri_progress_v1'));

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('knee_mri').discoveredIds, ['ligamento_cruzado_anterior']);
});

test('cases_manifest.json knee_mri cases have valid MRI 3D/label volumes, 16 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.knee_mri?.cases?.length >= 2);
  assert.equal(manifest.regions.knee_mri.defaultCaseId, 'oks003');
  assert.deepEqual(
    manifest.regions.knee_mri.cases.map((c) => c.id),
    ['oks003', 'oks008']
  );

  const expectedKneeIds = KNEE_MRI_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.knee_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'knee_mri');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} knee_mri voxelCount too small`);

    const volBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(volBuf.byteLength, voxelCount * 2, `${entry.id} knee_mri volume size mismatch`);
    const volInt16 = new Int16Array(volBuf.buffer, volBuf.byteOffset, voxelCount);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < volInt16.length; i += 1) {
      if (volInt16[i] < minVal) minVal = volInt16[i];
      if (volInt16[i] > maxVal) maxVal = volInt16[i];
    }
    assert.ok(minVal >= 0 && maxVal >= 900, `${entry.id} unexpected knee_mri range [${minVal}, ${maxVal}]`);
    assert.deepEqual([minVal, maxVal], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} knee_mri label size mismatch`);
    const counts = new Uint32Array(17);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 16, `${entry.id} unexpected knee_mri label ${lbl} > 16`);
      counts[lbl] += 1;
    }

    for (const organ of KNEE_MRI_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.tendon_cuadriceps.axial > meta.organSlices.femur_distal.axial &&
        meta.organSlices.femur_distal.axial > meta.organSlices.menisco_medial.axial &&
        meta.organSlices.menisco_medial.axial > meta.organSlices.tibia_proximal.axial &&
        meta.organSlices.tibia_proximal.axial > meta.organSlices.perone_proximal.axial &&
        meta.organSlices.tendon_cuadriceps.axial > meta.organSlices.rotula.axial &&
        meta.organSlices.rotula.axial > meta.organSlices.tendon_rotuliano.axial &&
        meta.organSlices.femur_distal.axial > meta.organSlices.cartilago_femoral.axial &&
        meta.organSlices.cartilago_femoral.axial > meta.organSlices.cartilago_tibial_medial.axial &&
        meta.organSlices.cartilago_tibial_medial.axial > meta.organSlices.tibia_proximal.axial,
      `${entry.id}: invalid knee MRI IS Z orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.rotula.coronal < meta.organSlices.cartilago_rotuliano.coronal &&
        meta.organSlices.cartilago_rotuliano.coronal < meta.organSlices.femur_distal.coronal &&
        meta.organSlices.tendon_rotuliano.coronal < meta.organSlices.ligamento_cruzado_anterior.coronal &&
        meta.organSlices.tendon_rotuliano.coronal < meta.organSlices.ligamento_cruzado_posterior.coronal,
      `${entry.id}: invalid knee MRI AP Y orientation`
    );

    // X orientation (side-aware Medial/Lateral)
    if (meta.side === 'left') {
      assert.ok(
        meta.organSlices.menisco_medial.sagittal < meta.organSlices.menisco_lateral.sagittal &&
          meta.organSlices.ligamento_colateral_medial.sagittal <
            meta.organSlices.ligamento_colateral_lateral.sagittal &&
          meta.organSlices.tibia_proximal.sagittal < meta.organSlices.perone_proximal.sagittal,
        `${entry.id}: invalid left knee RL X orientation`
      );
    } else {
      assert.ok(
        meta.organSlices.menisco_lateral.sagittal < meta.organSlices.menisco_medial.sagittal &&
          meta.organSlices.ligamento_colateral_lateral.sagittal <
            meta.organSlices.ligamento_colateral_medial.sagittal &&
          meta.organSlices.perone_proximal.sagittal < meta.organSlices.tibia_proximal.sagittal,
        `${entry.id}: invalid right knee RL X orientation`
      );
    }

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} knee_mri GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedKneeIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing knee_mri GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('SHOULDER_MRI_ORGANS defines 14 shoulder MRI structures (1..14) and passes validateRegionDataset + SHOULDER_MRI_WINDOWS', () => {
  assert.equal(SHOULDER_MRI_ORGANS.length, 14);
  assert.deepEqual(
    SHOULDER_MRI_ORGANS.map((o) => o.labelIndex),
    Array.from({ length: 14 }, (_, i) => i + 1)
  );
  const res = validateRegionDataset(SHOULDER_MRI_ORGANS, SHOULDER_MRI_COMPARTMENTS);
  assert.equal(res.valid, true, `Shoulder MRI validation errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);

  assert.equal(Object.isFrozen(SHOULDER_MRI_WINDOWS), true);
  assert.ok(SHOULDER_MRI_WINDOWS.shoulder_mri);
  assert.equal(REGIONS.shoulder_mri.modality, 'mri');
  assert.equal(REGIONS.shoulder_mri.defaultWindow, 'shoulder_mri');
  assert.equal(REGIONS.shoulder_mri.defaultPlane, 'coronal');

  assert.equal(getRegionOrganById('shoulder_mri', 'supraespinoso')?.labelIndex, 4);
  assert.equal(getRegionOrgansByCompartment('shoulder_mri', 'oseo_hombro').length, 3);
  assert.equal(getRegionOrgansByCompartment('shoulder_mri', 'manguito_rotador').length, 3);
  assert.equal(getRegionOrgansByCompartment('shoulder_mri', 'musculos_hombro').length, 5);
  assert.equal(getRegionOrgansByCompartment('shoulder_mri', 'relaciones_toracicas').length, 3);
});

test('GameEngine setRegion("shoulder_mri") tracks 14 structures in isolated shoulder_mri storage', () => {
  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });

  engine.handleOrganClick('higado');

  const shoulderState = engine.setRegion('shoulder_mri');
  assert.equal(shoulderState.region, 'shoulder_mri');
  assert.equal(shoulderState.mastery.totalCount, 14);
  assert.deepEqual(shoulderState.discoveredIds, []);

  const clickRes = engine.handleOrganClick('supraespinoso');
  assert.deepEqual(clickRes.state.discoveredIds, ['supraespinoso']);
  assert.ok(storage.getItem('abdo_tac_3d_shoulder_mri_progress_v1'));

  assert.deepEqual(engine.setRegion('abdomen').discoveredIds, ['higado']);
  assert.deepEqual(engine.setRegion('shoulder_mri').discoveredIds, ['supraespinoso']);
});

test('cases_manifest.json shoulder_mri cases have valid MRI 3D/label volumes, 14 structures > 0 voxels, orientation, and GLB < 3 MB', async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  assert.ok(manifest.regions?.shoulder_mri?.cases?.length >= 2);
  assert.equal(manifest.regions.shoulder_mri.defaultCaseId, 's1185');
  assert.deepEqual(
    manifest.regions.shoulder_mri.cases.map((c) => c.id),
    ['s1185', 's0948']
  );

  const expectedShoulderIds = SHOULDER_MRI_ORGANS.map((o) => o.id);

  for (const entry of manifest.regions.shoulder_mri.cases) {
    const meta = JSON.parse(await fs.readFile(path.resolve(rootDir, entry.metaUrl), 'utf8'));
    assert.equal(meta.caseId, entry.id);
    assert.equal(meta.region, 'shoulder_mri');
    const [nx, ny, nz] = meta.dims;
    const voxelCount = nx * ny * nz;
    assert.ok(voxelCount > 2000000, `${entry.id} shoulder_mri voxelCount too small`);

    const volBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.ctUrl)));
    assert.equal(volBuf.byteLength, voxelCount * 2, `${entry.id} shoulder_mri volume size mismatch`);
    const volInt16 = new Int16Array(volBuf.buffer, volBuf.byteOffset, voxelCount);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < volInt16.length; i += 1) {
      if (volInt16[i] < minVal) minVal = volInt16[i];
      if (volInt16[i] > maxVal) maxVal = volInt16[i];
    }
    assert.ok(minVal >= 0 && maxVal >= 900, `${entry.id} unexpected shoulder_mri range [${minVal}, ${maxVal}]`);
    assert.deepEqual([minVal, maxVal], meta.huRange);

    const labelBuf = zlib.gunzipSync(await fs.readFile(path.resolve(rootDir, entry.labelUrl)));
    assert.equal(labelBuf.byteLength, voxelCount, `${entry.id} shoulder_mri label size mismatch`);
    const counts = new Uint32Array(15);
    for (let i = 0; i < labelBuf.length; i += 1) {
      const lbl = labelBuf[i];
      assert.ok(lbl <= 14, `${entry.id} unexpected shoulder_mri label ${lbl} > 14`);
      counts[lbl] += 1;
    }

    for (const organ of SHOULDER_MRI_ORGANS) {
      assert.ok(counts[organ.labelIndex] > 0, `${entry.id}: label ${organ.labelIndex} (${organ.id}) = 0`);
      assert.equal(meta.labelToId[String(organ.labelIndex)], organ.id);
      assert.equal(meta.organSlices[organ.id]?.voxels, counts[organ.labelIndex]);
    }

    // Z orientation (Inferior < Superior)
    assert.ok(
      meta.organSlices.clavicula.axialRange[1] > meta.organSlices.humero_proximal.axialRange[1] &&
        meta.organSlices.clavicula.axialRange[0] > meta.organSlices.humero_proximal.axialRange[0] &&
        meta.organSlices.supraespinoso.axial > meta.organSlices.infraespinoso.axial &&
        meta.organSlices.supraespinoso.axial > meta.organSlices.subescapular.axial &&
        meta.organSlices.elevador_escapula.axial > meta.organSlices.dorsal_ancho.axial &&
        meta.organSlices.trapecio.axial > meta.organSlices.dorsal_ancho.axial &&
        meta.organSlices.deltoides.axial > meta.organSlices.dorsal_ancho.axial,
      `${entry.id}: invalid shoulder MRI IS Z orientation`
    );

    // Y orientation (Anterior < Posterior)
    assert.ok(
      meta.organSlices.clavicula.coronal < meta.organSlices.escapula.coronal &&
        meta.organSlices.subescapular.coronal < meta.organSlices.infraespinoso.coronal &&
        meta.organSlices.clavicula.coronal < meta.organSlices.trapecio.coronal,
      `${entry.id}: invalid shoulder MRI AP Y orientation`
    );

    // X orientation (side-aware Right < Left)
    if (meta.side === 'right') {
      assert.ok(
        meta.organSlices.deltoides.sagittal < meta.organSlices.humero_proximal.sagittal &&
          meta.organSlices.humero_proximal.sagittal < meta.organSlices.escapula.sagittal &&
          meta.organSlices.escapula.sagittal < meta.organSlices.columna_cervicotoracica.sagittal &&
          meta.organSlices.humero_proximal.sagittal < meta.organSlices.clavicula.sagittal &&
          meta.organSlices.humero_proximal.sagittal < meta.organSlices.vertice_pulmonar.sagittal,
        `${entry.id}: invalid right shoulder RL X orientation`
      );
    } else {
      assert.ok(
        meta.organSlices.columna_cervicotoracica.sagittal < meta.organSlices.escapula.sagittal &&
          meta.organSlices.escapula.sagittal < meta.organSlices.humero_proximal.sagittal &&
          meta.organSlices.humero_proximal.sagittal < meta.organSlices.deltoides.sagittal &&
          meta.organSlices.clavicula.sagittal < meta.organSlices.humero_proximal.sagittal &&
          meta.organSlices.vertice_pulmonar.sagittal < meta.organSlices.humero_proximal.sagittal,
        `${entry.id}: invalid left shoulder RL X orientation`
      );
    }

    const glbBuf = await fs.readFile(path.resolve(rootDir, entry.glbUrl));
    assert.ok(glbBuf.byteLength < 3 * 1024 * 1024, `${entry.id} shoulder_mri GLB exceeds 3 MB`);
    assert.equal(glbBuf.readUInt32LE(0), 0x46546c67, `${entry.id} invalid GLB magic`);
    const jsonChunkLen = glbBuf.readUInt32LE(12);
    assert.equal(glbBuf.readUInt32LE(16), 0x4e4f534a, `${entry.id} expected JSON GLB chunk`);
    const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
    const nodeByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));
    for (const id of [...expectedShoulderIds, 'esqueleto_ref']) {
      const node = nodeByName.get(id);
      assert.ok(node, `${entry.id}: missing shoulder_mri GLB node "${id}"`);
      assert.equal(typeof node.mesh, 'number');
    }
  }
});

test('xray_projector physics DRR handles table removal, 0/45/90/315 projections, overlap bitmasks, salience priority, and all 4 presets', () => {
  assert.deepEqual(XRAY_PROJECTIONS, { frontal: 0, oad: 45, lateral: 90, oai: 315 });
  assert.equal(resolveProjectionPresetName(0, 'PA'), 'PA');
  assert.equal(resolveProjectionPresetName(0, 'AP'), 'AP');
  assert.equal(resolveProjectionPresetName(45, 'PA'), 'OAD');
  assert.equal(resolveProjectionPresetName(90, 'PA'), 'Lat');
  assert.equal(resolveProjectionPresetName(315, 'PA'), 'OAI');
  assert.equal(resolveProjectionPresetName(25, 'PA'), 'Obl');

  const dims = [16, 30, 12];
  const spacingMm = [2, 2, 2];
  const [nx, ny, nz] = dims;
  const total = nx * ny * nz;
  const ctData = new Int16Array(total).fill(-1000);
  const labelData = new Uint8Array(total);

  const setVox = (x, y, z, hu, lbl = 0) => {
    const idx = (z * ny + y) * nx + x;
    ctData[idx] = hu;
    labelData[idx] = lbl;
  };

  // Anterior lung-like soft/air organ (label 1, -700 HU) + posterior dense cortical bone (label 2, +900 HU)
  // along the exact same ray (x=7..8, z=5..6)
  for (let z = 4; z <= 7; z++) {
    for (let x = 6; x <= 9; x++) {
      for (let y = 3; y <= 6; y++) {
        setVox(x, y, z, -700, 1);
      }
      for (let y = 7; y <= 10; y++) {
        setVox(x, y, z, 900, 2);
      }
    }
  }
  // Simulated posterior CT table separated by an air gap at y=24..27
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      for (let y = 24; y <= 27; y++) {
        setVox(x, y, z, 300, 0);
      }
    }
  }

  const cutoff = detectPosteriorTableY(ctData, labelData, dims);
  assert.ok(cutoff > 10 && cutoff <= 24, `expected couch cutoff in (10..24], got ${cutoff}`);

  // Compare with continuous posterior tissue (no air gap) -> must NOT cut off
  const noTableCt = new Int16Array(total).fill(-1000);
  const noTableLbl = new Uint8Array(total);
  for (let z = 2; z < nz - 2; z++) {
    for (let x = 4; x < nx - 4; x++) {
      for (let y = 4; y < ny - 1; y++) {
        noTableCt[(z * ny + y) * nx + x] = 40;
      }
    }
  }
  assert.equal(detectPosteriorTableY(noTableCt, noTableLbl, dims), ny);

  const p0 = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 0,
    yTableCutoff: cutoff,
  });
  assert.equal(p0.projW, nx);
  assert.equal(p0.projH, nz);
  const centerIdx = (nz - 1 - 5) * nx + 7;
  assert.equal(pixelHasLabel(p0, centerIdx, 1), true);
  assert.equal(pixelHasLabel(p0, centerIdx, 2), true);
  // Dense bone (label 2) must dominate lung/soft tissue (label 1) as primaryLabel
  assert.equal(p0.primaryLabel[centerIdx], 2);
  assert.deepEqual(getOverlappingLabelsAt(p0, centerIdx), [2, 1]);

  const p90 = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 90,
    yTableCutoff: cutoff,
  });
  assert.equal(p90.projW, ny);
  assert.equal(p90.projH, nz);
  // Stripped table rows (y >= cutoff) must produce zero projection in Lateral
  const couchLatIdx = (nz - 1 - 5) * ny + 25;
  assert.equal(p90.softProj[couchLatIdx], 0);
  assert.equal(p90.boneProj[couchLatIdx], 0);

  for (const ang of [45, 315]) {
    const pObl = computeRadiographProjection({
      ctData,
      labelData,
      dims,
      spacingMm,
      angleDeg: ang,
      yTableCutoff: cutoff,
    });
    assert.ok(pObl.projW > nx && pObl.projH === nz);
    assert.ok(pObl.primaryLabel.some((l) => l === 2));
  }

  assert.deepEqual(XRAY_PROJECTION_PRESETS, {
    frontal: { angleDeg: 0, tiltDeg: 0 },
    oad: { angleDeg: 45, tiltDeg: 0 },
    lateral: { angleDeg: 90, tiltDeg: 0 },
    oai: { angleDeg: 315, tiltDeg: 0 },
    axial: { angleDeg: 0, tiltDeg: 270 },
  });
  for (const [deg, expected] of [
    [0, 'Neutro'],
    [30, 'Cran'],
    [90, 'Sup'],
    [135, 'Post-S'],
    [180, 'Inv'],
    [225, 'Post-I'],
    [270, 'Inf'],
    [315, 'Caud'],
  ]) {
    assert.equal(resolveTiltPresetName(deg), expected);
  }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [aDeg, tDeg] of [
    [0, 270],
    [45, 30],
  ]) {
    const basis = computeProjectionBasis(aDeg, tDeg);
    assert.ok(Math.abs(dot3(basis.u, basis.u) - 1) < 1e-6);
    assert.ok(Math.abs(dot3(basis.v, basis.v) - 1) < 1e-6);
    assert.ok(Math.abs(dot3(basis.d, basis.d) - 1) < 1e-6);
    assert.ok(Math.abs(dot3(basis.u, basis.v)) < 1e-6);
    assert.ok(Math.abs(dot3(basis.u, basis.d)) < 1e-6);
    assert.ok(Math.abs(dot3(basis.v, basis.d)) < 1e-6);
  }
  const bAxial = computeProjectionBasis(0, 270);
  assert.ok(Math.abs(bAxial.u[0] - 1) < 1e-6 && Math.abs(bAxial.u[1]) < 1e-6 && Math.abs(bAxial.u[2]) < 1e-6);
  assert.ok(Math.abs(bAxial.v[0]) < 1e-6 && Math.abs(bAxial.v[1] - 1) < 1e-6 && Math.abs(bAxial.v[2]) < 1e-6);
  assert.ok(Math.abs(bAxial.d[0]) < 1e-6 && Math.abs(bAxial.d[1]) < 1e-6 && Math.abs(bAxial.d[2] - 1) < 1e-6);

  assert.deepEqual(getProjectionEdgeLabels(0, 90), { left: 'D', right: 'I', top: 'P', bottom: 'A' });
  assert.deepEqual(getProjectionEdgeLabels(0, 270), { left: 'D', right: 'I', top: 'A', bottom: 'P' });

  const pTilt0_30 = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 0,
    tiltDeg: 30,
    yTableCutoff: cutoff,
  });
  assert.equal(pTilt0_30.projW, nx);
  assert.ok(pTilt0_30.projH > 0);
  assert.ok(pTilt0_30.primaryLabel.some((l) => l === 2));

  const pAxial270 = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 0,
    tiltDeg: 270,
    yTableCutoff: cutoff,
  });
  assert.equal(pAxial270.projW, nx);
  assert.equal(pAxial270.projH, ny);
  assert.deepEqual(pAxial270.edgeLabels, { left: 'D', right: 'I', top: 'A', bottom: 'P' });
  assert.ok(pAxial270.primaryLabel.some((l) => l === 2));
  const couchAxIdx = 25 * nx + 7;
  assert.equal(pAxial270.softProj[couchAxIdx], 0);
  assert.equal(pAxial270.boneProj[couchAxIdx], 0);

  const pSup90 = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 0,
    tiltDeg: 90,
    yTableCutoff: cutoff,
  });
  assert.equal(pSup90.projW, nx);
  assert.equal(pSup90.projH, ny);
  assert.deepEqual(pSup90.edgeLabels, { left: 'D', right: 'I', top: 'P', bottom: 'A' });

  const pLatTilt = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 90,
    tiltDeg: 30,
    yTableCutoff: cutoff,
  });
  assert.ok(pLatTilt.projW > 0 && pLatTilt.projH > 0);
  assert.ok(pLatTilt.primaryLabel.some((l) => l === 2));

  const pDualObl = computeRadiographProjection({
    ctData,
    labelData,
    dims,
    spacingMm,
    angleDeg: 45,
    tiltDeg: 30,
    yTableCutoff: cutoff,
  });
  assert.ok(pDualObl.projW > 0 && pDualObl.projH > 0);
  assert.ok(pDualObl.primaryLabel.some((l) => l === 2));

  // Test all 4 presets including inversion polarity flip
  const rStd = renderRadiographGrayscale(p0, 'rx_standard');
  const rBone = renderRadiographGrayscale(p0, 'rx_bone');
  const rPen = renderRadiographGrayscale(p0, 'rx_penetrated');
  const rInv = renderRadiographGrayscale(p0, 'rx_inverted');
  const cornerIdx = 0; // Air background
  for (const r of [rStd, rBone, rPen, rInv]) {
    assert.equal(r.gray.length, nx * nz);
    assert.equal(r.attenuationPct.length, nx * nz);
  }
  assert.ok(rStd.gray[centerIdx] > rStd.gray[cornerIdx], 'Standard DRR: bone must be brighter than air');
  assert.ok(rInv.gray[centerIdx] < rInv.gray[cornerIdx], 'Inverted DRR: bone must be darker than background');
  assert.ok(rStd.attenuationPct[centerIdx] > 50);
});

test('createCTViewer2D supports xray viewerMode, projection/angle navigation, overlapping samples, and atomic rollback', async () => {
  const ctx = {
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData() {},
    save() {},
    restore() {},
    fillRect() {},
    drawImage() {},
    strokeRect() {},
    beginPath() {},
    rect() {},
    clip() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    strokeText() {},
    fillText() {},
  };
  const canvas = {
    width: 240,
    height: 240,
    clientWidth: 240,
    clientHeight: 240,
    parentElement: null,
    getContext(type) {
      return type === '2d' ? ctx : null;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: canvas.width, height: canvas.height };
    },
  };

  const dims = [8, 10, 8];
  const [nx, ny, nz] = dims;
  const count = nx * ny * nz;
  const ct = new Int16Array(count).fill(-1000);
  const labels = new Uint8Array(count);
  for (let z = 1; z < 7; z++) {
    for (let x = 1; x < 7; x++) {
      for (let y = 1; y <= 4; y++) {
        const i = (z * ny + y) * nx + x;
        ct[i] = -500;
        labels[i] = 1;
      }
      for (let y = 5; y <= 8; y++) {
        const i = (z * ny + y) * nx + x;
        ct[i] = 850;
        labels[i] = 2;
      }
    }
  }
  const ctGz = zlib.gzipSync(Buffer.from(ct.buffer, ct.byteOffset, ct.byteLength));
  const labelGz = zlib.gzipSync(Buffer.from(labels.buffer, labels.byteOffset, labels.byteLength));
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;

  globalThis.document = {
    createElement() {
      return {
        width: 240,
        height: 240,
        getContext(t) {
          return t === '2d' ? ctx : null;
        },
      };
    },
  };
  globalThis.fetch = async (url) => {
    if (url === 'mem://rx/ct') {
      return new Response(ctGz.buffer.slice(ctGz.byteOffset, ctGz.byteOffset + ctGz.byteLength), { status: 200 });
    }
    if (url === 'mem://rx/label') {
      return new Response(
        labelGz.buffer.slice(labelGz.byteOffset, labelGz.byteOffset + labelGz.byteLength),
        { status: 200 }
      );
    }
    return new Response(null, { status: 404 });
  };

  try {
    const viewer = await createCTViewer2D(canvas, {
      ctUrl: 'mem://rx/ct',
      labelUrl: 'mem://rx/label',
      meta: { dims, spacingMm: [2, 2, 2], huRange: [-1000, 850] },
      organsList: [
        { id: 'pulmon_sup_der', labelIndex: 1, colorHex: '#38bdf8' },
        { id: 'aorta_toracica', labelIndex: 2, colorHex: '#ef4444' },
      ],
      viewerMode: 'xray',
      xrayAngleDeg: 0,
      xrayPresetKey: 'rx_standard',
      xrayFrontalLabel: 'PA',
    });

    let info = viewer.getSliceInfo();
    assert.equal(info.viewerMode, 'xray');
    assert.equal(info.xrayAngleDeg, 0);
    assert.equal(info.maxIndex, 71);

    info = viewer.setXrayProjection('lateral');
    assert.equal(info.xrayAngleDeg, 90);
    info = viewer.stepSlice(1);
    assert.equal(info.xrayAngleDeg, 95);
    assert.equal(info.xrayTiltDeg, 0);
    assert.equal(info.tiltIndex, 0);

    info = viewer.setXrayTilt(30);
    assert.equal(info.xrayTiltDeg, 30);
    assert.equal(info.tiltIndex, 6);

    info = viewer.stepXrayTilt(-35);
    assert.equal(info.xrayTiltDeg, 355);
    assert.equal(info.tiltIndex, 71);

    info = viewer.setXrayProjection('axial');
    assert.equal(info.xrayAngleDeg, 0);
    assert.equal(info.xrayTiltDeg, 270);

    info = viewer.setXrayProjection('frontal');
    assert.equal(info.xrayAngleDeg, 0);
    assert.equal(info.xrayTiltDeg, 0);

    info = viewer.setViewerMode('xray', { angleDeg: 45, tiltDeg: 30 });
    assert.equal(info.xrayAngleDeg, 45);
    assert.equal(info.xrayTiltDeg, 30);

    viewer.setXrayProjection('frontal');
    const centerSample = viewer.sampleAtClientPos(120, 120);
    assert.equal(centerSample.inBounds, true);
    assert.ok(Array.isArray(centerSample.overlappingIds));
    assert.ok(centerSample.overlappingIds.includes('aorta_toracica'));
    assert.ok(centerSample.overlappingIds.includes('pulmon_sup_der'));
    assert.ok(Number.isFinite(centerSample.attenuationPct) && centerSample.attenuationPct > 0);

    assert.equal(viewer.setXrayPreset('rx_inverted'), 'rx_inverted');
    assert.equal(viewer.setViewerMode('slice').viewerMode, 'slice');
    assert.equal(viewer.setViewerMode('xray').viewerMode, 'xray');

    await assert.rejects(
      viewer.loadVolume({
        ctUrl: 'mem://rx/missing',
        labelUrl: 'mem://rx/label',
        meta: { dims, spacingMm: [2, 2, 2], huRange: [-1000, 850] },
        viewerMode: 'slice',
      }),
      /404/
    );
    assert.equal(viewer.getViewerMode(), 'xray');
  } finally {
    if (origDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = origDocument;
    }
    globalThis.fetch = origFetch;
  }
});

test('XRAY_WINDOWS, all 6 RX regions, isolated GameEngine storage, and cases_manifest.json RX entries are valid', async () => {
  assert.equal(Object.isFrozen(XRAY_WINDOWS), true);
  assert.deepEqual(Object.keys(XRAY_WINDOWS), [
    'rx_standard',
    'rx_bone',
    'rx_penetrated',
    'rx_inverted',
  ]);
  for (const w of Object.values(XRAY_WINDOWS)) {
    assert.equal(Object.isFrozen(w), true);
    assert.ok(XRAY_PRESETS[w.xrayPreset], `Missing XRAY_PRESETS.${w.xrayPreset}`);
  }

  const rxRegions = [
    { id: 'thorax_xray', expectedCount: 15, sampleOrgan: 'aorta_toracica', defaultAngle: 0 },
    { id: 'abdomen_xray', expectedCount: 18, sampleOrgan: 'higado', defaultAngle: 0 },
    { id: 'msk_xray', expectedCount: 31, sampleOrgan: 'columna_toracica_med', defaultAngle: 0 },
    { id: 'skull_xray', expectedCount: 22, sampleOrgan: 'mandibula', defaultAngle: 90 },
    { id: 'upper_limb_xray', expectedCount: 23, sampleOrgan: 'humero', defaultAngle: 0 },
    { id: 'lower_limb_xray', expectedCount: 22, sampleOrgan: 'femur', defaultAngle: 0 },
  ];

  const storage = createMemoryStorage();
  const engine = createGameEngine({ storage });
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(testDir, '..');
  const manifest = JSON.parse(
    await fs.readFile(path.join(rootDir, 'assets/cases_manifest.json'), 'utf8')
  );

  for (const spec of rxRegions) {
    const cfg = REGIONS[spec.id];
    assert.ok(cfg, `Missing REGIONS.${spec.id}`);
    assert.equal(cfg.modality, 'xray');
    assert.equal(cfg.defaultAngle, spec.defaultAngle);
    assert.equal(cfg.organs.length, spec.expectedCount);
    const valRes = validateRegionDataset(cfg.organs, cfg.compartments);
    assert.equal(valRes.valid, true, `${spec.id} validation failed: ${valRes.errors.join('; ')}`);

    const state = engine.setRegion(spec.id);
    assert.equal(state.mastery.totalCount, spec.expectedCount);
    engine.handleOrganClick(spec.sampleOrgan);
    assert.ok(storage.getItem(cfg.storageKey), `${spec.id} did not write isolated storageKey`);

    const block = manifest.regions?.[spec.id];
    assert.ok(block && Array.isArray(block.cases) && block.cases.length >= 2, `Missing manifest cases for ${spec.id}`);
    for (const c of block.cases) {
      for (const field of ['metaUrl', 'ctUrl', 'labelUrl', 'glbUrl']) {
        const st = await fs.stat(path.resolve(rootDir, c[field]));
        assert.ok(st.size > 0, `${spec.id} (${c.id}) missing file ${c[field]}`);
      }
    }
  }
});

