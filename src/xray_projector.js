/**
 * Motor físico puro (sin DOM ni Three.js) para generar Radiografías Digitales
 * Reconstruidas (DRR) en tiempo real a partir de volúmenes TAC reales en HU,
 * con atenuación policromática (tejido blando + efecto fotoeléctrico óseo),
 * realce multiescala tipo MUSICA y mapas de superposición anatómica por rayo.
 */

export const XRAY_PROJECTIONS = Object.freeze({
  frontal: 0,
  oad: 45,
  lateral: 90,
  oai: 315,
});

export const XRAY_PROJECTION_PRESETS = Object.freeze({
  frontal: Object.freeze({ angleDeg: 0, tiltDeg: 0 }),
  oad: Object.freeze({ angleDeg: 45, tiltDeg: 0 }),
  lateral: Object.freeze({ angleDeg: 90, tiltDeg: 0 }),
  oai: Object.freeze({ angleDeg: 315, tiltDeg: 0 }),
  axial: Object.freeze({ angleDeg: 0, tiltDeg: 270 }),
});

export const XRAY_PRESETS = Object.freeze({
  rx_standard: Object.freeze({
    id: 'rx_standard',
    label: 'Estándar',
    softWeight: 0.90,
    boneWeight: 2.6,
    exposure: 2.55,
    localContrast: 0.40,
    edgeDetail: 0.70,
    gamma: 0.88,
    invert: false,
  }),
  rx_bone: Object.freeze({
    id: 'rx_bone',
    label: 'Ósea',
    softWeight: 0.52,
    boneWeight: 3.8,
    exposure: 2.25,
    localContrast: 0.36,
    edgeDetail: 0.78,
    gamma: 0.92,
    invert: false,
  }),
  rx_penetrated: Object.freeze({
    id: 'rx_penetrated',
    label: 'Penetrada',
    softWeight: 0.85,
    boneWeight: 2.8,
    exposure: 1.80,
    localContrast: 0.46,
    edgeDetail: 0.68,
    gamma: 1.06,
    invert: false,
  }),
  rx_inverted: Object.freeze({
    id: 'rx_inverted',
    label: 'Invertida',
    softWeight: 0.80,
    boneWeight: 3.0,
    exposure: 2.35,
    localContrast: 0.40,
    edgeDetail: 0.72,
    gamma: 0.92,
    invert: true,
  }),
});

const HU_MIN = -1024;
const HU_LUT_SIZE = 4096;

export function normalizeAngleDeg(angleDeg) {
  const num = Number(angleDeg);
  const rounded = Number.isFinite(num) ? Math.round(num) : 0;
  return ((rounded % 360) + 360) % 360;
}

export function resolveProjectionPresetName(angleDeg, frontalLabel = 'PA') {
  const deg = normalizeAngleDeg(angleDeg);
  const fLbl = frontalLabel || 'PA';
  if (deg === 0) return fLbl;
  if (deg === 45) return 'OAD';
  if (deg === 90) return 'Lat';
  if (deg === 180) return fLbl === 'PA' ? 'AP' : 'PA';
  if (deg === 270) return 'Lat D';
  if (deg === 315) return 'OAI';
  return 'Obl';
}

export function resolveTiltPresetName(tiltDeg) {
  const deg = normalizeAngleDeg(tiltDeg);
  if (deg === 0) return 'Neutro';
  if (deg === 90) return 'Sup';
  if (deg === 180) return 'Inv';
  if (deg === 270) return 'Inf';
  if (deg < 90) return 'Cran';
  if (deg < 180) return 'Post-S';
  if (deg < 270) return 'Post-I';
  return 'Caud';
}

export function computeProjectionBasis(angleDeg = 0, tiltDeg = 0) {
  const radA = (normalizeAngleDeg(angleDeg) * Math.PI) / 180;
  const radT = (normalizeAngleDeg(tiltDeg) * Math.PI) / 180;
  const cosA = Math.cos(radA);
  const sinA = Math.sin(radA);
  const cosT = Math.cos(radT);
  const sinT = Math.sin(radT);

  // Base ortonormal en espacio físico de vóxeles LPS (x=I, y=P, z=S)
  // acoplada a Euler YXZ R_y(angle) * R_x(-tilt) del detector 3D.
  return {
    u: [cosA, sinA, 0],
    v: [sinA * sinT, -cosA * sinT, -cosT],
    d: [-sinA * cosT, cosA * cosT, -sinT],
  };
}

function vectorToAxisLabel(vec) {
  const comps = [
    { mag: Math.abs(vec[0]), lbl: vec[0] >= 0 ? 'I' : 'D' },
    { mag: Math.abs(vec[1]), lbl: vec[1] >= 0 ? 'P' : 'A' },
    { mag: Math.abs(vec[2]), lbl: vec[2] >= 0 ? 'S' : 'Inf' },
  ].sort((a, b) => b.mag - a.mag);
  if (comps[0].mag >= 0.92 || comps[1].mag < 0.36 * comps[0].mag) {
    return comps[0].lbl;
  }
  return `${comps[0].lbl}·${comps[1].lbl}`;
}

export function getProjectionEdgeLabels(angleDeg = 0, tiltDeg = 0) {
  const { u, v } = computeProjectionBasis(angleDeg, tiltDeg);
  return {
    left: vectorToAxisLabel([-u[0], -u[1], -u[2]]),
    right: vectorToAxisLabel(u),
    top: vectorToAxisLabel([-v[0], -v[1], -v[2]]),
    bottom: vectorToAxisLabel(v),
  };
}

function evalSoftAttenuation(hu) {
  const base = Math.max(0, (hu + 960) / 1000);
  return hu < -350 ? base * 0.45 : base;
}

function evalBoneAttenuation(hu) {
  return hu > 160 ? Math.pow((hu - 160) / 1000, 1.15) : 0;
}

function evalSalience(hu, muBone) {
  return Math.max(0.22, (hu + 1000) * 0.001) + muBone * 1.4;
}

export function buildAttenuationLuts() {
  const softLut = new Float32Array(HU_LUT_SIZE);
  const boneLut = new Float32Array(HU_LUT_SIZE);
  const salienceLut = new Float32Array(HU_LUT_SIZE);

  for (let i = 0; i < HU_LUT_SIZE; i++) {
    const hu = i + HU_MIN;
    const muSoft = evalSoftAttenuation(hu);
    const muBone = evalBoneAttenuation(hu);
    softLut[i] = muSoft;
    boneLut[i] = muBone;
    salienceLut[i] = evalSalience(hu, muBone);
  }

  return { softLut, boneLut, salienceLut };
}

export function detectPosteriorTableY(ctData, labelData, dims) {
  if (!ctData || !Array.isArray(dims) || dims.length !== 3) {
    return dims?.[1] || 0;
  }
  const [nx, ny, nz] = dims;
  if (nx <= 0 || ny <= 0 || nz <= 0) return ny || 0;

  let maxLabelY = -1;
  if (labelData && labelData.length === nx * ny * nz) {
    const strideZ = ny * nx;
    for (let z = 0; z < nz; z++) {
      const zOff = z * strideZ;
      for (let y = ny - 1; y > maxLabelY; y--) {
        const yOff = zOff + y * nx;
        let found = false;
        for (let x = 0; x < nx; x++) {
          if (labelData[yOff + x] > 0) {
            maxLabelY = y;
            found = true;
            break;
          }
        }
        if (found) break;
      }
    }
  }

  const startY = Math.max(Math.floor(ny * 0.6), maxLabelY + 8);
  if (startY >= ny - 2) {
    return ny;
  }

  const occ = new Float32Array(ny);
  const zCount = Math.ceil(nz / 2);
  const xCount = Math.ceil(nx / 2);
  const samplesPerRow = Math.max(1, zCount * xCount);
  const strideZ = ny * nx;

  for (let y = startY; y < ny; y++) {
    const yOff = y * nx;
    let hits = 0;
    for (let z = 0; z < nz; z += 2) {
      const rowOff = z * strideZ + yOff;
      for (let x = 0; x < nx; x += 2) {
        if (ctData[rowOff + x] > -400) {
          hits += 1;
        }
      }
    }
    occ[y] = hits / samplesPerRow;
  }

  let valleyOcc = occ[startY];
  let valleyY = startY;
  for (let y = startY; y < ny; y++) {
    const o = occ[y];
    if (o < valleyOcc) {
      valleyOcc = o;
      valleyY = y;
    } else if (valleyOcc < 0.14 && o >= valleyOcc + 0.05 && o > 0.10) {
      return valleyY;
    }
  }

  return ny;
}

export function computeRadiographProjection({
  ctData,
  labelData = null,
  dims,
  spacingMm,
  angleDeg = 0,
  tiltDeg = 0,
  yTableCutoff = null,
  luts = null,
} = {}) {
  const [nx, ny, nz] = dims;
  const sx = Number(spacingMm?.[0]) || 1;
  const sy = Number(spacingMm?.[1]) || 1;
  const sz = Number(spacingMm?.[2]) || 1;

  const angle = normalizeAngleDeg(angleDeg);
  const tilt = normalizeAngleDeg(tiltDeg);
  const resolvedLuts = luts || buildAttenuationLuts();
  const { softLut, boneLut, salienceLut } = resolvedLuts;

  const cutoffRaw = Number.isInteger(yTableCutoff)
    ? yTableCutoff
    : detectPosteriorTableY(ctData, labelData, dims);
  const yEff = Math.max(1, Math.min(ny, cutoffRaw));

  const hasLabels = Boolean(labelData && labelData.length === nx * ny * nz);
  const strideZ = ny * nx;
  const rayScore = new Float32Array(64);
  const touched = new Uint8Array(64);

  const finalizeRay = (idx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel) => {
    if (touchedCount === 0) {
      bitmaskLo[idx] = 0;
      bitmaskHi[idx] = 0;
      primaryLabel[idx] = 0;
      return;
    }
    let lo = 0;
    let hi = 0;
    let bestLbl = 0;
    let bestScore = -1;
    for (let k = 0; k < touchedCount; k++) {
      const lbl = touched[k];
      const sc = rayScore[lbl];
      rayScore[lbl] = 0;
      if (sc > bestScore) {
        bestScore = sc;
        bestLbl = lbl;
      }
      if (lbl < 32) {
        lo |= 1 << lbl;
      } else {
        hi |= 1 << (lbl - 32);
      }
    }
    bitmaskLo[idx] = lo >>> 0;
    bitmaskHi[idx] = hi >>> 0;
    primaryLabel[idx] = bestLbl;
  };

  if (tilt === 0 && (angle === 0 || angle === 180)) {
    const projW = nx;
    const projH = nz;
    const physW = nx * sx;
    const physH = nz * sz;
    const totalPx = projW * projH;
    const softProj = new Float32Array(totalPx);
    const boneProj = new Float32Array(totalPx);
    const bitmaskLo = new Uint32Array(totalPx);
    const bitmaskHi = new Uint32Array(totalPx);
    const primaryLabel = new Uint8Array(totalPx);
    const flipX = angle === 180;

    for (let v = 0; v < projH; v++) {
      const z = nz - 1 - v;
      const zOff = z * strideZ;
      const rowOff = v * projW;
      for (let u = 0; u < projW; u++) {
        const x = flipX ? nx - 1 - u : u;
        let sumSoft = 0;
        let sumBone = 0;
        let touchedCount = 0;

        for (let y = 0; y < yEff; y++) {
          const volIdx = zOff + y * nx + x;
          const hu = ctData[volIdx];
          const lutIdx = hu - HU_MIN;
          let muSoft;
          let muBone;
          let sal;
          if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
            muSoft = softLut[lutIdx];
            muBone = boneLut[lutIdx];
            sal = salienceLut[lutIdx];
          } else {
            muSoft = evalSoftAttenuation(hu);
            muBone = evalBoneAttenuation(hu);
            sal = evalSalience(hu, muBone);
          }
          sumSoft += muSoft;
          sumBone += muBone;

          if (hasLabels) {
            const lbl = labelData[volIdx];
            if (lbl > 0 && lbl < 64) {
              if (rayScore[lbl] === 0) {
                touched[touchedCount++] = lbl;
              }
              rayScore[lbl] += sal * sy;
            }
          }
        }

        const outIdx = rowOff + u;
        softProj[outIdx] = sumSoft * sy;
        boneProj[outIdx] = sumBone * sy;
        finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
      }
    }

    return {
      angleDeg: angle,
      tiltDeg: 0,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, 0),
    };
  }

  if (tilt === 0 && (angle === 90 || angle === 270)) {
    const projW = ny;
    const projH = nz;
    const physW = ny * sy;
    const physH = nz * sz;
    const totalPx = projW * projH;
    const softProj = new Float32Array(totalPx);
    const boneProj = new Float32Array(totalPx);
    const bitmaskLo = new Uint32Array(totalPx);
    const bitmaskHi = new Uint32Array(totalPx);
    const primaryLabel = new Uint8Array(totalPx);
    const flipY = angle === 270;

    for (let u = 0; u < projW; u++) {
      const y = flipY ? ny - 1 - u : u;
      if (y >= yEff) {
        continue;
      }
      const yOff = y * nx;
      for (let v = 0; v < projH; v++) {
        const z = nz - 1 - v;
        const baseOff = z * strideZ + yOff;
        let sumSoft = 0;
        let sumBone = 0;
        let touchedCount = 0;

        for (let x = 0; x < nx; x++) {
          const volIdx = baseOff + x;
          const hu = ctData[volIdx];
          const lutIdx = hu - HU_MIN;
          let muSoft;
          let muBone;
          let sal;
          if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
            muSoft = softLut[lutIdx];
            muBone = boneLut[lutIdx];
            sal = salienceLut[lutIdx];
          } else {
            muSoft = evalSoftAttenuation(hu);
            muBone = evalBoneAttenuation(hu);
            sal = evalSalience(hu, muBone);
          }
          sumSoft += muSoft;
          sumBone += muBone;

          if (hasLabels) {
            const lbl = labelData[volIdx];
            if (lbl > 0 && lbl < 64) {
              if (rayScore[lbl] === 0) {
                touched[touchedCount++] = lbl;
              }
              rayScore[lbl] += sal * sx;
            }
          }
        }

        const outIdx = v * projW + u;
        softProj[outIdx] = sumSoft * sx;
        boneProj[outIdx] = sumBone * sx;
        finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
      }
    }

    return {
      angleDeg: angle,
      tiltDeg: 0,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, 0),
    };
  }

  if (tilt === 0) {
  // Oblique angle ray-marching with precomputed per-column (X, Y) offsets
  const rad = (angle * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const absCos = Math.abs(cosA);
  const absSin = Math.abs(sinA);

  const widthMmAll = nx * sx * absCos + ny * sy * absSin;
  const depthMmAll = nx * sx * absSin + ny * sy * absCos;
  const du = Math.min(sx, sy);
  const dt = du * 1.15;
  const projW = Math.max(16, Math.round(widthMmAll / du));
  const projH = nz;
  const physW = projW * du;
  const physH = nz * sz;

  const cxMm = nx * sx * 0.5;
  const cyMm = ny * sy * 0.5;
  const halfW = physW * 0.5;
  const halfD = depthMmAll * 0.5;
  const nSteps = Math.max(1, Math.ceil(depthMmAll / dt));

  const colOffsets = new Array(projW);
  const invSx = 1 / sx;
  const invSy = 1 / sy;
  for (let u = 0; u < projW; u++) {
    const uMm = (u + 0.5) * du - halfW;
    const baseX = cxMm + uMm * cosA;
    const baseY = cyMm + uMm * sinA;
    const tmp = [];
    for (let s = 0; s < nSteps; s++) {
      const t = -halfD + (s + 0.5) * dt;
      const xMm = baseX - t * sinA;
      const yMm = baseY + t * cosA;
      const xi = Math.floor(xMm * invSx);
      const yi = Math.floor(yMm * invSy);
      if (xi >= 0 && xi < nx && yi >= 0 && yi < yEff) {
        tmp.push(yi * nx + xi);
      }
    }
    colOffsets[u] = Int32Array.from(tmp);
  }

  const totalPx = projW * projH;
  const softProj = new Float32Array(totalPx);
  const boneProj = new Float32Array(totalPx);
  const bitmaskLo = new Uint32Array(totalPx);
  const bitmaskHi = new Uint32Array(totalPx);
  const primaryLabel = new Uint8Array(totalPx);

  for (let u = 0; u < projW; u++) {
    const offsets = colOffsets[u];
    const kLen = offsets.length;
    if (kLen === 0) continue;

    for (let v = 0; v < projH; v++) {
      const zOff = (nz - 1 - v) * strideZ;
      let sumSoft = 0;
      let sumBone = 0;
      let touchedCount = 0;

      for (let k = 0; k < kLen; k++) {
        const volIdx = zOff + offsets[k];
        const hu = ctData[volIdx];
        const lutIdx = hu - HU_MIN;
        let muSoft;
        let muBone;
        let sal;
        if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
          muSoft = softLut[lutIdx];
          muBone = boneLut[lutIdx];
          sal = salienceLut[lutIdx];
        } else {
          muSoft = evalSoftAttenuation(hu);
          muBone = evalBoneAttenuation(hu);
          sal = evalSalience(hu, muBone);
        }
        sumSoft += muSoft;
        sumBone += muBone;

        if (hasLabels) {
          const lbl = labelData[volIdx];
          if (lbl > 0 && lbl < 64) {
            if (rayScore[lbl] === 0) {
              touched[touchedCount++] = lbl;
            }
            rayScore[lbl] += sal * dt;
          }
        }
      }

      const outIdx = v * projW + u;
      softProj[outIdx] = sumSoft * dt;
      boneProj[outIdx] = sumBone * dt;
      finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
    }
  }

    return {
      angleDeg: angle,
      tiltDeg: 0,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, 0),
    };
  }

  // Fast Path 2: eje AP en 90° o 270° con giro D↔I en 0° o 180° (integración pura en Z axial)
  if ((angle === 0 || angle === 180) && (tilt === 90 || tilt === 270)) {
    const projW = nx;
    const projH = ny;
    const physW = nx * sx;
    const physH = ny * sy;
    const totalPx = projW * projH;
    const softProj = new Float32Array(totalPx);
    const boneProj = new Float32Array(totalPx);
    const bitmaskLo = new Uint32Array(totalPx);
    const bitmaskHi = new Uint32Array(totalPx);
    const primaryLabel = new Uint8Array(totalPx);
    const flipX = angle === 180;
    const flipY = (angle === 0 && tilt === 90) || (angle === 180 && tilt === 270);

    for (let v = 0; v < projH; v++) {
      const y = flipY ? ny - 1 - v : v;
      if (y >= yEff) continue;
      const yOff = y * nx;
      const rowOff = v * projW;
      for (let u = 0; u < projW; u++) {
        const x = flipX ? nx - 1 - u : u;
        const xyOff = yOff + x;
        let sumSoft = 0;
        let sumBone = 0;
        let touchedCount = 0;

        for (let z = 0; z < nz; z++) {
          const volIdx = z * strideZ + xyOff;
          const hu = ctData[volIdx];
          const lutIdx = hu - HU_MIN;
          let muSoft;
          let muBone;
          let sal;
          if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
            muSoft = softLut[lutIdx];
            muBone = boneLut[lutIdx];
            sal = salienceLut[lutIdx];
          } else {
            muSoft = evalSoftAttenuation(hu);
            muBone = evalBoneAttenuation(hu);
            sal = evalSalience(hu, muBone);
          }
          sumSoft += muSoft;
          sumBone += muBone;

          if (hasLabels) {
            const lbl = labelData[volIdx];
            if (lbl > 0 && lbl < 64) {
              if (rayScore[lbl] === 0) {
                touched[touchedCount++] = lbl;
              }
              rayScore[lbl] += sal * sz;
            }
          }
        }

        const outIdx = rowOff + u;
        softProj[outIdx] = sumSoft * sz;
        boneProj[outIdx] = sumBone * sz;
        finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
      }
    }

    return {
      angleDeg: angle,
      tiltDeg: tilt,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, tilt),
    };
  }

  // Fast Path 3: rotación cráneo-caudal pura en plano Y-Z (angle 0° o 180°, tilt arbitrario)
  if (angle === 0 || angle === 180) {
    const flipX = angle === 180;
    const { v: vVec, d: dVec } = computeProjectionBasis(angle, tilt);
    const vy = vVec[1];
    const vz = vVec[2];
    const dy = dVec[1];
    const dz = dVec[2];

    const heightMm = ny * sy * Math.abs(vy) + nz * sz * Math.abs(vz);
    const depthMm = ny * sy * Math.abs(dy) + nz * sz * Math.abs(dz);
    const dv = Math.max(Math.min(sy, sz), heightMm / 240);
    const dt = Math.max(dv * 1.15, depthMm / 160);
    const projW = nx;
    const projH = Math.max(16, Math.round(heightMm / dv));
    const physW = nx * sx;
    const physH = projH * dv;

    const cyMm = ny * sy * 0.5;
    const czMm = nz * sz * 0.5;
    const halfH = physH * 0.5;
    const halfD = depthMm * 0.5;
    const nSteps = Math.max(1, Math.ceil(depthMm / dt));
    const invSy = 1 / sy;
    const invSz = 1 / sz;

    const rowOffsets = new Array(projH);
    for (let v = 0; v < projH; v++) {
      const vMm = (v + 0.5) * dv - halfH;
      const baseY = cyMm + vMm * vy;
      const baseZ = czMm + vMm * vz;
      const tmp = [];
      for (let s = 0; s < nSteps; s++) {
        const t = -halfD + (s + 0.5) * dt;
        const yi = Math.floor((baseY + t * dy) * invSy);
        const zi = Math.floor((baseZ + t * dz) * invSz);
        if (yi >= 0 && yi < yEff && zi >= 0 && zi < nz) {
          tmp.push(zi * strideZ + yi * nx);
        }
      }
      rowOffsets[v] = Int32Array.from(tmp);
    }

    const totalPx = projW * projH;
    const softProj = new Float32Array(totalPx);
    const boneProj = new Float32Array(totalPx);
    const bitmaskLo = new Uint32Array(totalPx);
    const bitmaskHi = new Uint32Array(totalPx);
    const primaryLabel = new Uint8Array(totalPx);

    for (let v = 0; v < projH; v++) {
      const offsets = rowOffsets[v];
      const kLen = offsets.length;
      if (kLen === 0) continue;
      const rowOff = v * projW;

      for (let u = 0; u < projW; u++) {
        const x = flipX ? nx - 1 - u : u;
        let sumSoft = 0;
        let sumBone = 0;
        let touchedCount = 0;

        for (let k = 0; k < kLen; k++) {
          const volIdx = offsets[k] + x;
          const hu = ctData[volIdx];
          const lutIdx = hu - HU_MIN;
          let muSoft;
          let muBone;
          let sal;
          if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
            muSoft = softLut[lutIdx];
            muBone = boneLut[lutIdx];
            sal = salienceLut[lutIdx];
          } else {
            muSoft = evalSoftAttenuation(hu);
            muBone = evalBoneAttenuation(hu);
            sal = evalSalience(hu, muBone);
          }
          sumSoft += muSoft;
          sumBone += muBone;

          if (hasLabels) {
            const lbl = labelData[volIdx];
            if (lbl > 0 && lbl < 64) {
              if (rayScore[lbl] === 0) {
                touched[touchedCount++] = lbl;
              }
              rayScore[lbl] += sal * dt;
            }
          }
        }

        const outIdx = rowOff + u;
        softProj[outIdx] = sumSoft * dt;
        boneProj[outIdx] = sumBone * dt;
        finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
      }
    }

    return {
      angleDeg: angle,
      tiltDeg: tilt,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, tilt),
    };
  }

  // Fast Path 4: rotación AP sobre lateral puro en plano X-Z (angle 90° o 270°, tilt arbitrario)
  if (angle === 90 || angle === 270) {
    const flipY = angle === 270;
    const { v: vVec, d: dVec } = computeProjectionBasis(angle, tilt);
    const vx = vVec[0];
    const vz = vVec[2];
    const dx = dVec[0];
    const dz = dVec[2];

    const heightMm = nx * sx * Math.abs(vx) + nz * sz * Math.abs(vz);
    const depthMm = nx * sx * Math.abs(dx) + nz * sz * Math.abs(dz);
    const dv = Math.max(Math.min(sx, sz), heightMm / 240);
    const dt = Math.max(dv * 1.15, depthMm / 160);
    const projW = ny;
    const projH = Math.max(16, Math.round(heightMm / dv));
    const physW = ny * sy;
    const physH = projH * dv;

    const cxMm = nx * sx * 0.5;
    const czMm = nz * sz * 0.5;
    const halfH = physH * 0.5;
    const halfD = depthMm * 0.5;
    const nSteps = Math.max(1, Math.ceil(depthMm / dt));
    const invSx = 1 / sx;
    const invSz = 1 / sz;

    const rowOffsets = new Array(projH);
    for (let v = 0; v < projH; v++) {
      const vMm = (v + 0.5) * dv - halfH;
      const baseX = cxMm + vMm * vx;
      const baseZ = czMm + vMm * vz;
      const tmp = [];
      for (let s = 0; s < nSteps; s++) {
        const t = -halfD + (s + 0.5) * dt;
        const xi = Math.floor((baseX + t * dx) * invSx);
        const zi = Math.floor((baseZ + t * dz) * invSz);
        if (xi >= 0 && xi < nx && zi >= 0 && zi < nz) {
          tmp.push(zi * strideZ + xi);
        }
      }
      rowOffsets[v] = Int32Array.from(tmp);
    }

    const totalPx = projW * projH;
    const softProj = new Float32Array(totalPx);
    const boneProj = new Float32Array(totalPx);
    const bitmaskLo = new Uint32Array(totalPx);
    const bitmaskHi = new Uint32Array(totalPx);
    const primaryLabel = new Uint8Array(totalPx);

    for (let u = 0; u < projW; u++) {
      const y = flipY ? ny - 1 - u : u;
      if (y >= yEff) continue;
      const yOff = y * nx;

      for (let v = 0; v < projH; v++) {
        const offsets = rowOffsets[v];
        const kLen = offsets.length;
        if (kLen === 0) continue;

        let sumSoft = 0;
        let sumBone = 0;
        let touchedCount = 0;

        for (let k = 0; k < kLen; k++) {
          const volIdx = offsets[k] + yOff;
          const hu = ctData[volIdx];
          const lutIdx = hu - HU_MIN;
          let muSoft;
          let muBone;
          let sal;
          if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
            muSoft = softLut[lutIdx];
            muBone = boneLut[lutIdx];
            sal = salienceLut[lutIdx];
          } else {
            muSoft = evalSoftAttenuation(hu);
            muBone = evalBoneAttenuation(hu);
            sal = evalSalience(hu, muBone);
          }
          sumSoft += muSoft;
          sumBone += muBone;

          if (hasLabels) {
            const lbl = labelData[volIdx];
            if (lbl > 0 && lbl < 64) {
              if (rayScore[lbl] === 0) {
                touched[touchedCount++] = lbl;
              }
              rayScore[lbl] += sal * dt;
            }
          }
        }

        const outIdx = v * projW + u;
        softProj[outIdx] = sumSoft * dt;
        boneProj[outIdx] = sumBone * dt;
        finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
      }
    }

    return {
      angleDeg: angle,
      tiltDeg: tilt,
      projW,
      projH,
      physW,
      physH,
      softProj,
      boneProj,
      bitmaskLo,
      bitmaskHi,
      primaryLabel,
      edgeLabels: getProjectionEdgeLabels(angle, tilt),
    };
  }

  // General 3D Path: oblicuo compuesto (angle % 90 !== 0 && tilt !== 0) con recorte exacto ray-box
  const { u: uVec, v: vVec, d: dVec } = computeProjectionBasis(angle, tilt);
  const [ux, uy] = uVec;
  const [vx, vy, vz] = vVec;
  const [dx, dy, dz] = dVec;

  const boxX = nx * sx;
  const boxYFull = ny * sy;
  const boxY = yEff * sy;
  const boxZ = nz * sz;

  const widthMm = boxX * Math.abs(ux) + boxYFull * Math.abs(uy);
  const heightMm = boxX * Math.abs(vx) + boxYFull * Math.abs(vy) + boxZ * Math.abs(vz);
  const depthMm = boxX * Math.abs(dx) + boxYFull * Math.abs(dy) + boxZ * Math.abs(dz);

  const dp = Math.max(Math.min(sx, sy, sz), Math.max(widthMm, heightMm) / 220);
  const projW = Math.max(16, Math.round(widthMm / dp));
  const projH = Math.max(16, Math.round(heightMm / dp));
  const physW = projW * dp;
  const physH = projH * dp;
  const dt = Math.max(dp * 1.2, depthMm / 160);

  const cxMm = boxX * 0.5;
  const cyMm = boxYFull * 0.5;
  const czMm = boxZ * 0.5;
  const halfW = physW * 0.5;
  const halfH = physH * 0.5;
  const invSx = 1 / sx;
  const invSy = 1 / sy;
  const invSz = 1 / sz;

  const totalPx = projW * projH;
  const softProj = new Float32Array(totalPx);
  const boneProj = new Float32Array(totalPx);
  const bitmaskLo = new Uint32Array(totalPx);
  const bitmaskHi = new Uint32Array(totalPx);
  const primaryLabel = new Uint8Array(totalPx);

  const invDx = Math.abs(dx) > 1e-8 ? 1 / dx : 0;
  const invDy = Math.abs(dy) > 1e-8 ? 1 / dy : 0;
  const invDz = Math.abs(dz) > 1e-8 ? 1 / dz : 0;

  for (let v = 0; v < projH; v++) {
    const vMm = (v + 0.5) * dp - halfH;
    const vyX = cxMm + vMm * vx;
    const vyY = cyMm + vMm * vy;
    const oz = czMm + vMm * vz;

    let tz0 = -Infinity;
    let tz1 = Infinity;
    if (invDz !== 0) {
      const a = -oz * invDz;
      const b = (boxZ - oz) * invDz;
      tz0 = a < b ? a : b;
      tz1 = a < b ? b : a;
    } else if (oz < 0 || oz >= boxZ) {
      continue;
    }

    const rowOff = v * projW;
    for (let u = 0; u < projW; u++) {
      const uMm = (u + 0.5) * dp - halfW;
      const ox = vyX + uMm * ux;
      const oy = vyY + uMm * uy;

      let tx0 = -Infinity;
      let tx1 = Infinity;
      if (invDx !== 0) {
        const a = -ox * invDx;
        const b = (boxX - ox) * invDx;
        tx0 = a < b ? a : b;
        tx1 = a < b ? b : a;
      } else if (ox < 0 || ox >= boxX) {
        continue;
      }

      let ty0 = -Infinity;
      let ty1 = Infinity;
      if (invDy !== 0) {
        const a = -oy * invDy;
        const b = (boxY - oy) * invDy;
        ty0 = a < b ? a : b;
        ty1 = a < b ? b : a;
      } else if (oy < 0 || oy >= boxY) {
        continue;
      }

      const tMin = Math.max(tx0, ty0, tz0);
      const tMax = Math.min(tx1, ty1, tz1);
      if (tMax <= tMin + 1e-6) continue;

      let sumSoft = 0;
      let sumBone = 0;
      let touchedCount = 0;

      for (let t = tMin + 0.5 * dt; t < tMax; t += dt) {
        const xi = Math.floor((ox + t * dx) * invSx);
        const yi = Math.floor((oy + t * dy) * invSy);
        const zi = Math.floor((oz + t * dz) * invSz);
        if (xi < 0 || xi >= nx || yi < 0 || yi >= yEff || zi < 0 || zi >= nz) {
          continue;
        }
        const volIdx = zi * strideZ + yi * nx + xi;
        const hu = ctData[volIdx];
        const lutIdx = hu - HU_MIN;
        let muSoft;
        let muBone;
        let sal;
        if (lutIdx >= 0 && lutIdx < HU_LUT_SIZE) {
          muSoft = softLut[lutIdx];
          muBone = boneLut[lutIdx];
          sal = salienceLut[lutIdx];
        } else {
          muSoft = evalSoftAttenuation(hu);
          muBone = evalBoneAttenuation(hu);
          sal = evalSalience(hu, muBone);
        }
        sumSoft += muSoft;
        sumBone += muBone;

        if (hasLabels) {
          const lbl = labelData[volIdx];
          if (lbl > 0 && lbl < 64) {
            if (rayScore[lbl] === 0) {
              touched[touchedCount++] = lbl;
            }
            rayScore[lbl] += sal * dt;
          }
        }
      }

      const outIdx = rowOff + u;
      softProj[outIdx] = sumSoft * dt;
      boneProj[outIdx] = sumBone * dt;
      finalizeRay(outIdx, touchedCount, bitmaskLo, bitmaskHi, primaryLabel);
    }
  }

  return {
    angleDeg: angle,
    tiltDeg: tilt,
    projW,
    projH,
    physW,
    physH,
    softProj,
    boneProj,
    bitmaskLo,
    bitmaskHi,
    primaryLabel,
    edgeLabels: getProjectionEdgeLabels(angle, tilt),
  };
}

function boxBlur2D(src, dst, tmp, w, h, radius) {
  if (radius <= 0 || w <= 0 || h <= 0) {
    dst.set(src);
    return;
  }
  const win = radius * 2 + 1;
  const invWin = 1 / win;

  // Horizontal pass: src -> tmp
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = src[row] * radius;
    for (let i = 0; i <= radius; i++) {
      sum += src[row + (i < w ? i : w - 1)];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * invWin;
      const addIdx = x + radius + 1;
      const subIdx = x - radius;
      sum += src[row + (addIdx < w ? addIdx : w - 1)] - src[row + (subIdx >= 0 ? subIdx : 0)];
    }
  }

  // Vertical pass: tmp -> dst
  for (let x = 0; x < w; x++) {
    let sum = tmp[x] * radius;
    for (let j = 0; j <= radius; j++) {
      sum += tmp[(j < h ? j : h - 1) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * invWin;
      const addY = y + radius + 1;
      const subY = y - radius;
      sum +=
        tmp[(addY < h ? addY : h - 1) * w + x] -
        tmp[(subY >= 0 ? subY : 0) * w + x];
    }
  }
}

export function renderRadiographGrayscale(
  projection,
  presetKey = 'rx_standard',
  { sharpenEnabled = true } = {}
) {
  const preset = XRAY_PRESETS[presetKey] || XRAY_PRESETS.rx_standard;
  const { projW, projH, softProj, boneProj } = projection;
  const n = projW * projH;
  const gray = new Uint8Array(n);
  const attenuationPct = new Uint8Array(n);
  if (n === 0) {
    return { gray, attenuationPct };
  }

  const raw = new Float32Array(n);
  const { softWeight, boneWeight, exposure, localContrast, edgeDetail, gamma, invert } = preset;
  let maxRaw = 0;
  for (let i = 0; i < n; i++) {
    const val = softWeight * softProj[i] + boneWeight * boneProj[i];
    raw[i] = val;
    if (val > maxRaw) maxRaw = val;
  }

  if (maxRaw <= 1e-6) {
    if (invert) {
      gray.fill(Math.round(0.92 * 255));
    }
    return { gray, attenuationPct };
  }

  // Histogram O(N) para p02 y p99 sobre vóxeles por encima de 2% del máximo
  const thresh = maxRaw * 0.02;
  const nBins = 512;
  const hist = new Uint32Array(nBins);
  const histScale = (nBins - 1) / maxRaw;
  let fgCount = 0;
  for (let i = 0; i < n; i++) {
    const v = raw[i];
    if (v > thresh) {
      let b = Math.floor(v * histScale);
      if (b < 0) b = 0;
      else if (b >= nBins) b = nBins - 1;
      hist[b] += 1;
      fgCount += 1;
    }
  }

  let p02 = 0;
  let p99 = maxRaw;
  if (fgCount > 0) {
    const target02 = fgCount * 0.02;
    const target99 = fgCount * 0.99;
    let cum = 0;
    let got02 = false;
    for (let b = 0; b < nBins; b++) {
      cum += hist[b];
      if (!got02 && cum >= target02) {
        p02 = (b + 0.5) / histScale;
        got02 = true;
      }
      if (cum >= target99) {
        p99 = (b + 0.5) / histScale;
        break;
      }
    }
  }

  const lowRef = p02 * 0.5;
  const spanInv = 1 / Math.max(p99 - lowRef, 1e-4);
  const base = new Float32Array(n);
  const normArr = new Float32Array(n);
  let maxBase = 0;
  for (let i = 0; i < n; i++) {
    let norm = (raw[i] - lowRef) * spanInv;
    if (norm < 0) norm = 0;
    else if (norm > 1.35) norm = 1.35;
    normArr[i] = norm;
    const bVal = 1 - Math.exp(-exposure * norm);
    base[i] = bVal;
    if (bVal > maxBase) maxBase = bVal;
  }

  const invMaxBase = 1 / Math.max(maxBase, 1e-4);
  for (let i = 0; i < n; i++) {
    base[i] *= invMaxBase;
  }

  const low = new Float32Array(n);
  const low2 = new Float32Array(n);
  const mid = new Float32Array(n);
  const tmp = new Float32Array(n);

  const lowRad = Math.max(3, Math.round(Math.min(projW, projH) * 0.06));
  boxBlur2D(base, low2, tmp, projW, projH, lowRad);
  boxBlur2D(low2, low, tmp, projW, projH, lowRad);
  boxBlur2D(base, mid, tmp, projW, projH, 1);

  const effEdgeDetail = sharpenEnabled ? edgeDetail : edgeDetail * 0.35;

  for (let i = 0; i < n; i++) {
    const b = base[i];
    let enh = b + localContrast * (b - low[i]) + effEdgeDetail * (b - mid[i]);
    if (enh < 0) enh = 0;
    else if (enh > 1) enh = 1;
    enh = Math.pow(enh, gamma);

    const nVal = normArr[i];
    const bgFade = nVal >= 0.06 ? 1 : Math.max(0, nVal / 0.06);
    enh *= bgFade;

    const finalNorm = invert ? 0.92 * (1 - enh) : enh;
    const gByte = Math.round(finalNorm * 255);
    gray[i] = gByte < 0 ? 0 : gByte > 255 ? 255 : gByte;

    const pct = Math.round((nVal > 1 ? 1 : nVal < 0 ? 0 : nVal) * 100);
    attenuationPct[i] = pct;
  }

  return { gray, attenuationPct };
}

export function pixelHasLabel(projection, idx, labelIndex) {
  if (!projection || idx < 0 || labelIndex <= 0 || labelIndex >= 64) return false;
  if (labelIndex < 32) {
    return ((projection.bitmaskLo[idx] >>> labelIndex) & 1) === 1;
  }
  return ((projection.bitmaskHi[idx] >>> (labelIndex - 32)) & 1) === 1;
}

export function getOverlappingLabelsAt(projection, idx) {
  if (!projection || idx < 0 || idx >= projection.primaryLabel.length) {
    return [];
  }
  const lo = projection.bitmaskLo[idx];
  const hi = projection.bitmaskHi[idx];
  if (lo === 0 && hi === 0) return [];

  const primary = projection.primaryLabel[idx];
  const out = [];
  if (primary > 0 && primary < 64 && pixelHasLabel(projection, idx, primary)) {
    out.push(primary);
  }

  for (let lbl = 1; lbl < 32; lbl++) {
    if (lbl !== primary && ((lo >>> lbl) & 1) === 1) {
      out.push(lbl);
    }
  }
  for (let lbl = 32; lbl < 64; lbl++) {
    if (lbl !== primary && ((hi >>> (lbl - 32)) & 1) === 1) {
      out.push(lbl);
    }
  }
  return out;
}
