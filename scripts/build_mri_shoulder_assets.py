#!/usr/bin/env python3
"""
Construye los activos reales de RM 3D del hombro y mallas 3D anatómicas para
AbdoTAC 3D (región `shoulder_mri` / pestaña `RM -> Hombro`) combinando:
  - TotalSegmentator MRI Dataset v3.0.0 (`CC-BY-4.0`, doi:10.5281/zenodo.22688334):
    volúmenes RM reales y segmentaciones óseas/torácicas de referencia.
  - MuscleMap Toolbox v1.4 (`MIT`, doi:10.5281/zenodo.21929873):
    segmentación contrast-agnostic del manguito rotador y musculatura escapular.

Uso:
  /usr/bin/python3 scripts/build_mri_shoulder_assets.py --subject s1185 --side right --case-id s1185 --out-dir assets/shoulder_mri/s1185
  /usr/bin/python3 scripts/build_mri_shoulder_assets.py --subject s0948 --side left --case-id s0948 --out-dir assets/shoulder_mri/s0948

Si los NIfTI/caché de MuscleMap ya existen en `--cache-dir`, corre únicamente con numpy + scipy.
Si falta la segmentación muscular en caché, descarga desde Zenodo/Dropbox e invoca `--venv-python`
(`/tmp/musclemap_venv/bin/python`) para ejecutar MuscleMap v1.4 en CPU.
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import (
    binary_closing,
    binary_dilation,
    binary_fill_holes,
    gaussian_filter,
    label as cc_label,
    zoom,
)

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from build_ct_abdomen_assets import (  # noqa: E402
    best_slice_index,
    ensure_outward_winding_and_normals,
    grid_zyx_to_world,
    pack_glb,
    surface_nets,
    taubin_smooth,
)

DROPBOX_V300_URL = (
    "https://www.dropbox.com/scl/fi/1ihfp6spms0aqd21kxi1a/"
    "TotalsegmentatorMRI_dataset_v300.zip?rlkey=mgsc93715ihzfla9l4pqjwj18&st=n2rr0qln&dl=1"
)
ZENODO_V300_URL = (
    "https://zenodo.org/records/22688334/files/TotalsegmentatorMRI_dataset_v300.zip?download=1"
)

SUBJECT_PRESETS = {
    "s1185": {
        "side": "right",
        "demographics": "Hombre, 63 años, hombro derecho · RM 3.0T GRE T1",
    },
    "s0948": {
        "side": "left",
        "demographics": "Mujer, 39 años, hombro izquierdo · RM 1.5T Dixon",
    },
}

# 14 estructuras anatómicas del hombro en orden de labelIndex 1..14
SHOULDER_MRI_SPECS = [
    {"label": 1, "id": "humero_proximal", "source": "gt", "step": 2, "iso": 0.42, "sigma": 0.78},
    {"label": 2, "id": "escapula", "source": "gt", "step": 2, "iso": 0.36, "sigma": 0.72},
    {"label": 3, "id": "clavicula", "source": "gt", "step": 2, "iso": 0.38, "sigma": 0.74},
    {"label": 4, "id": "supraespinoso", "source": "mm", "step": 2, "iso": 0.38, "sigma": 0.75},
    {"label": 5, "id": "infraespinoso", "source": "mm", "step": 2, "iso": 0.40, "sigma": 0.78},
    {"label": 6, "id": "subescapular", "source": "mm", "step": 2, "iso": 0.40, "sigma": 0.78},
    {"label": 7, "id": "deltoides", "source": "mm", "step": 2, "iso": 0.42, "sigma": 0.82},
    {"label": 8, "id": "trapecio", "source": "mm", "step": 2, "iso": 0.38, "sigma": 0.75},
    {"label": 9, "id": "elevador_escapula", "source": "mm", "step": 1, "iso": 0.35, "sigma": 0.72},
    {"label": 10, "id": "romboides", "source": "mm", "step": 1, "iso": 0.35, "sigma": 0.72},
    {"label": 11, "id": "dorsal_ancho", "source": "mm", "step": 2, "iso": 0.38, "sigma": 0.76},
    {"label": 12, "id": "vertice_pulmonar", "source": "gt", "step": 2, "iso": 0.42, "sigma": 0.82},
    {"label": 13, "id": "columna_cervicotoracica", "source": "gt", "step": 2, "iso": 0.42, "sigma": 0.80},
    {"label": 14, "id": "musculatura_paravertebral", "source": "gt", "step": 2, "iso": 0.40, "sigma": 0.78},
]

# Orden estricto de composición (las referencias óseas GT prevalecen en cualquier borde)
COMPOSITING_ORDER = (
    "vertice_pulmonar",
    "musculatura_paravertebral",
    "dorsal_ancho",
    "trapecio",
    "romboides",
    "elevador_escapula",
    "deltoides",
    "subescapular",
    "infraespinoso",
    "supraespinoso",
    "columna_cervicotoracica",
    "clavicula",
    "escapula",
    "humero_proximal",
)

THIN_OR_COMPLEX_IDS = {"escapula", "clavicula", "elevador_escapula", "romboides", "supraespinoso"}

NIFTI_DTYPES = {
    2: np.dtype("<u1"),
    4: np.dtype("<i2"),
    8: np.dtype("<i4"),
    16: np.dtype("<f4"),
    64: np.dtype("<f8"),
    256: np.dtype("<i1"),
    512: np.dtype("<u2"),
    768: np.dtype("<u4"),
}


def load_nifti_with_affine(nii_path: Path, dtype=np.float32, apply_scaling: bool = True):
    """Carga NIfTI (.nii/.nii.gz) y devuelve (arr_xyz, spacing_xyz, affine_4x4)."""
    raw = nii_path.read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)

    dim = struct.unpack_from("<8h", raw, 40)
    dtype_code = struct.unpack_from("<h", raw, 70)[0]
    pixdim = struct.unpack_from("<8f", raw, 76)
    vox_offset = int(struct.unpack_from("<f", raw, 108)[0])
    scl_slope = float(struct.unpack_from("<f", raw, 112)[0])
    scl_inter = float(struct.unpack_from("<f", raw, 116)[0])
    qform_code, sform_code = struct.unpack_from("<hh", raw, 252)

    ndim = int(dim[0])
    shape = tuple(int(d) for d in dim[1 : 1 + ndim])
    file_dt = NIFTI_DTYPES.get(dtype_code, np.dtype("<f4"))
    arr = np.frombuffer(raw, dtype=file_dt, offset=vox_offset).reshape(shape, order="F")

    if apply_scaling and np.isfinite(scl_slope) and scl_slope != 0.0:
        inter = scl_inter if np.isfinite(scl_inter) else 0.0
        if scl_slope != 1.0 or inter != 0.0:
            arr = arr.astype(np.float32) * scl_slope + inter
    if dtype is not None and arr.dtype != np.dtype(dtype):
        arr = arr.astype(dtype)

    affine = np.eye(4, dtype=np.float64)
    if sform_code > 0:
        affine[0] = struct.unpack_from("<4f", raw, 280)
        affine[1] = struct.unpack_from("<4f", raw, 296)
        affine[2] = struct.unpack_from("<4f", raw, 312)
    else:
        affine[0, 0] = abs(float(pixdim[1] or 1.0))
        affine[1, 1] = abs(float(pixdim[2] or 1.0))
        affine[2, 2] = abs(float(pixdim[3] or 1.0))

    sp_xyz = tuple(abs(float(pixdim[i] or 1.0)) for i in (1, 2, 3))
    return arr, sp_xyz, affine


def reorient_ras_xyz_to_lps_zyx(arr_xyz: np.ndarray, affine: np.ndarray, sp_xyz: tuple[float, float, float]):
    """
    Reorienta cualquier volumen con sform RAS (+R, +A, +S) al orden canónico
    LPS de AbdoTAC 3D: [Z (I->S), Y (A->P), X (R->L)].
    """
    rot = affine[:3, :3]
    ras_to_vox: dict[int, tuple[int, bool]] = {}
    for vox_ax in range(3):
        col = rot[:, vox_ax]
        ras_ax = int(np.argmax(np.abs(col)))
        sign = float(col[ras_ax])
        # Destino requiere: RAS axis 0 (R->L, flip if +R), axis 1 (A->P, flip if +A), axis 2 (I->S, flip if -S)
        if ras_ax in (0, 1):
            flip = sign > 0.0
        else:
            flip = sign < 0.0
        ras_to_vox[ras_ax] = (vox_ax, flip)

    if len(ras_to_vox) != 3:
        raise RuntimeError(f"Affine degenerado al reorientar a LPS [Z,Y,X]: {affine}")

    z_ax, z_flip = ras_to_vox[2]
    y_ax, y_flip = ras_to_vox[1]
    x_ax, x_flip = ras_to_vox[0]

    out = np.transpose(arr_xyz, (z_ax, y_ax, x_ax))
    if z_flip:
        out = out[::-1, :, :]
    if y_flip:
        out = out[:, ::-1, :]
    if x_flip:
        out = out[:, :, ::-1]
    out_sp_xyz = (float(sp_xyz[x_ax]), float(sp_xyz[y_ax]), float(sp_xyz[z_ax]))
    return np.ascontiguousarray(out), out_sp_xyz


def load_ts_cd_entries(cd_cache: Path) -> dict:
    if not cd_cache.exists():
        hdr = subprocess.check_output(["curl", "-fsSIL", DROPBOX_V300_URL], timeout=30).decode("utf-8", errors="replace")
        cl = [int(l.split(":")[1].strip()) for l in hdr.splitlines() if l.lower().startswith("content-length:")][-1]
        tail = subprocess.check_output(["curl", "-fsSL", "-r", f"{cl - 65557}-{cl - 1}", DROPBOX_V300_URL], timeout=45)
        loc = tail.rfind(b"PK\x06\x07")
        _, z64_off, _ = struct.unpack_from("<IQI", tail, loc + 4)
        z64 = subprocess.check_output(["curl", "-fsSL", "-r", f"{z64_off}-{z64_off + 128}", DROPBOX_V300_URL], timeout=30)
        cd_sz = struct.unpack_from("<Q", z64, 40)[0]
        cd_off = struct.unpack_from("<Q", z64, 48)[0]
        cd_bytes = subprocess.check_output(["curl", "-fsSL", "-r", f"{cd_off}-{cd_off + cd_sz - 1}", DROPBOX_V300_URL], timeout=60)
        cd_cache.write_bytes(cd_bytes)

    cd_full = cd_cache.read_bytes()
    entries = {}
    pos = 0
    while pos + 46 <= len(cd_full):
        if cd_full[pos : pos + 4] != b"PK\x01\x02":
            pos = cd_full.find(b"PK\x01\x02", pos + 1)
            if pos == -1:
                break
            continue
        cm, _, _, _, csz, usz, fn_len, ex_len, cm_len, _, _, _, loff = struct.unpack_from(
            "<HHHIIIHHHHHII", cd_full, pos + 10
        )
        fn = cd_full[pos + 46 : pos + 46 + fn_len].decode("utf-8", errors="replace")
        ex = cd_full[pos + 46 + fn_len : pos + 46 + fn_len + ex_len]
        if loff == 0xFFFFFFFF or csz == 0xFFFFFFFF or usz == 0xFFFFFFFF:
            ep = 0
            while ep + 4 <= len(ex):
                eid, esz = struct.unpack_from("<HH", ex, ep)
                if eid == 0x0001:
                    off = ep + 4
                    if usz == 0xFFFFFFFF:
                        usz = struct.unpack_from("<Q", ex, off)[0]
                        off += 8
                    if csz == 0xFFFFFFFF:
                        csz = struct.unpack_from("<Q", ex, off)[0]
                        off += 8
                    if loff == 0xFFFFFFFF:
                        loff = struct.unpack_from("<Q", ex, off)[0]
                        off += 8
                    break
                ep += 4 + esz
        entries[fn] = (cm, csz, usz, loff)
        pos += 46 + fn_len + ex_len + cm_len
    return entries


def ensure_ts_entry(entries: dict, entry_name: str, out_path: Path) -> Path:
    if out_path.exists() and out_path.stat().st_size > 100:
        return out_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cm, csz, _, loff = entries[entry_name]
    end = loff + 30 + len(entry_name) + 4096 + csz
    last_err = None
    for url in (DROPBOX_V300_URL, ZENODO_V300_URL):
        try:
            raw = subprocess.check_output(
                ["curl", "-fsSL", "--retry", "3", "--max-time", "120", "-r", f"{loff}-{end}", url],
                timeout=150,
            )
            lfn_len, lex_len = struct.unpack_from("<HH", raw, 26)
            payload = raw[30 + lfn_len + lex_len : 30 + lfn_len + lex_len + csz]
            data = zlib.decompress(payload, -15) if cm == 8 else payload
            tmp = out_path.with_suffix(".tmp")
            tmp.write_bytes(data)
            tmp.replace(out_path)
            return out_path
        except Exception as e:
            last_err = e
    raise RuntimeError(f"No se pudo descargar {entry_name}: {last_err}")


def clean_muscle_mask(mask: np.ndarray, min_rel: float = 0.15) -> np.ndarray:
    if not np.any(mask):
        return mask
    closed = binary_closing(mask, iterations=1)
    lab, n = cc_label(closed)
    if n == 0:
        return closed
    counts = np.bincount(lab.ravel())
    counts[0] = 0
    mx = counts.max()
    keep = np.zeros_like(closed, dtype=bool)
    for cid in range(1, n + 1):
        if counts[cid] >= max(40, mx * min_rel):
            keep |= lab == cid
    return binary_fill_holes(keep)


def resample_binary_mask(mask_zyx: np.ndarray, factors_zyx: tuple[float, float, float]) -> np.ndarray:
    smooth = gaussian_filter(mask_zyx.astype(np.float32), sigma=0.45)
    rs = zoom(smooth, factors_zyx, order=1, mode="nearest")
    return rs >= 0.42


def build_body_envelope(img_zyx: np.ndarray, label_zyx: np.ndarray) -> np.ndarray:
    nz, _, nx = img_zyx.shape
    pos = img_zyx[img_zyx > 0]
    p99 = float(np.percentile(pos, 99.0)) if pos.size > 0 else 1.0
    fg = (img_zyx > max(5.0, 0.03 * p99)) | (label_zyx > 0)
    closed = binary_closing(fg, iterations=2)
    comp_map, n_comp = cc_label(closed)
    if n_comp > 0:
        counts = np.bincount(comp_map.ravel())
        counts[0] = 0
        body = comp_map == int(np.argmax(counts))
    else:
        body = closed
    for z in range(nz):
        if np.any(body[z]):
            body[z] = binary_fill_holes(body[z])
    for x in range(nx):
        if np.any(body[:, :, x]):
            body[:, :, x] = binary_fill_holes(body[:, :, x])
    body = binary_dilation(body, iterations=2)
    return body | (label_zyx > 0)


def write_shoulder_attribution(
    dest: Path,
    subject_id: str,
    side: str,
    demographics: str,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    vol_bytes: int,
    lbl_bytes: int,
) -> None:
    side_es = "derecho" if side == "right" else "izquierdo"
    content = f"""# Atribución de Datos de RM 3D del Hombro y Manguito Rotador

## Fuentes de Imagen y Segmentación
- **Imagen RM 3D y estructuras óseas/torácicas de referencia:** [TotalSegmentator MRI Dataset v3.0.0](https://zenodo.org/records/22688334) (serie `{subject_id}`, hombro {side_es}, {demographics} -> caso `{case_id}`, *D'Antonoli TA et al., Radiology AI 2025*, **CC BY 4.0**).
- **Segmentación muscular contrast-agnostic:** [MuscleMap Toolbox v1.4](https://github.com/MuscleMap/MuscleMap) ([pesos en Zenodo 21929873](https://zenodo.org/records/21929873), **MIT License**), generando los músculos del manguito rotador (`supraespinoso`, `infraespinoso`, `subescapular`) y musculatura deltoidea/periescapular (`deltoides`, `trapecio`, `elevador de la escápula`, `romboides`, `dorsal ancho`).
- **Licencias:**
  - CC BY 4.0: https://creativecommons.org/licenses/by/4.0/deed.es
  - MIT License: https://opensource.org/license/mit

## Activos Generados para AbdoTAC 3D · RM Hombro
- `ct_volume.i16.gz`: Volumen RM 3D isotrópico (`int16` little-endian `0..1200`, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, espaciado `{meta['spacingMm']} mm`, {vol_bytes / (1024 * 1024):.2f} MB).
- `label_volume.u8.gz`: Máscara anatómica de 14 estructuras (`uint8`, etiquetas `0..14`: complejo óseo del hombro, manguito rotador, musculatura escapular y relaciones cervicotorácicas, {lbl_bytes / 1024:.1f} KB).
- `organs_shoulder_mri.glb`: Mallas 3D suavizadas de las 14 estructuras + referencia esquelética ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_shoulder_mri_case(
    subject_id: str,
    side: str,
    case_id: str,
    assets_dir: Path,
    cache_dir: Path | None = None,
    venv_python: str = "/tmp/musclemap_venv/bin/python",
) -> dict:
    preset = SUBJECT_PRESETS.get(subject_id, {})
    demographics = preset.get("desc", preset.get("demographics", f"RM hombro {side}"))
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache = cache_dir or (Path(tempfile.gettempdir()) / f"ts_mri_cache/{subject_id}")

    gt_names = [
        f"humerus_{side}",
        f"scapula_{side}",
        f"clavicula_{side}",
        f"lung_{side}",
        "vertebrae",
        f"autochthon_{side}",
    ]

    need_download = not (cache / "mri.nii.gz").exists() or any(
        not (cache / f"{g}.nii.gz").exists() for g in gt_names
    )
    if need_download:
        cd_entries = load_ts_cd_entries(Path(tempfile.gettempdir()) / "ts_mri_v300_cd.bin")
        prefix = f"Totalsegmentator_dataset_v300/{subject_id}/"
        ensure_ts_entry(cd_entries, prefix + "mri.nii.gz", cache / "mri.nii.gz")
        for g in gt_names:
            ensure_ts_entry(cd_entries, prefix + f"segmentations/{g}.nii.gz", cache / f"{g}.nii.gz")

    mm_slab_path = cache / "musclemap_slab.nii.gz"
    zrange_path = cache / "shoulder_zrange.json"
    if not mm_slab_path.exists() or not zrange_path.exists():
        probe_script = Path("/tmp/shoulder_qc/probe_shoulder.py")
        if not probe_script.exists() or not Path(venv_python).exists():
            raise RuntimeError(
                f"[{case_id}:shoulder_mri] Falta {mm_slab_path} y no está disponible {venv_python} para ejecutar MuscleMap."
            )
        subprocess.check_call([venv_python, "-u", str(probe_script), "--subjects", subject_id])

    zrange = json.loads(zrange_path.read_text())
    z0, z1 = int(zrange["z0"]), int(zrange["z1"])

    mri_xyz, raw_sp_xyz, mri_aff = load_nifti_with_affine(cache / "mri.nii.gz", dtype=np.float32, apply_scaling=True)
    mm_xyz, _, mm_aff = load_nifti_with_affine(mm_slab_path, dtype=np.int16, apply_scaling=False)
    # Alinear el Z-slab MRI y GT exactamente al mismo rango [z0:z1] de MuscleMap
    mri_slab_xyz = mri_xyz[:, :, z0:z1]
    if mm_xyz.shape != mri_slab_xyz.shape:
        raise RuntimeError(f"[{case_id}:shoulder_mri] Forma distinta MRI slab {mri_slab_xyz.shape} vs MuscleMap {mm_xyz.shape}")

    img_zyx, sp_xyz = reorient_ras_xyz_to_lps_zyx(mri_slab_xyz, mri_aff, raw_sp_xyz)
    mm_zyx, _ = reorient_ras_xyz_to_lps_zyx(mm_xyz, mri_aff, raw_sp_xyz)

    gt_zyx: dict[str, np.ndarray] = {}
    for g in gt_names:
        g_xyz, _, _ = load_nifti_with_affine(cache / f"{g}.nii.gz", dtype=np.int16, apply_scaling=False)
        g_zyx, _ = reorient_ras_xyz_to_lps_zyx(g_xyz[:, :, z0:z1] > 0, mri_aff, raw_sp_xyz)
        gt_zyx[g] = g_zyx

    # Mapear cada estructura a su máscara limpia en resolución de slab
    mm_ids = {
        "supraespinoso": 2101 if side == "left" else 2102,
        "subescapular": 2111 if side == "left" else 2112,
        "infraespinoso": 2121 if side == "left" else 2122,
        "deltoides": 2141 if side == "left" else 2142,
        "trapecio": 1161 if side == "left" else 1162,
        "elevador_escapula": 1101 if side == "left" else 1102,
        "romboides": 4101 if side == "left" else 4102,
        "dorsal_ancho": 5141 if side == "left" else 5142,
    }

    slab_masks: dict[str, np.ndarray] = {
        "humero_proximal": gt_zyx[f"humerus_{side}"],
        "escapula": gt_zyx[f"scapula_{side}"],
        "clavicula": gt_zyx[f"clavicula_{side}"],
        "vertice_pulmonar": gt_zyx[f"lung_{side}"],
        "columna_cervicotoracica": gt_zyx["vertebrae"],
        "musculatura_paravertebral": gt_zyx[f"autochthon_{side}"],
    }
    for oid, mid in mm_ids.items():
        slab_masks[oid] = clean_muscle_mask(mm_zyx == mid, min_rel=0.12)

    for spec in SHOULDER_MRI_SPECS:
        cnt = int(slab_masks[spec["id"]].sum())
        if cnt < 100:
            raise RuntimeError(f"[{case_id}:shoulder_mri] Estructura '{spec['id']}' insuficiente en slab bruto: {cnt} vox")

    # Definir caja de recorte unilateral del complejo del hombro + cintura escapular + columna/vértice med.
    nz_s, ny_s, nx_s = img_zyx.shape
    sx_raw, sy_raw, sz_raw = sp_xyz

    sc_zs = np.where(slab_masks["escapula"])[0]
    cl_zs = np.where(slab_masks["clavicula"])[0]
    hu_zs = np.where(slab_masks["humero_proximal"])[0]
    el_zs = np.where(slab_masks["elevador_escapula"])[0]

    z_top_max = max(int(sc_zs.max()), int(cl_zs.max()), int(el_zs.max()))
    z_hi = min(nz_s, z_top_max + int(round(12.0 / sz_raw)) + 1)
    # Recortar la diáfisis humeral inferior demasiado distal para centrar el visor en la articulación y el manguito
    hu_cap_lo = int(hu_zs.max()) - int(round(182.0 / sz_raw))
    z_lo = max(0, min(int(sc_zs.min()) - int(round(18.0 / sz_raw)), hu_cap_lo))

    shoulder_core_union = np.zeros_like(slab_masks["escapula"], dtype=bool)
    for oid in (
        "humero_proximal",
        "escapula",
        "clavicula",
        "supraespinoso",
        "infraespinoso",
        "subescapular",
        "deltoides",
        "trapecio",
        "elevador_escapula",
        "romboides",
        "dorsal_ancho",
    ):
        shoulder_core_union |= slab_masks[oid]
    shoulder_core_union[:z_lo, :, :] = False
    shoulder_core_union[z_hi:, :, :] = False

    core_z, core_y, core_x = np.where(shoulder_core_union)
    vert_sub = slab_masks["columna_cervicotoracica"][z_lo:z_hi, :, :]
    vert_y, vert_x = np.where(vert_sub)[1], np.where(vert_sub)[2]

    pad_y = int(round(14.0 / sy_raw))
    pad_x = int(round(14.0 / sx_raw))
    y_lo = max(0, min(int(core_y.min()), int(vert_y.min())) - pad_y)
    y_hi = min(ny_s, max(int(core_y.max()), int(vert_y.max())) + pad_y + 1)

    if side == "right":
        # Hombro derecho (X pequeña = lateral derecho -> X mayor = línea media vertebral)
        x_lo = max(0, int(core_x.min()) - pad_x)
        x_hi = min(nx_s, max(int(vert_x.max()), int(core_x.max())) + pad_x + 1)
    else:
        # Hombro izquierdo (X pequeña = línea media vertebral -> X mayor = lateral izquierdo)
        x_lo = max(0, min(int(vert_x.min()), int(core_x.min())) - pad_x)
        x_hi = min(nx_s, int(core_x.max()) + pad_x + 1)

    img_crop = img_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]
    crop_masks = {
        oid: m[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi] for oid, m in slab_masks.items()
    }

    # Remuestreo isotrópico a 1.15 mm (o 1.20 / 1.25 mm si i16.gz superara 6.5 MB)
    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    spec_by_id = {s["id"]: s for s in SHOULDER_MRI_SPECS}

    ct_ds = None
    label_ds = None
    spacing_mm = [1.15, 1.15, 1.15]
    p995 = 1.0
    vol_bytes = 0
    lbl_bytes = 0

    for target_sp in (1.15, 1.20, 1.25):
        factors = (sz_raw / target_sp, sy_raw / target_sp, sx_raw / target_sp)
        img_rs = zoom(img_crop, factors, order=1, mode="nearest")
        nz, ny, nx = img_rs.shape
        spacing_mm = [
            round((img_crop.shape[2] * sx_raw) / nx, 3),
            round((img_crop.shape[1] * sy_raw) / ny, 3),
            round((img_crop.shape[0] * sz_raw) / nz, 3),
        ]

        label_cand = np.zeros((nz, ny, nx), dtype=np.uint8)
        for oid in COMPOSITING_ORDER:
            m_rs = resample_binary_mask(crop_masks[oid], factors)
            if oid in THIN_OR_COMPLEX_IDS:
                m_rs = binary_closing(m_rs, iterations=1)
            label_cand[m_rs] = spec_by_id[oid]["label"]

        body = build_body_envelope(img_rs, label_cand)
        fg_vals = img_rs[body & (img_rs > 0)]
        p1 = float(np.percentile(fg_vals, 1.0)) if fg_vals.size > 0 else 0.0
        p995 = float(np.percentile(fg_vals, 99.5)) if fg_vals.size > 0 else 1.0
        denom = max(p995 - p1, 1e-4)
        vol_f = ((img_rs - p1) / denom) * 1050.0
        vol_i16 = np.clip(np.rint(vol_f), 0, 1200).astype(np.int32)
        vol_i16[~body] = 0
        vol_i16[vol_i16 <= 12] = 0
        vol_i16 = np.clip(((vol_i16 + 2) // 4) * 4, 0, 1200).astype("<i2")

        with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
            f.write(vol_i16.tobytes(order="C"))
        with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
            f.write(label_cand.tobytes(order="C"))

        vol_bytes = ct_gz_path.stat().st_size
        lbl_bytes = lbl_gz_path.stat().st_size
        ct_ds = vol_i16
        label_ds = label_cand
        print(
            f"[{case_id}:shoulder_mri] target={target_sp:.2f}mm Crop=({x_hi-x_lo},{y_hi-y_lo},{z_hi-z_lo}) "
            f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm} p99.5={p995:.1f} i16.gz={vol_bytes/(1024*1024):.2f}MB"
        )
        if vol_bytes <= int(6.5 * 1024 * 1024):
            break

    assert ct_ds is not None and label_ds is not None
    nz, ny, nx = ct_ds.shape
    if vol_bytes > int(6.5 * 1024 * 1024):
        raise RuntimeError(f"[{case_id}:shoulder_mri] ct_volume.i16.gz supera 6.5 MB: {vol_bytes}")
    if ct_ds.min() != 0 or ct_ds.max() < 900:
        raise RuntimeError(f"[{case_id}:shoulder_mri] Rango inesperado tras normalización: [{ct_ds.min()}, {ct_ds.max()}]")

    organ_slices = {}
    label_to_id = {}
    for spec in SHOULDER_MRI_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:shoulder_mri] Etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Invariantes anatómicos estrictos en Z (Inferior < Superior), Y (Anterior < Posterior) y X (Derecha < Izquierda)
    assert (
        organ_slices["clavicula"]["axialRange"][1] > organ_slices["humero_proximal"]["axialRange"][1]
        and organ_slices["clavicula"]["axialRange"][0] > organ_slices["humero_proximal"]["axialRange"][0]
    ), f"[{case_id}:shoulder_mri] Z inválido clavicula vs humero"
    assert organ_slices["supraespinoso"]["axial"] > organ_slices["infraespinoso"]["axial"], (
        f"[{case_id}:shoulder_mri] Z inválido supraespinoso vs infraespinoso"
    )
    assert organ_slices["supraespinoso"]["axial"] > organ_slices["subescapular"]["axial"], (
        f"[{case_id}:shoulder_mri] Z inválido supraespinoso vs subescapular"
    )
    assert organ_slices["elevador_escapula"]["axial"] > organ_slices["dorsal_ancho"]["axial"], (
        f"[{case_id}:shoulder_mri] Z inválido elevador_escapula vs dorsal_ancho"
    )
    assert organ_slices["trapecio"]["axial"] > organ_slices["dorsal_ancho"]["axial"], (
        f"[{case_id}:shoulder_mri] Z inválido trapecio vs dorsal_ancho"
    )
    assert organ_slices["deltoides"]["axial"] > organ_slices["dorsal_ancho"]["axial"], (
        f"[{case_id}:shoulder_mri] Z inválido deltoides vs dorsal_ancho"
    )

    assert organ_slices["clavicula"]["coronal"] < organ_slices["escapula"]["coronal"], (
        f"[{case_id}:shoulder_mri] Y inválido clavicula vs escapula"
    )
    assert organ_slices["subescapular"]["coronal"] < organ_slices["infraespinoso"]["coronal"], (
        f"[{case_id}:shoulder_mri] Y inválido subescapular vs infraespinoso"
    )
    assert organ_slices["clavicula"]["coronal"] < organ_slices["trapecio"]["coronal"], (
        f"[{case_id}:shoulder_mri] Y inválido clavicula vs trapecio"
    )

    if side == "right":
        assert (
            organ_slices["deltoides"]["sagittal"]
            < organ_slices["humero_proximal"]["sagittal"]
            < organ_slices["escapula"]["sagittal"]
            < organ_slices["columna_cervicotoracica"]["sagittal"]
        ), f"[{case_id}:shoulder_mri] X inválido lado derecho deltoides->columna"
        assert organ_slices["humero_proximal"]["sagittal"] < organ_slices["clavicula"]["sagittal"], (
            f"[{case_id}:shoulder_mri] X inválido derecho humero vs clavicula"
        )
        assert organ_slices["humero_proximal"]["sagittal"] < organ_slices["vertice_pulmonar"]["sagittal"], (
            f"[{case_id}:shoulder_mri] X inválido derecho humero vs vertice pulmonar"
        )
    else:
        assert (
            organ_slices["columna_cervicotoracica"]["sagittal"]
            < organ_slices["escapula"]["sagittal"]
            < organ_slices["humero_proximal"]["sagittal"]
            < organ_slices["deltoides"]["sagittal"]
        ), f"[{case_id}:shoulder_mri] X inválido lado izquierdo columna->deltoides"
        assert organ_slices["clavicula"]["sagittal"] < organ_slices["humero_proximal"]["sagittal"], (
            f"[{case_id}:shoulder_mri] X inválido izquierdo clavicula vs humero"
        )
        assert organ_slices["vertice_pulmonar"]["sagittal"] < organ_slices["humero_proximal"]["sagittal"], (
            f"[{case_id}:shoulder_mri] X inválido izquierdo vertice pulmonar vs humero"
        )

    target_height = 0.96
    y_base = 0.14
    sx_mm, sy_mm, sz_mm = spacing_mm
    phys_height_mm = max((nz - 1) * sz_mm, 1e-6)
    scale_m_per_mm = target_height / phys_height_mm
    half_wx = ((nx - 1) * 0.5) * sx_mm * scale_m_per_mm
    half_wz = ((ny - 1) * 0.5) * sy_mm * scale_m_per_mm
    world_bounds = {
        "min": [round(-half_wx, 5), round(y_base, 5), round(-half_wz, 5)],
        "max": [round(half_wx, 5), round(y_base + target_height, 5), round(half_wz, 5)],
    }

    glb_path = assets_dir / "organs_shoulder_mri.glb"
    glb_bytes = 0
    for boost in (0, 1, 2, 3):
        nodes_data = []
        for spec in SHOULDER_MRI_SPECS:
            base_s = spec["step"]
            eff_s = max(1, base_s + (boost if base_s >= 2 else boost // 2))
            m_strides = (eff_s, eff_s, eff_s)
            m = label_ds[::eff_s, ::eff_s, ::eff_s] == spec["label"]
            if spec["id"] in THIN_OR_COMPLEX_IDS:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                if eff_s > 1:
                    eff_s = 1
                    m_strides = (1, 1, 1)
                    m = label_ds == spec["label"]
                    verts_zyx, faces = surface_nets(m, sigma=max(0.65, spec["sigma"] - 0.08), iso=max(0.28, spec["iso"] - 0.08))
                if len(verts_zyx) == 0 or len(faces) == 0:
                    raise RuntimeError(f"[{case_id}:shoulder_mri] Malla vacía para {spec['id']}")
            verts_zyx = taubin_smooth(verts_zyx, faces, iters=6)
            verts_world = grid_zyx_to_world(
                verts_zyx,
                (nx, ny, nz),
                (sx_mm, sy_mm, sz_mm),
                scale_m_per_mm,
                y_base,
                m_strides,
                (1, 1, 1),
            )
            faces, norms = ensure_outward_winding_and_normals(verts_world, faces)
            nodes_data.append({
                "name": spec["id"],
                "label": spec["label"],
                "verts": verts_world,
                "norms": norms,
                "faces": faces,
            })

        # Esqueleto de referencia: unión ósea (húmero, escápula, clavícula y columna)
        ref_s = max(2, 2 + boost)
        ref_strides = (ref_s, ref_s, ref_s)
        skel_sub = (
            (label_ds[::ref_s, ::ref_s, ::ref_s] == 1)
            | (label_ds[::ref_s, ::ref_s, ::ref_s] == 2)
            | (label_ds[::ref_s, ::ref_s, ::ref_s] == 3)
            | (label_ds[::ref_s, ::ref_s, ::ref_s] == 13)
        )
        verts_zyx, faces = surface_nets(binary_closing(skel_sub, iterations=1), sigma=0.75, iso=0.38)
        if len(verts_zyx) > 0 and len(faces) > 0:
            verts_zyx = taubin_smooth(verts_zyx, faces, iters=4)
            verts_world = grid_zyx_to_world(
                verts_zyx,
                (nx, ny, nz),
                (sx_mm, sy_mm, sz_mm),
                scale_m_per_mm,
                y_base,
                ref_strides,
                (1, 1, 1),
            )
            faces, norms = ensure_outward_winding_and_normals(verts_world, faces)
            nodes_data.append({
                "name": "esqueleto_ref",
                "label": 0,
                "verts": verts_world,
                "norms": norms,
                "faces": faces,
            })

        glb_bytes = pack_glb(nodes_data, glb_path, case_id)
        print(f"[{case_id}:shoulder_mri] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.85 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:shoulder_mri] GLB supera 3 MB: {glb_bytes}")

    meta = {
        "caseId": case_id,
        "subjectId": subject_id,
        "side": side,
        "region": "shoulder_mri",
        "modality": "MRI-3D-T1",
        "source": "TotalSegmentator MRI + MuscleMap (CC-BY-4.0 / MIT)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    (assets_dir / "volume_meta.json").write_text(
        json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    write_shoulder_attribution(
        assets_dir / "ATTRIBUTION.md",
        subject_id,
        side,
        demographics,
        case_id,
        meta,
        glb_bytes,
        vol_bytes,
        lbl_bytes,
    )
    print(f"[{case_id}:shoulder_mri] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Construir activos RM 3D del hombro (TotalSegmentator MRI + MuscleMap)"
    )
    parser.add_argument("--subject", default="s1185", help="ID en TotalSegmentator MRI v3.0.0 (p.ej. s1185, s0948)")
    parser.add_argument("--side", default="", choices=["", "left", "right"], help="Lateralidad anatómica del hombro")
    parser.add_argument("--case-id", default="", help="ID de caso en la app (por defecto igual a --subject)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/shoulder_mri/<case-id>)")
    parser.add_argument("--cache-dir", default="", help="Directorio caché con mri.nii.gz y musclemap_slab.nii.gz")
    parser.add_argument("--venv-python", default="/tmp/musclemap_venv/bin/python", help="Python con torch+monai para MuscleMap")
    args = parser.parse_args()

    side = args.side or SUBJECT_PRESETS.get(args.subject, {}).get("side", "right")
    case_id = args.case_id or args.subject
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "shoulder_mri" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir
    cache_dir = Path(args.cache_dir) if args.cache_dir else None

    build_shoulder_mri_case(
        subject_id=args.subject,
        side=side,
        case_id=case_id,
        assets_dir=out_dir,
        cache_dir=cache_dir,
        venv_python=args.venv_python,
    )


if __name__ == "__main__":
    main()
