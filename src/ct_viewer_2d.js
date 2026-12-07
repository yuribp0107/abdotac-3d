import { applyWindowLevel, getOrganByLabel } from './abdomen_data.js';
import {
  XRAY_PROJECTIONS,
  XRAY_PROJECTION_PRESETS,
  XRAY_PRESETS,
  buildAttenuationLuts,
  detectPosteriorTableY,
  computeRadiographProjection,
  renderRadiographGrayscale,
  pixelHasLabel,
  getOverlappingLabelsAt,
  normalizeAngleDeg,
} from './xray_projector.js';

const PLANES = ['axial', 'coronal', 'sagittal'];
const OVERLAY_MODES = ['off', 'contour', 'fill'];
const HU_MIN = -1024;
const HU_LUT_SIZE = 4096;

function parseHexColor(colorHex, fallback = [56, 189, 248]) {
  if (typeof colorHex === 'number' && Number.isFinite(colorHex)) {
    return [(colorHex >> 16) & 255, (colorHex >> 8) & 255, colorHex & 255];
  }
  if (typeof colorHex === 'string') {
    const clean = colorHex.trim().replace(/^#/, '');
    if (clean.length === 6) {
      const val = Number.parseInt(clean, 16);
      if (Number.isFinite(val)) {
        return [(val >> 16) & 255, (val >> 8) & 255, val & 255];
      }
    }
  }
  return fallback;
}

async function fetchGzipArrayBuffer(url, { signal } = {}) {
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok) {
    throw new Error(`No se pudo cargar ${url} (HTTP ${res.status})`);
  }
  const rawBuf = await res.arrayBuffer();
  const bytes = new Uint8Array(rawBuf);
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    return rawBuf;
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('El navegador no soporta DecompressionStream("gzip")');
  }
  const stream = new Blob([rawBuf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}

export async function createCTViewer2D(
  canvas,
  {
    ctUrl = './assets/ct_volume.i16.gz',
    labelUrl = './assets/label_volume.u8.gz',
    meta = null,
    organsList = null,
    ww: initialWw = null,
    wl: initialWl = null,
    overlayMode: initialOverlayMode = null,
    viewerMode: initialViewerMode = 'slice',
    xrayAngleDeg: initialXrayAngle = 0,
    xrayTiltDeg: initialXrayTilt = 0,
    xrayPresetKey: initialXrayPreset = 'rx_standard',
    xrayFrontalLabel: initialXrayFrontalLabel = 'PA',
    signal = null,
  } = {}
) {
  let volumeMeta = meta;
  let ctData = new Int16Array(0);
  let labelData = new Uint8Array(0);
  let nx = 128;
  let ny = 89;
  let nz = 154;
  let sx = 3;
  let sy = 3;
  let sz = 3;
  let volumeLoadToken = 0;

  // Organ lookup table for labels 1..63 (updated per anatomical region)
  const maxLabel = 64;
  const organIdByLabel = new Array(maxLabel).fill(null);
  const organRgbByLabel = new Array(maxLabel).fill(null);

  function setOrgansCatalog(catalog = null) {
    organIdByLabel.fill(null);
    organRgbByLabel.fill(null);
    if (Array.isArray(catalog) && catalog.length > 0) {
      for (const organ of catalog) {
        const lbl = Number(organ?.labelIndex);
        if (Number.isInteger(lbl) && lbl > 0 && lbl < maxLabel) {
          organIdByLabel[lbl] = organ.id;
          organRgbByLabel[lbl] = parseHexColor(organ.colorHex);
        }
      }
      return;
    }
    for (let lbl = 1; lbl < maxLabel; lbl++) {
      const organ = getOrganByLabel(lbl);
      if (organ) {
        organIdByLabel[lbl] = organ.id;
        organRgbByLabel[lbl] = parseHexColor(organ.colorHex);
      }
    }
  }
  setOrgansCatalog(organsList);

  // Offscreen clean slice canvas (used for 3D slice plane texture)
  const sliceCanvas = document.createElement('canvas');
  const sliceCtx = sliceCanvas.getContext('2d');
  let sliceImageData = null;

  // Reusable high-res display canvas & separable Catmull-Rom buffers for #ctCanvas
  const displayCanvas = document.createElement('canvas');
  const displayCtx = displayCanvas.getContext('2d');
  let displayImageData = null;
  let grayBuffer = new Uint8Array(0);
  let enhancedGray = new Uint8Array(0);
  let labelSlice = new Uint8Array(0);
  let horizBuf = new Float32Array(0);
  let colMapCapacity = 0;
  let colU0 = new Int32Array(0);
  let colU1 = new Int32Array(0);
  let colU2 = new Int32Array(0);
  let colU3 = new Int32Array(0);
  let colW0 = new Float32Array(0);
  let colW1 = new Float32Array(0);
  let colW2 = new Float32Array(0);
  let colW3 = new Float32Array(0);
  let colUNear = new Int32Array(0);

  // Viewer state
  let viewerMode = initialViewerMode === 'xray' ? 'xray' : 'slice';
  let currentPlane = 'axial';
  const sliceIndices = {
    axial: Math.floor(nz / 2),
    coronal: Math.floor(ny / 2),
    sagittal: Math.floor(nx / 2),
  };
  let ww = 400;
  let wl = 40;
  let overlayMode = 'contour';
  let sharpenEnabled = true;
  let zoom = 1.0;
  let panU = 0;
  let panV = 0;
  let highlightState = {
    hoveredId: null,
    selectedId: null,
    correctSet: new Set(),
    wrongId: null,
    hintId: null,
  };

  // X-ray (DRR) lazy state & LRU cache (zero overhead when viewerMode === 'slice')
  let xrayAngleDeg = normalizeAngleDeg(initialXrayAngle);
  let xrayTiltDeg = normalizeAngleDeg(initialXrayTilt);
  let xrayPresetKey = XRAY_PRESETS[initialXrayPreset] ? initialXrayPreset : 'rx_standard';
  let xrayFrontalLabel = initialXrayFrontalLabel || 'PA';
  let yTableCutoff = null;
  let xrayLuts = null;
  const xrayCache = new Map();
  let activeXrayProj = null;
  let xrayAttenuationPct = new Uint8Array(0);

  function ensureActiveXrayProjection() {
    if (viewerMode !== 'xray' || ctData.length === 0) return null;
    const angle = normalizeAngleDeg(xrayAngleDeg);
    const tilt = normalizeAngleDeg(xrayTiltDeg);
    const cacheKey = `${angle}:${tilt}`;
    if (xrayCache.has(cacheKey)) {
      const cached = xrayCache.get(cacheKey);
      xrayCache.delete(cacheKey);
      xrayCache.set(cacheKey, cached);
      return cached;
    }
    if (!xrayLuts) {
      xrayLuts = buildAttenuationLuts();
    }
    if (yTableCutoff === null) {
      yTableCutoff = detectPosteriorTableY(ctData, labelData, [nx, ny, nz]);
    }
    const proj = computeRadiographProjection({
      ctData,
      labelData,
      dims: [nx, ny, nz],
      spacingMm: [sx, sy, sz],
      angleDeg: angle,
      tiltDeg: tilt,
      yTableCutoff,
      luts: xrayLuts,
    });
    if (xrayCache.size >= 24) {
      const oldestKey = xrayCache.keys().next().value;
      xrayCache.delete(oldestKey);
    }
    xrayCache.set(cacheKey, proj);
    return proj;
  }

  // Precomputed HU -> [0..255] grayscale LUT
  const huLut = new Uint8Array(HU_LUT_SIZE);
  let lutScale = 1;

  function rebuildHuLut() {
    const probe = applyWindowLevel(wl + ww, ww, wl);
    lutScale = probe <= 1.01 ? 255 : 1;
    for (let i = 0; i < HU_LUT_SIZE; i++) {
      const val = Math.round(applyWindowLevel(i + HU_MIN, ww, wl) * lutScale);
      huLut[i] = val < 0 ? 0 : val > 255 ? 255 : val;
    }
  }
  rebuildHuLut();

  function huToGray(hu) {
    const idx = hu - HU_MIN;
    if (idx >= 0 && idx < HU_LUT_SIZE) {
      return huLut[idx];
    }
    const val = Math.round(applyWindowLevel(hu, ww, wl) * lutScale);
    return val < 0 ? 0 : val > 255 ? 255 : val;
  }

  function getPlaneSpec(plane) {
    if (viewerMode === 'xray') {
      const proj = activeXrayProj || ensureActiveXrayProjection();
      if (proj) {
        return {
          sliceW: proj.projW,
          sliceH: proj.projH,
          maxIndex: 71,
          physW: proj.physW,
          physH: proj.physH,
          edgeLabels: proj.edgeLabels,
        };
      }
    }
    if (plane === 'coronal') {
      return {
        sliceW: nx,
        sliceH: nz,
        maxIndex: ny - 1,
        physW: nx * sx,
        physH: nz * sz,
        edgeLabels: { left: 'D', right: 'I', top: 'S', bottom: 'Inf' },
      };
    }
    if (plane === 'sagittal') {
      return {
        sliceW: ny,
        sliceH: nz,
        maxIndex: nx - 1,
        physW: ny * sy,
        physH: nz * sz,
        edgeLabels: { left: 'A', right: 'P', top: 'S', bottom: 'Inf' },
      };
    }
    // axial: X (Right->Left) horizontal, Y (Anterior->Posterior) vertical
    return {
      sliceW: nx,
      sliceH: ny,
      maxIndex: nz - 1,
      physW: nx * sx,
      physH: ny * sy,
      edgeLabels: { left: 'D', right: 'I', top: 'A', bottom: 'P' },
    };
  }

  function uvToVoxel(plane, sliceIdx, u, v) {
    if (plane === 'coronal') {
      return [u, sliceIdx, nz - 1 - v];
    }
    if (plane === 'sagittal') {
      return [sliceIdx, u, nz - 1 - v];
    }
    return [u, v, sliceIdx];
  }

  function voxelIndex(x, y, z) {
    return (z * ny + y) * nx + x;
  }

  function resolveLabelOverlayStyle(lbl) {
    if (lbl <= 0 || lbl >= maxLabel) return null;
    const organId = organIdByLabel[lbl];
    const baseRgb = organRgbByLabel[lbl];
    if (!organId || !baseRgb) return null;

    const { hoveredId, selectedId, correctSet, wrongId, hintId } = highlightState;
    const isWrong = wrongId === organId;
    const isCorrect = correctSet.has(organId);
    const isSelected = selectedId === organId;
    const isHovered = hoveredId === organId;
    const isHint = hintId === organId;
    const highlighted = isWrong || isCorrect || isSelected || isHovered || isHint;
    const priority = isWrong ? 5 : isHint ? 4 : isSelected ? 3 : isHovered ? 2 : isCorrect ? 1 : 0;

    let cr = baseRgb[0];
    let cg = baseRgb[1];
    let cb = baseRgb[2];
    if (isWrong) {
      cr = 248;
      cg = 80;
      cb = 80;
    } else if (isCorrect) {
      cr = 52;
      cg = 211;
      cb = 153;
    } else if (isHint) {
      cr = 251;
      cg = 191;
      cb = 36;
    } else if (isSelected) {
      cr = Math.min(255, Math.round(cr * 0.75 + 75));
      cg = Math.min(255, Math.round(cg * 0.75 + 75));
      cb = Math.min(255, Math.round(cb * 0.75 + 75));
    } else if (isHovered) {
      cr = Math.min(255, Math.round(cr * 0.8 + 56));
      cg = Math.min(255, Math.round(cg * 0.8 + 56));
      cb = Math.min(255, Math.round(cb * 0.8 + 56));
    }

    let fillAlpha = 0;
    let edgeAlpha = 0;
    if (viewerMode === 'xray') {
      if (overlayMode === 'fill') {
        fillAlpha = highlighted ? 0.42 : 0.15;
        edgeAlpha = highlighted ? 0.98 : 0.56;
      } else if (overlayMode === 'contour') {
        fillAlpha = highlighted ? 0.24 : 0;
        edgeAlpha = highlighted ? 0.96 : 0.52;
      } else if (isWrong || isCorrect || isHint) {
        fillAlpha = 0.24;
        edgeAlpha = 0.94;
      } else if (highlighted) {
        fillAlpha = 0.2;
        edgeAlpha = 0.92;
      }
    } else if (overlayMode === 'fill') {
      fillAlpha = highlighted ? 0.44 : 0.25;
      edgeAlpha = highlighted ? 0.96 : 0.88;
    } else if (overlayMode === 'contour') {
      fillAlpha = highlighted ? 0.16 : 0;
      edgeAlpha = highlighted ? 0.96 : 0.78;
    } else if (isWrong || isCorrect || isHint) {
      fillAlpha = 0.2;
      edgeAlpha = 0.92;
    }

    return { cr, cg, cb, highlighted, priority, fillAlpha, edgeAlpha };
  }

  // Last rendered slice rect in #ctCanvas pixel coords for accurate hit-testing
  const drawRect = { x: 0, y: 0, w: 0, h: 0 };
  const srcRect = { x: 0, y: 0, w: 0, h: 0 };
  let lastRenderedXray = null;

  function prepareSliceData() {
    if (viewerMode === 'xray') {
      const proj = ensureActiveXrayProjection();
      activeXrayProj = proj;
      if (proj) {
        const sliceW = proj.projW;
        const sliceH = proj.projH;
        const totalPixels = sliceW * sliceH;
        if (grayBuffer.length !== totalPixels) {
          grayBuffer = new Uint8Array(totalPixels);
          enhancedGray = new Uint8Array(totalPixels);
          labelSlice = new Uint8Array(totalPixels);
        }

        if (
          !lastRenderedXray ||
          lastRenderedXray.proj !== proj ||
          lastRenderedXray.presetKey !== xrayPresetKey ||
          lastRenderedXray.sharpenEnabled !== sharpenEnabled
        ) {
          const rendered = renderRadiographGrayscale(proj, xrayPresetKey, { sharpenEnabled });
          lastRenderedXray = {
            proj,
            presetKey: xrayPresetKey,
            sharpenEnabled,
            gray: rendered.gray,
            attenuationPct: rendered.attenuationPct,
          };
        }

        grayBuffer.set(lastRenderedXray.gray);
        enhancedGray.set(lastRenderedXray.gray);
        xrayAttenuationPct = lastRenderedXray.attenuationPct;
        labelSlice.set(proj.primaryLabel);

        const hlLabels = [];
        for (let lbl = 1; lbl < maxLabel; lbl++) {
          const st = resolveLabelOverlayStyle(lbl);
          if (st && st.highlighted) {
            hlLabels.push({ lbl, priority: st.priority });
          }
        }
        if (hlLabels.length > 0) {
          hlLabels.sort((a, b) => a.priority - b.priority);
          for (const { lbl } of hlLabels) {
            for (let idx = 0; idx < totalPixels; idx++) {
              if (pixelHasLabel(proj, idx, lbl)) {
                labelSlice[idx] = lbl;
              }
            }
          }
        }
        return { sliceW, sliceH };
      }
    }

    const spec = getPlaneSpec(currentPlane);
    const { sliceW, sliceH } = spec;
    const sliceIdx = sliceIndices[currentPlane];
    const totalPixels = sliceW * sliceH;

    if (grayBuffer.length !== totalPixels) {
      grayBuffer = new Uint8Array(totalPixels);
      enhancedGray = new Uint8Array(totalPixels);
      labelSlice = new Uint8Array(totalPixels);
    }

    const strideZ = ny * nx;
    const strideY = nx;

    for (let v = 0; v < sliceH; v++) {
      const rowOffset = v * sliceW;
      for (let u = 0; u < sliceW; u++) {
        let volIdx;
        if (currentPlane === 'coronal') {
          volIdx = (nz - 1 - v) * strideZ + sliceIdx * strideY + u;
        } else if (currentPlane === 'sagittal') {
          volIdx = (nz - 1 - v) * strideZ + u * strideY + sliceIdx;
        } else {
          volIdx = sliceIdx * strideZ + v * strideY + u;
        }
        const i = rowOffset + u;
        grayBuffer[i] = huToGray(ctData[volIdx]);
        labelSlice[i] = labelData[volIdx];
      }
    }

    if (sharpenEnabled && sliceW >= 3 && sliceH >= 3) {
      const amount = 0.42;
      for (let v = 0; v < sliceH; v++) {
        const vUp = v > 0 ? v - 1 : 0;
        const vDn = v < sliceH - 1 ? v + 1 : sliceH - 1;
        const rowUp = vUp * sliceW;
        const rowMid = v * sliceW;
        const rowDn = vDn * sliceW;

        if (v > 0 && v < sliceH - 1) {
          // Fast unrolled bounds-free interior columns
          for (let u = 1; u < sliceW - 1; u++) {
            const center = grayBuffer[rowMid + u];
            const sum9 =
              grayBuffer[rowUp + u - 1] +
              grayBuffer[rowUp + u] +
              grayBuffer[rowUp + u + 1] +
              grayBuffer[rowMid + u - 1] +
              center +
              grayBuffer[rowMid + u + 1] +
              grayBuffer[rowDn + u - 1] +
              grayBuffer[rowDn + u] +
              grayBuffer[rowDn + u + 1];
            const sharpened = Math.round(center + amount * (center - sum9 / 9));
            enhancedGray[rowMid + u] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
          }
          // Left and right edge columns
          for (const u of [0, sliceW - 1]) {
            const uL = u > 0 ? u - 1 : 0;
            const uR = u < sliceW - 1 ? u + 1 : sliceW - 1;
            const center = grayBuffer[rowMid + u];
            const sum9 =
              grayBuffer[rowUp + uL] +
              grayBuffer[rowUp + u] +
              grayBuffer[rowUp + uR] +
              grayBuffer[rowMid + uL] +
              center +
              grayBuffer[rowMid + uR] +
              grayBuffer[rowDn + uL] +
              grayBuffer[rowDn + u] +
              grayBuffer[rowDn + uR];
            const sharpened = Math.round(center + amount * (center - sum9 / 9));
            enhancedGray[rowMid + u] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
          }
        } else {
          for (let u = 0; u < sliceW; u++) {
            const uL = u > 0 ? u - 1 : 0;
            const uR = u < sliceW - 1 ? u + 1 : sliceW - 1;
            const center = grayBuffer[rowMid + u];
            const sum9 =
              grayBuffer[rowUp + uL] +
              grayBuffer[rowUp + u] +
              grayBuffer[rowUp + uR] +
              grayBuffer[rowMid + uL] +
              center +
              grayBuffer[rowMid + uR] +
              grayBuffer[rowDn + uL] +
              grayBuffer[rowDn + u] +
              grayBuffer[rowDn + uR];
            const sharpened = Math.round(center + amount * (center - sum9 / 9));
            enhancedGray[rowMid + u] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
          }
        }
      }
    } else {
      enhancedGray.set(grayBuffer);
    }

    return { sliceW, sliceH };
  }

  function renderOffscreenSlice() {
    const { sliceW, sliceH } = prepareSliceData();

    if (sliceCanvas.width !== sliceW || sliceCanvas.height !== sliceH) {
      sliceCanvas.width = sliceW;
      sliceCanvas.height = sliceH;
      sliceImageData = sliceCtx.createImageData(sliceW, sliceH);
    }

    const pixels = sliceImageData.data;
    const styleByLabel = new Array(maxLabel).fill(null);
    for (let lbl = 1; lbl < maxLabel; lbl++) {
      styleByLabel[lbl] = resolveLabelOverlayStyle(lbl);
    }

    const getLabelUV = (u, v) => {
      if (u < 0 || u >= sliceW || v < 0 || v >= sliceH) return 0;
      return labelSlice[v * sliceW + u];
    };

    for (let v = 0; v < sliceH; v++) {
      const rowOffset = v * sliceW;
      for (let u = 0; u < sliceW; u++) {
        const idx = rowOffset + u;
        const gray = enhancedGray[idx];
        let r = gray;
        let g = gray;
        let b = gray;

        const lbl = labelSlice[idx];
        const st = lbl > 0 && lbl < maxLabel ? styleByLabel[lbl] : null;
        if (st && (st.fillAlpha > 0 || st.edgeAlpha > 0)) {
          const isEdge =
            getLabelUV(u - 1, v) !== lbl ||
            getLabelUV(u + 1, v) !== lbl ||
            getLabelUV(u, v - 1) !== lbl ||
            getLabelUV(u, v + 1) !== lbl;
          const alpha = isEdge ? st.edgeAlpha : st.fillAlpha;
          if (alpha > 0) {
            const inv = 1 - alpha;
            r = Math.round(gray * inv + st.cr * alpha);
            g = Math.round(gray * inv + st.cg * alpha);
            b = Math.round(gray * inv + st.cb * alpha);
          }
        }

        const p = idx * 4;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = 255;
      }
    }

    sliceCtx.putImageData(sliceImageData, 0, 0);
  }

  function renderDisplayBicubicSlice(sliceW, sliceH, dispW, dispH, styleByLabel) {
    if (displayCanvas.width !== dispW || displayCanvas.height !== dispH) {
      displayCanvas.width = dispW;
      displayCanvas.height = dispH;
      displayImageData = displayCtx.createImageData(dispW, dispH);
    }

    if (colMapCapacity < dispW) {
      colMapCapacity = dispW;
      colU0 = new Int32Array(dispW);
      colU1 = new Int32Array(dispW);
      colU2 = new Int32Array(dispW);
      colU3 = new Int32Array(dispW);
      colW0 = new Float32Array(dispW);
      colW1 = new Float32Array(dispW);
      colW2 = new Float32Array(dispW);
      colW3 = new Float32Array(dispW);
      colUNear = new Int32Array(dispW);
    }

    const maxU = Math.max(0, sliceW - 1);
    const maxV = Math.max(0, sliceH - 1);
    const xStep = srcRect.w / dispW;
    const xStart = srcRect.x + 0.5 * xStep;

    for (let dx = 0; dx < dispW; dx++) {
      const su = xStart + dx * xStep;
      const sxCoord = su - 0.5;
      const baseU = Math.floor(sxCoord);
      const t = sxCoord - baseU;
      const t2 = t * t;
      const t3 = t2 * t;

      colU0[dx] = Math.min(Math.max(baseU - 1, 0), maxU);
      colU1[dx] = Math.min(Math.max(baseU, 0), maxU);
      colU2[dx] = Math.min(Math.max(baseU + 1, 0), maxU);
      colU3[dx] = Math.min(Math.max(baseU + 2, 0), maxU);

      colW0[dx] = -0.5 * t + t2 - 0.5 * t3;
      colW1[dx] = 1 - 2.5 * t2 + 1.5 * t3;
      colW2[dx] = 0.5 * t + 2 * t2 - 1.5 * t3;
      colW3[dx] = -0.5 * t2 + 0.5 * t3;

      const uNear = Math.floor(su);
      colUNear[dx] = uNear < 0 ? 0 : uNear > maxU ? maxU : uNear;
    }

    const yStep = srcRect.h / dispH;
    const yStart = srcRect.y + 0.5 * yStep;
    const vMin = Math.max(0, Math.floor(yStart - 0.5) - 1);
    const vMax = Math.min(maxV, Math.floor(yStart + (dispH - 1) * yStep - 0.5) + 2);
    const horizRows = vMax - vMin + 1;
    const neededHoriz = horizRows * dispW;
    if (horizBuf.length < neededHoriz) {
      horizBuf = new Float32Array(neededHoriz);
    }

    for (let v = vMin; v <= vMax; v++) {
      const srcRow = v * sliceW;
      const dstRow = (v - vMin) * dispW;
      for (let dx = 0; dx < dispW; dx++) {
        horizBuf[dstRow + dx] =
          enhancedGray[srcRow + colU0[dx]] * colW0[dx] +
          enhancedGray[srcRow + colU1[dx]] * colW1[dx] +
          enhancedGray[srcRow + colU2[dx]] * colW2[dx] +
          enhancedGray[srcRow + colU3[dx]] * colW3[dx];
      }
    }

    const out = displayImageData.data;
    for (let dy = 0; dy < dispH; dy++) {
      const sv = yStart + dy * yStep;
      const syCoord = sv - 0.5;
      const baseV = Math.floor(syCoord);
      const t = syCoord - baseV;
      const t2 = t * t;
      const t3 = t2 * t;

      const v0 = (Math.min(Math.max(baseV - 1, 0), maxV) - vMin) * dispW;
      const v1 = (Math.min(Math.max(baseV, 0), maxV) - vMin) * dispW;
      const v2 = (Math.min(Math.max(baseV + 1, 0), maxV) - vMin) * dispW;
      const v3 = (Math.min(Math.max(baseV + 2, 0), maxV) - vMin) * dispW;

      const wy0 = -0.5 * t + t2 - 0.5 * t3;
      const wy1 = 1 - 2.5 * t2 + 1.5 * t3;
      const wy2 = 0.5 * t + 2 * t2 - 1.5 * t3;
      const wy3 = -0.5 * t2 + 0.5 * t3;

      const rawVNear = Math.floor(sv);
      const vNear = rawVNear < 0 ? 0 : rawVNear > maxV ? maxV : rawVNear;
      const lblRowOffset = vNear * sliceW;
      const pixRowOffset = dy * dispW * 4;

      for (let dx = 0; dx < dispW; dx++) {
        const gVal =
          horizBuf[v0 + dx] * wy0 +
          horizBuf[v1 + dx] * wy1 +
          horizBuf[v2 + dx] * wy2 +
          horizBuf[v3 + dx] * wy3;
        const gray = gVal <= 0 ? 0 : gVal >= 255 ? 255 : Math.round(gVal);
        let r = gray;
        let g = gray;
        let b = gray;

        const lbl = labelSlice[lblRowOffset + colUNear[dx]];
        const st = lbl > 0 && lbl < maxLabel ? styleByLabel[lbl] : null;
        if (st && st.fillAlpha > 0) {
          const a = st.fillAlpha;
          const inv = 1 - a;
          r = Math.round(gray * inv + st.cr * a);
          g = Math.round(gray * inv + st.cg * a);
          b = Math.round(gray * inv + st.cb * a);
        }

        const p = pixRowOffset + dx * 4;
        out[p] = r;
        out[p + 1] = g;
        out[p + 2] = b;
        out[p + 3] = 255;
      }
    }

    displayCtx.putImageData(displayImageData, 0, 0);
  }

  function drawVectorContours(ctx, sliceW, sliceH, dpr, styleByLabel) {
    if (drawRect.w <= 0 || drawRect.h <= 0 || srcRect.w <= 0 || srcRect.h <= 0) return;

    const uStart = Math.max(0, Math.floor(srcRect.x) - 1);
    const uEnd = Math.min(sliceW - 1, Math.ceil(srcRect.x + srcRect.w));
    const vStart = Math.max(0, Math.floor(srcRect.y) - 1);
    const vEnd = Math.min(sliceH - 1, Math.ceil(srcRect.y + srcRect.h));

    const scaleX = drawRect.w / srcRect.w;
    const scaleY = drawRect.h / srcRect.h;
    const ox = drawRect.x - srcRect.x * scaleX;
    const oy = drawRect.y - srcRect.y * scaleY;

    const getLabelUV = (u, v) => {
      if (u < 0 || u >= sliceW || v < 0 || v >= sliceH) return 0;
      return labelSlice[v * sliceW + u];
    };

    const normalBuckets = new Map();
    const highlightBuckets = new Map();

    const addSeg = (buckets, lbl, x1, y1, x2, y2) => {
      let arr = buckets.get(lbl);
      if (!arr) {
        arr = [];
        buckets.set(lbl, arr);
      }
      arr.push(x1, y1, x2, y2);
    };

    for (let v = vStart; v <= vEnd; v++) {
      const yTop = oy + v * scaleY;
      const yBot = oy + (v + 1) * scaleY;
      const rowOffset = v * sliceW;

      for (let u = uStart; u <= uEnd; u++) {
        const lbl = labelSlice[rowOffset + u];
        if (lbl <= 0 || lbl >= maxLabel) continue;
        const st = styleByLabel[lbl];
        if (!st || st.edgeAlpha <= 0) continue;

        const targetBuckets = st.highlighted ? highlightBuckets : normalBuckets;
        const xLeft = ox + u * scaleX;
        const xRight = ox + (u + 1) * scaleX;

        if (getLabelUV(u - 1, v) !== lbl) {
          addSeg(targetBuckets, lbl, xLeft, yTop, xLeft, yBot);
        }
        if (getLabelUV(u + 1, v) !== lbl) {
          addSeg(targetBuckets, lbl, xRight, yTop, xRight, yBot);
        }
        if (getLabelUV(u, v - 1) !== lbl) {
          addSeg(targetBuckets, lbl, xLeft, yTop, xRight, yTop);
        }
        if (getLabelUV(u, v + 1) !== lbl) {
          addSeg(targetBuckets, lbl, xLeft, yBot, xRight, yBot);
        }
      }
    }

    if (normalBuckets.size === 0 && highlightBuckets.size === 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(drawRect.x, drawRect.y, drawRect.w, drawRect.h);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const strokeBuckets = (buckets) => {
      for (const [lbl, segs] of buckets.entries()) {
        const st = styleByLabel[lbl];
        if (!st) continue;
        ctx.strokeStyle = `rgba(${st.cr}, ${st.cg}, ${st.cb}, ${st.edgeAlpha})`;
        ctx.lineWidth = (st.highlighted ? 1.85 : 1.15) * dpr;
        ctx.beginPath();
        for (let i = 0; i < segs.length; i += 4) {
          ctx.moveTo(segs[i], segs[i + 1]);
          ctx.lineTo(segs[i + 2], segs[i + 3]);
        }
        ctx.stroke();
      }
    };

    strokeBuckets(normalBuckets);
    strokeBuckets(highlightBuckets);
    ctx.restore();
  }

  function render() {
    renderOffscreenSlice();

    if (!canvas || typeof canvas.getContext !== 'function') {
      return;
    }

    const dpr = Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      2
    );
    const host = canvas.parentElement || canvas;
    const cssW = host.clientWidth || canvas.clientWidth || 0;
    const cssH = host.clientHeight || canvas.clientHeight || 0;
    const hasLayoutSize = cssW > 0 && cssH > 0;
    const targetW = hasLayoutSize
      ? Math.max(Math.round(cssW * dpr), 64)
      : Math.max(canvas.width || 360, 64);
    const targetH = hasLayoutSize
      ? Math.max(Math.round(cssH * dpr), 64)
      : Math.max(canvas.height || 360, 64);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, targetW, targetH);

    const spec = getPlaneSpec(currentPlane);
    const pad = Math.round(13 * dpr);
    const availW = Math.max(targetW - pad * 2, 16);
    const availH = Math.max(targetH - pad * 2, 16);

    const baseScale = Math.min(availW / spec.physW, availH / spec.physH);
    const effScale = baseScale * zoom;
    const visPhysW = Math.min(spec.physW, availW / effScale);
    const visPhysH = Math.min(spec.physH, availH / effScale);
    const drawW = visPhysW * effScale;
    const drawH = visPhysH * effScale;

    const srcW = (visPhysW / spec.physW) * spec.sliceW;
    const srcH = (visPhysH / spec.physH) * spec.sliceH;
    const maxPanU = Math.max(0, (spec.sliceW - srcW) * 0.5);
    const maxPanV = Math.max(0, (spec.sliceH - srcH) * 0.5);
    panU = Math.min(Math.max(panU, -maxPanU), maxPanU);
    panV = Math.min(Math.max(panV, -maxPanV), maxPanV);

    srcRect.w = srcW;
    srcRect.h = srcH;
    srcRect.x = (spec.sliceW - srcW) * 0.5 + panU;
    srcRect.y = (spec.sliceH - srcH) * 0.5 + panV;

    drawRect.x = Math.round((targetW - drawW) * 0.5);
    drawRect.y = Math.round((targetH - drawH) * 0.5);
    drawRect.w = Math.round(drawW);
    drawRect.h = Math.round(drawH);

    const styleByLabel = new Array(maxLabel).fill(null);
    for (let lbl = 1; lbl < maxLabel; lbl++) {
      styleByLabel[lbl] = resolveLabelOverlayStyle(lbl);
    }

    const dispScale = dpr > 1.25 ? dpr / 1.25 : 1;
    const dispW = Math.max(1, Math.round(drawRect.w / dispScale));
    const dispH = Math.max(1, Math.round(drawRect.h / dispScale));
    renderDisplayBicubicSlice(spec.sliceW, spec.sliceH, dispW, dispH, styleByLabel);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      displayCanvas,
      0,
      0,
      dispW,
      dispH,
      drawRect.x,
      drawRect.y,
      drawRect.w,
      drawRect.h
    );

    drawVectorContours(ctx, spec.sliceW, spec.sliceH, dpr, styleByLabel);

    ctx.strokeStyle =
      viewerMode === 'xray' ? 'rgba(251, 191, 36, 0.36)' : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.strokeRect(drawRect.x, drawRect.y, drawRect.w, drawRect.h);

    // Radiological orientation edge markers (D, I, A, P, S, Inf)
    const fontSize = Math.max(10, Math.round(11 * dpr));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2.5, 3 * dpr);
    ctx.strokeStyle = 'rgba(3, 7, 18, 0.88)';
    ctx.fillStyle = viewerMode === 'xray' ? '#fcd34d' : '#93c5fd';

    const labels = spec.edgeLabels;
    const drawEdgeLabel = (text, x, y) => {
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    };

    const cx = drawRect.x + drawRect.w * 0.5;
    const cy = drawRect.y + drawRect.h * 0.5;
    const offset = Math.round(7 * dpr);

    drawEdgeLabel(labels.left, Math.max(offset, drawRect.x - offset), cy);
    drawEdgeLabel(labels.right, Math.min(targetW - offset, drawRect.x + drawRect.w + offset), cy);
    drawEdgeLabel(labels.top, cx, Math.max(offset, drawRect.y - offset));
    drawEdgeLabel(labels.bottom, cx, Math.min(targetH - offset, drawRect.y + drawRect.h + offset));

    ctx.restore();
  }

  function getSliceInfo() {
    const spec = getPlaneSpec(currentPlane);
    const maxIndex = spec.maxIndex;
    const normAngle = normalizeAngleDeg(xrayAngleDeg);
    const normTilt = normalizeAngleDeg(xrayTiltDeg);
    const index =
      viewerMode === 'xray' ? Math.floor(normAngle / 5) % 72 : sliceIndices[currentPlane];
    const tiltIndex =
      viewerMode === 'xray' ? Math.floor(normTilt / 5) % 72 : 0;
    return {
      plane: currentPlane,
      index,
      maxIndex,
      total: maxIndex + 1,
      normalizedPos:
        viewerMode === 'xray' ? normAngle / 360 : maxIndex > 0 ? index / maxIndex : 0.5,
      ww,
      wl,
      overlayMode,
      sharpenEnabled,
      zoom,
      dims: { nx, ny, nz },
      viewerMode,
      xrayAngleDeg: normAngle,
      xrayTiltDeg: normTilt,
      tiltIndex,
      xrayPresetKey,
      xrayFrontalLabel,
    };
  }

  function setPlane(plane) {
    if (PLANES.includes(plane)) {
      currentPlane = plane;
      panU = 0;
      panV = 0;
      render();
    }
    return getSliceInfo();
  }

  function getPlane() {
    return currentPlane;
  }

  function setViewerMode(
    mode,
    { angleDeg = null, tiltDeg = null, presetKey = null, frontalLabel = null } = {}
  ) {
    if (mode !== 'xray' && mode !== 'slice') return getSliceInfo();
    viewerMode = mode;
    if (Number.isFinite(angleDeg)) {
      xrayAngleDeg = normalizeAngleDeg(angleDeg);
    }
    if (Number.isFinite(tiltDeg)) {
      xrayTiltDeg = normalizeAngleDeg(tiltDeg);
    }
    if (typeof presetKey === 'string' && XRAY_PRESETS[presetKey]) {
      xrayPresetKey = presetKey;
    }
    if (typeof frontalLabel === 'string' && frontalLabel.trim()) {
      xrayFrontalLabel = frontalLabel.trim();
    }
    panU = 0;
    panV = 0;
    render();
    return getSliceInfo();
  }

  function getViewerMode() {
    return viewerMode;
  }

  function setXrayAngle(deg) {
    xrayAngleDeg = normalizeAngleDeg(deg);
    panU = 0;
    panV = 0;
    render();
    return getSliceInfo();
  }

  function stepXrayAngle(deltaDeg) {
    return setXrayAngle(xrayAngleDeg + (Number(deltaDeg) || 0));
  }

  function setXrayTilt(deg) {
    xrayTiltDeg = normalizeAngleDeg(deg);
    panU = 0;
    panV = 0;
    render();
    return getSliceInfo();
  }

  function stepXrayTilt(deltaDeg) {
    return setXrayTilt(xrayTiltDeg + (Number(deltaDeg) || 0));
  }

  function setXrayProjection(projName) {
    if (
      typeof projName === 'string' &&
      Object.prototype.hasOwnProperty.call(XRAY_PROJECTION_PRESETS, projName)
    ) {
      const preset = XRAY_PROJECTION_PRESETS[projName];
      xrayAngleDeg = normalizeAngleDeg(preset.angleDeg);
      xrayTiltDeg = normalizeAngleDeg(preset.tiltDeg);
      panU = 0;
      panV = 0;
      render();
      return getSliceInfo();
    }
    return getSliceInfo();
  }

  function setXrayPreset(presetKey) {
    if (typeof presetKey === 'string' && XRAY_PRESETS[presetKey]) {
      xrayPresetKey = presetKey;
      render();
    }
    return xrayPresetKey;
  }

  function setSliceIndex(idx) {
    if (viewerMode === 'xray') {
      const rawIdx = Number.isFinite(idx) ? Math.round(idx) : Math.round(xrayAngleDeg / 5);
      const wrapped = ((rawIdx % 72) + 72) % 72;
      xrayAngleDeg = wrapped * 5;
      panU = 0;
      panV = 0;
      render();
      return getSliceInfo();
    }
    const spec = getPlaneSpec(currentPlane);
    const num = Number.isFinite(idx) ? Math.round(idx) : sliceIndices[currentPlane];
    sliceIndices[currentPlane] = Math.min(Math.max(num, 0), spec.maxIndex);
    render();
    return getSliceInfo();
  }

  function stepSlice(delta) {
    const step = Number.isFinite(delta) ? Math.round(delta) : 0;
    if (viewerMode === 'xray') {
      return setXrayAngle(xrayAngleDeg + step * 5);
    }
    return setSliceIndex(sliceIndices[currentPlane] + step);
  }

  function setWindow(newWw, newWl) {
    if (Number.isFinite(newWw)) {
      ww = Math.max(1, newWw);
    }
    if (Number.isFinite(newWl)) {
      wl = newWl;
    }
    rebuildHuLut();
    render();
    return { ww, wl };
  }

  function setOverlayMode(mode) {
    if (OVERLAY_MODES.includes(mode)) {
      overlayMode = mode;
      render();
    }
    return overlayMode;
  }

  function setSharpen(enabled) {
    sharpenEnabled = Boolean(enabled);
    render();
    return sharpenEnabled;
  }

  function getSharpen() {
    return sharpenEnabled;
  }

  function setHighlight({
    hoveredId = null,
    selectedId = null,
    correctIds = [],
    wrongId = null,
    hintId = null,
  } = {}) {
    highlightState = {
      hoveredId: hoveredId || null,
      selectedId: selectedId || null,
      correctSet: new Set(Array.isArray(correctIds) ? correctIds : correctIds || []),
      wrongId: wrongId || null,
      hintId: hintId || null,
    };
    render();
  }

  function jumpToOrgan(organId) {
    if (viewerMode === 'xray') {
      render();
      return getSliceInfo();
    }
    const entry = volumeMeta?.organSlices?.[organId];
    if (entry && Number.isFinite(entry[currentPlane])) {
      return setSliceIndex(entry[currentPlane]);
    }
    return getSliceInfo();
  }

  function sampleAtClientPos(clientX, clientY) {
    if (!canvas || typeof canvas.getBoundingClientRect !== 'function' || drawRect.w <= 0 || drawRect.h <= 0) {
      return {
        organId: null,
        labelIndex: 0,
        overlappingIds: [],
        hu: null,
        attenuationPct: null,
        voxel: null,
        inBounds: false,
      };
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return {
        organId: null,
        labelIndex: 0,
        overlappingIds: [],
        hu: null,
        attenuationPct: null,
        voxel: null,
        inBounds: false,
      };
    }
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;

    if (
      px < drawRect.x ||
      px >= drawRect.x + drawRect.w ||
      py < drawRect.y ||
      py >= drawRect.y + drawRect.h
    ) {
      return {
        organId: null,
        labelIndex: 0,
        overlappingIds: [],
        hu: null,
        attenuationPct: null,
        voxel: null,
        inBounds: false,
      };
    }

    const spec = getPlaneSpec(currentPlane);
    const uNorm = (px - drawRect.x) / drawRect.w;
    const vNorm = (py - drawRect.y) / drawRect.h;
    const srcW = srcRect.w > 0 ? srcRect.w : spec.sliceW;
    const srcH = srcRect.h > 0 ? srcRect.h : spec.sliceH;
    const u = Math.min(Math.max(Math.floor(srcRect.x + uNorm * srcW), 0), spec.sliceW - 1);
    const v = Math.min(Math.max(Math.floor(srcRect.y + vNorm * srcH), 0), spec.sliceH - 1);

    if (viewerMode === 'xray') {
      const proj = activeXrayProj || ensureActiveXrayProjection();
      if (!proj) {
        return {
          organId: null,
          labelIndex: 0,
          overlappingIds: [],
          hu: null,
          attenuationPct: null,
          voxel: null,
          inBounds: false,
        };
      }
      const idx = v * proj.projW + u;
      const overlappingLabels = getOverlappingLabelsAt(proj, idx);
      const overlappingIds = [];
      for (const lbl of overlappingLabels) {
        const oid = organIdByLabel[lbl];
        if (oid && !overlappingIds.includes(oid)) {
          overlappingIds.push(oid);
        }
      }
      const primaryLbl = overlappingLabels[0] || 0;
      const primaryId = overlappingIds[0] || null;
      const attPct = idx >= 0 && idx < xrayAttenuationPct.length ? xrayAttenuationPct[idx] : 0;

      return {
        organId: primaryId,
        labelIndex: primaryLbl,
        overlappingIds,
        hu: attPct,
        attenuationPct: attPct,
        voxel: null,
        inBounds: true,
      };
    }

    const [vx, vy, vz] = uvToVoxel(currentPlane, sliceIndices[currentPlane], u, v);
    const idx = voxelIndex(vx, vy, vz);
    const hu = ctData[idx];
    const lbl = labelData[idx];
    const organId = lbl > 0 && lbl < maxLabel ? organIdByLabel[lbl] : null;

    return {
      organId,
      labelIndex: lbl,
      overlappingIds: organId ? [organId] : [],
      hu,
      attenuationPct: null,
      voxel: [vx, vy, vz],
      inBounds: true,
    };
  }

  function getZoom() {
    return zoom;
  }

  function setZoom(nextZoom) {
    const val = Number(nextZoom);
    if (!Number.isFinite(val)) return zoom;
    const clamped = Math.round(Math.min(Math.max(val, 1.0), 3.0) * 100) / 100;
    zoom = clamped <= 1.001 ? 1.0 : clamped;
    if (zoom === 1.0) {
      panU = 0;
      panV = 0;
    }
    render();
    return zoom;
  }

  function stepZoom(delta) {
    return setZoom(zoom + (Number(delta) || 0));
  }

  function resetZoom() {
    return setZoom(1.0);
  }

  function panByClientDelta(dxCss, dyCss) {
    if (zoom <= 1.001 || !canvas || typeof canvas.getBoundingClientRect !== 'function') return;
    if (drawRect.w <= 0 || drawRect.h <= 0 || srcRect.w <= 0 || srcRect.h <= 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxCanvas = (Number(dxCss) || 0) * (canvas.width / rect.width);
    const dyCanvas = (Number(dyCss) || 0) * (canvas.height / rect.height);
    panU -= dxCanvas * (srcRect.w / drawRect.w);
    panV -= dyCanvas * (srcRect.h / drawRect.h);
    render();
  }

  function getSliceCanvas() {
    return sliceCanvas;
  }

  function getVolumeStats() {
    return {
      dims: [nx, ny, nz],
      spacingMm: [sx, sy, sz],
      huRange: volumeMeta?.huRange || [-1024, 3071],
      voxelCount: ctData.length,
      loaded: true,
    };
  }

  async function loadVolume({
    ctUrl: nextCtUrl = './assets/ct_volume.i16.gz',
    labelUrl: nextLabelUrl = './assets/label_volume.u8.gz',
    meta: nextMeta = null,
    organsList: nextOrgansList = null,
    ww: nextWw = null,
    wl: nextWl = null,
    overlayMode: nextOverlayMode = null,
    plane: nextPlane = null,
    viewerMode: nextViewerMode = null,
    xrayAngleDeg: nextXrayAngle = null,
    xrayTiltDeg: nextXrayTilt = null,
    xrayPresetKey: nextXrayPreset = null,
    xrayFrontalLabel: nextXrayFrontalLabel = null,
    signal = null,
  } = {}) {
    const loadToken = ++volumeLoadToken;
    if (signal?.aborted) {
      return null;
    }

    let resolvedMeta = nextMeta;
    if (!resolvedMeta) {
      const metaRes = await fetch('./assets/volume_meta.json', signal ? { signal } : undefined);
      if (loadToken !== volumeLoadToken || signal?.aborted) {
        return null;
      }
      if (!metaRes.ok) {
        throw new Error(`No se pudo cargar volume_meta.json (HTTP ${metaRes.status})`);
      }
      resolvedMeta = await metaRes.json();
      if (loadToken !== volumeLoadToken || signal?.aborted) {
        return null;
      }
    }

    const [ctBuf, labelBuf] = await Promise.all([
      fetchGzipArrayBuffer(nextCtUrl, { signal }),
      fetchGzipArrayBuffer(nextLabelUrl, { signal }),
    ]);
    if (loadToken !== volumeLoadToken || signal?.aborted) {
      return null;
    }

    const nextCtData = new Int16Array(ctBuf);
    const nextLabelData = new Uint8Array(labelBuf);

    const dims = Array.isArray(resolvedMeta?.dims) ? resolvedMeta.dims : [128, 89, 154];
    const nextNx = dims[0];
    const nextNy = dims[1];
    const nextNz = dims[2];

    const spacing = Array.isArray(resolvedMeta?.spacingMm) ? resolvedMeta.spacingMm : [3, 3, 3];
    const nextSx = spacing[0] || 1;
    const nextSy = spacing[1] || 1;
    const nextSz = spacing[2] || 1;

    const expectedVoxels = nextNx * nextNy * nextNz;
    if (
      !Number.isInteger(expectedVoxels) ||
      expectedVoxels <= 0 ||
      nextCtData.length !== expectedVoxels ||
      nextLabelData.length !== expectedVoxels
    ) {
      throw new Error(
        `Dimensiones inconsistentes en volumen CT: esperado ${expectedVoxels}, CT=${nextCtData.length}, labels=${nextLabelData.length}`
      );
    }

    if (loadToken !== volumeLoadToken || signal?.aborted) {
      return null;
    }

    if (Array.isArray(nextOrgansList) && nextOrgansList.length > 0) {
      setOrgansCatalog(nextOrgansList);
    }

    volumeMeta = resolvedMeta;
    ctData = nextCtData;
    labelData = nextLabelData;
    nx = nextNx;
    ny = nextNy;
    nz = nextNz;
    sx = nextSx;
    sy = nextSy;
    sz = nextSz;

    xrayCache.clear();
    activeXrayProj = null;
    lastRenderedXray = null;
    yTableCutoff = null;

    sliceIndices.axial = Math.floor(nz / 2);
    sliceIndices.coronal = Math.floor(ny / 2);
    sliceIndices.sagittal = Math.floor(nx / 2);
    xrayTiltDeg = 0;
    zoom = 1.0;
    panU = 0;
    panV = 0;

    let windowChanged = false;
    if (Number.isFinite(nextWw)) {
      ww = Math.max(1, nextWw);
      windowChanged = true;
    }
    if (Number.isFinite(nextWl)) {
      wl = nextWl;
      windowChanged = true;
    }
    if (windowChanged) {
      rebuildHuLut();
    }
    if (typeof nextOverlayMode === 'string' && OVERLAY_MODES.includes(nextOverlayMode)) {
      overlayMode = nextOverlayMode;
    }
    if (typeof nextPlane === 'string' && PLANES.includes(nextPlane)) {
      currentPlane = nextPlane;
    }
    if (nextViewerMode === 'xray' || nextViewerMode === 'slice') {
      viewerMode = nextViewerMode;
    }
    if (Number.isFinite(nextXrayAngle)) {
      xrayAngleDeg = normalizeAngleDeg(nextXrayAngle);
    }
    if (Number.isFinite(nextXrayTilt)) {
      xrayTiltDeg = normalizeAngleDeg(nextXrayTilt);
    }
    if (typeof nextXrayPreset === 'string' && XRAY_PRESETS[nextXrayPreset]) {
      xrayPresetKey = nextXrayPreset;
    }
    if (typeof nextXrayFrontalLabel === 'string' && nextXrayFrontalLabel.trim()) {
      xrayFrontalLabel = nextXrayFrontalLabel.trim();
    }

    render();
    return getSliceInfo();
  }

  await loadVolume({
    ctUrl,
    labelUrl,
    meta,
    organsList,
    ww: initialWw,
    wl: initialWl,
    overlayMode: initialOverlayMode,
    viewerMode: initialViewerMode,
    xrayAngleDeg: initialXrayAngle,
    xrayTiltDeg: initialXrayTilt,
    xrayPresetKey: initialXrayPreset,
    xrayFrontalLabel: initialXrayFrontalLabel,
    signal,
  });

  const observeTarget =
    typeof Element !== 'undefined' && canvas?.parentElement instanceof Element
      ? canvas.parentElement
      : canvas;

  if (
    typeof ResizeObserver !== 'undefined' &&
    typeof Element !== 'undefined' &&
    observeTarget instanceof Element
  ) {
    const ro = new ResizeObserver(() => render());
    ro.observe(observeTarget);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => render());
  }

  return {
    setOrgansCatalog,
    setPlane,
    getPlane,
    setViewerMode,
    getViewerMode,
    setXrayAngle,
    stepXrayAngle,
    setXrayTilt,
    stepXrayTilt,
    setXrayProjection,
    setXrayPreset,
    setSliceIndex,
    getSliceInfo,
    stepSlice,
    setWindow,
    setOverlayMode,
    setSharpen,
    getSharpen,
    setHighlight,
    jumpToOrgan,
    sampleAtClientPos,
    getZoom,
    setZoom,
    stepZoom,
    resetZoom,
    panByClientDelta,
    getSliceCanvas,
    render,
    loadVolume,
    getVolumeStats,
  };
}
