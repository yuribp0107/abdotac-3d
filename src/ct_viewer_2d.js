import { applyWindowLevel, getOrganByLabel } from './abdomen_data.js';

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

async function fetchGzipArrayBuffer(url) {
  const res = await fetch(url);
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

  // Organ lookup table for labels 1..31 (updated per anatomical region)
  const maxLabel = 32;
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

  // Offscreen clean slice canvas (no edge letters) for 3D slice plane texture & crisp upscaling
  const sliceCanvas = document.createElement('canvas');
  const sliceCtx = sliceCanvas.getContext('2d');
  let sliceImageData = null;

  // Viewer state
  let currentPlane = 'axial';
  const sliceIndices = {
    axial: Math.floor(nz / 2),
    coronal: Math.floor(ny / 2),
    sagittal: Math.floor(nx / 2),
  };
  let ww = 400;
  let wl = 40;
  let overlayMode = 'contour';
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

  // Last rendered slice rect in #ctCanvas pixel coords for accurate hit-testing
  const drawRect = { x: 0, y: 0, w: 0, h: 0 };
  const srcRect = { x: 0, y: 0, w: 0, h: 0 };

  function renderOffscreenSlice() {
    const spec = getPlaneSpec(currentPlane);
    const { sliceW, sliceH } = spec;
    const sliceIdx = sliceIndices[currentPlane];

    if (sliceCanvas.width !== sliceW || sliceCanvas.height !== sliceH) {
      sliceCanvas.width = sliceW;
      sliceCanvas.height = sliceH;
      sliceImageData = sliceCtx.createImageData(sliceW, sliceH);
    }

    const pixels = sliceImageData.data;
    const strideZ = ny * nx;
    const strideY = nx;

    const getLabelUV = (u, v) => {
      if (u < 0 || u >= sliceW || v < 0 || v >= sliceH) return 0;
      if (currentPlane === 'coronal') {
        return labelData[(nz - 1 - v) * strideZ + sliceIdx * strideY + u];
      }
      if (currentPlane === 'sagittal') {
        return labelData[(nz - 1 - v) * strideZ + u * strideY + sliceIdx];
      }
      return labelData[sliceIdx * strideZ + v * strideY + u];
    };

    const { hoveredId, selectedId, correctSet, wrongId, hintId } = highlightState;

    for (let v = 0; v < sliceH; v++) {
      for (let u = 0; u < sliceW; u++) {
        let volIdx;
        if (currentPlane === 'coronal') {
          volIdx = (nz - 1 - v) * strideZ + sliceIdx * strideY + u;
        } else if (currentPlane === 'sagittal') {
          volIdx = (nz - 1 - v) * strideZ + u * strideY + sliceIdx;
        } else {
          volIdx = sliceIdx * strideZ + v * strideY + u;
        }

        const gray = huToGray(ctData[volIdx]);
        let r = gray;
        let g = gray;
        let b = gray;

        const lbl = labelData[volIdx];
        if (lbl > 0 && lbl < maxLabel) {
          const organId = organIdByLabel[lbl];
          const baseRgb = organRgbByLabel[lbl];
          if (organId && baseRgb) {
            const isWrong = wrongId === organId;
            const isCorrect = correctSet.has(organId);
            const isSelected = selectedId === organId;
            const isHovered = hoveredId === organId;
            const isHint = hintId === organId;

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

            const isEdge =
              getLabelUV(u - 1, v) !== lbl ||
              getLabelUV(u + 1, v) !== lbl ||
              getLabelUV(u, v - 1) !== lbl ||
              getLabelUV(u, v + 1) !== lbl;

            let alpha = 0;
            if (overlayMode === 'fill') {
              const highlighted = isWrong || isCorrect || isSelected || isHovered || isHint;
              alpha = isEdge ? 0.92 : highlighted ? 0.48 : 0.28;
            } else if (overlayMode === 'contour') {
              const highlighted = isWrong || isCorrect || isSelected || isHovered || isHint;
              if (isEdge) {
                alpha = highlighted ? 0.96 : 0.8;
              } else if (highlighted) {
                alpha = 0.18;
              }
            } else {
              // 'off': keep pure CT grayscale without spoiling quiz target; show only explicit quiz feedback/hint
              if (isWrong || isCorrect || isHint) {
                alpha = isEdge ? 0.92 : 0.22;
              }
            }

            if (alpha > 0) {
              const inv = 1 - alpha;
              r = Math.round(gray * inv + cr * alpha);
              g = Math.round(gray * inv + cg * alpha);
              b = Math.round(gray * inv + cb * alpha);
            }
          }
        }

        const p = (v * sliceW + u) * 4;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = 255;
      }
    }

    sliceCtx.putImageData(sliceImageData, 0, 0);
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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      sliceCanvas,
      srcRect.x,
      srcRect.y,
      srcRect.w,
      srcRect.h,
      drawRect.x,
      drawRect.y,
      drawRect.w,
      drawRect.h
    );

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.strokeRect(drawRect.x, drawRect.y, drawRect.w, drawRect.h);

    // Radiological orientation edge markers (D, I, A, P, S, Inf)
    const fontSize = Math.max(10, Math.round(11 * dpr));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2.5, 3 * dpr);
    ctx.strokeStyle = 'rgba(3, 7, 18, 0.88)';
    ctx.fillStyle = '#93c5fd';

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
    const index = sliceIndices[currentPlane];
    const maxIndex = spec.maxIndex;
    return {
      plane: currentPlane,
      index,
      maxIndex,
      total: maxIndex + 1,
      normalizedPos: maxIndex > 0 ? index / maxIndex : 0.5,
      ww,
      wl,
      overlayMode,
      zoom,
      dims: { nx, ny, nz },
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

  function setSliceIndex(idx) {
    const spec = getPlaneSpec(currentPlane);
    const num = Number.isFinite(idx) ? Math.round(idx) : sliceIndices[currentPlane];
    sliceIndices[currentPlane] = Math.min(Math.max(num, 0), spec.maxIndex);
    render();
    return getSliceInfo();
  }

  function stepSlice(delta) {
    const step = Number.isFinite(delta) ? Math.round(delta) : 0;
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
    const entry = volumeMeta?.organSlices?.[organId];
    if (entry && Number.isFinite(entry[currentPlane])) {
      return setSliceIndex(entry[currentPlane]);
    }
    return getSliceInfo();
  }

  function sampleAtClientPos(clientX, clientY) {
    if (!canvas || typeof canvas.getBoundingClientRect !== 'function' || drawRect.w <= 0 || drawRect.h <= 0) {
      return { organId: null, labelIndex: 0, hu: null, voxel: null, inBounds: false };
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { organId: null, labelIndex: 0, hu: null, voxel: null, inBounds: false };
    }
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;

    if (
      px < drawRect.x ||
      px >= drawRect.x + drawRect.w ||
      py < drawRect.y ||
      py >= drawRect.y + drawRect.h
    ) {
      return { organId: null, labelIndex: 0, hu: null, voxel: null, inBounds: false };
    }

    const spec = getPlaneSpec(currentPlane);
    const uNorm = (px - drawRect.x) / drawRect.w;
    const vNorm = (py - drawRect.y) / drawRect.h;
    const srcW = srcRect.w > 0 ? srcRect.w : spec.sliceW;
    const srcH = srcRect.h > 0 ? srcRect.h : spec.sliceH;
    const u = Math.min(Math.max(Math.floor(srcRect.x + uNorm * srcW), 0), spec.sliceW - 1);
    const v = Math.min(Math.max(Math.floor(srcRect.y + vNorm * srcH), 0), spec.sliceH - 1);

    const [vx, vy, vz] = uvToVoxel(currentPlane, sliceIndices[currentPlane], u, v);
    const idx = voxelIndex(vx, vy, vz);
    const hu = ctData[idx];
    const lbl = labelData[idx];
    const organId = lbl > 0 && lbl < maxLabel ? organIdByLabel[lbl] : null;

    return {
      organId,
      labelIndex: lbl,
      hu,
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
  } = {}) {
    if (Array.isArray(nextOrgansList) && nextOrgansList.length > 0) {
      setOrgansCatalog(nextOrgansList);
    }
    let resolvedMeta = nextMeta;
    if (!resolvedMeta) {
      const metaRes = await fetch('./assets/volume_meta.json');
      if (!metaRes.ok) {
        throw new Error(`No se pudo cargar volume_meta.json (HTTP ${metaRes.status})`);
      }
      resolvedMeta = await metaRes.json();
    }

    const [ctBuf, labelBuf] = await Promise.all([
      fetchGzipArrayBuffer(nextCtUrl),
      fetchGzipArrayBuffer(nextLabelUrl),
    ]);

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
    if (nextCtData.length !== expectedVoxels || nextLabelData.length !== expectedVoxels) {
      throw new Error(
        `Dimensiones inconsistentes en volumen CT: esperado ${expectedVoxels}, CT=${nextCtData.length}, labels=${nextLabelData.length}`
      );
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

    sliceIndices.axial = Math.floor(nz / 2);
    sliceIndices.coronal = Math.floor(ny / 2);
    sliceIndices.sagittal = Math.floor(nx / 2);
    zoom = 1.0;
    panU = 0;
    panV = 0;

    render();
    return getSliceInfo();
  }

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

  await loadVolume({ ctUrl, labelUrl, meta, organsList });

  return {
    setOrgansCatalog,
    setPlane,
    getPlane,
    setSliceIndex,
    getSliceInfo,
    stepSlice,
    setWindow,
    setOverlayMode,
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
