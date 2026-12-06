export const LITE_MODE_STORAGE_KEY = 'abdo_tac_3d_lite_mode_v1';
export const LITE_FRAME_INTERVAL_MS = 33;

const SOFTWARE_RENDERER_RE =
  /swiftshader|llvmpipe|softpipe|basic render|microsoft basic|software|warp/i;

export function isSoftwareWebGLRenderer(rendererString) {
  if (typeof rendererString !== 'string') return false;
  return SOFTWARE_RENDERER_RE.test(rendererString);
}

export function resolveInitialLiteMode({
  search = '',
  storage = null,
  hardwareConcurrency = null,
  deviceMemory = null,
  prefersReducedMotion = false,
} = {}) {
  try {
    const params = new URLSearchParams(typeof search === 'string' ? search : '');
    const rawLite = params.get('lite');
    if (typeof rawLite === 'string') {
      const normalized = rawLite.trim().toLowerCase();
      if (normalized === '1' || normalized === 'true') {
        return { enabled: true, source: 'url' };
      }
      if (normalized === '0' || normalized === 'false') {
        return { enabled: false, source: 'url' };
      }
    }
  } catch {
    // Ignore malformed search strings
  }

  try {
    if (storage && typeof storage.getItem === 'function') {
      const saved = storage.getItem(LITE_MODE_STORAGE_KEY);
      if (saved === '1') {
        return { enabled: true, source: 'storage' };
      }
      if (saved === '0') {
        return { enabled: false, source: 'storage' };
      }
    }
  } catch {
    // Ignore storage access errors
  }

  if (prefersReducedMotion === true) {
    return { enabled: true, source: 'auto' };
  }
  if (Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4) {
    return { enabled: true, source: 'auto' };
  }
  if (
    Number.isFinite(hardwareConcurrency) &&
    hardwareConcurrency > 0 &&
    hardwareConcurrency <= 4
  ) {
    return { enabled: true, source: 'auto' };
  }

  return { enabled: false, source: 'default' };
}

export function persistLiteMode(storage, enabled) {
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(LITE_MODE_STORAGE_KEY, enabled ? '1' : '0');
      return true;
    }
  } catch {
    // Ignore storage quota / access errors
  }
  return false;
}

export function shouldSkip3DFrame({
  layoutMode = 'split',
  documentHidden = false,
  liteMode = false,
  elapsedSinceLastRenderMs = Infinity,
  minLiteFrameIntervalMs = LITE_FRAME_INTERVAL_MS,
} = {}) {
  if (layoutMode === 'ct' || documentHidden === true) {
    return true;
  }
  if (liteMode === true && elapsedSinceLastRenderMs < minLiteFrameIntervalMs) {
    return true;
  }
  return false;
}
