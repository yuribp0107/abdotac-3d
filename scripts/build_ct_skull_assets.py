#!/usr/bin/env python3
"""
Construye los activos reales de TAC craneocervical (huesos del cráneo + vértebras
cervicales C1–C7) y mallas 3D para AbdoTAC 3D (región Cráneo / `skull`)
a partir de los volúmenes del Visible Human Project (BoneHub/visible-human-3d-models,
CC BY 4.0) combinados con atlas óseo individual BodyParts3D (CC BY-SA 2.1 JP)
enmascarado estrictamente dentro del hueso cortical real de cada TAC.

Uso:
  /usr/bin/python3 scripts/build_ct_skull_assets.py --subject 01_Male --case-id vh_male --out-dir assets/skull/vh_male
  /usr/bin/python3 scripts/build_ct_skull_assets.py --subject 02_Female --case-id vh_female --out-dir assets/skull/vh_female

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import argparse
import gzip
import json
import struct
import sys
import tempfile
import zlib
from pathlib import Path

import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import (
    binary_closing,
    binary_erosion,
    binary_fill_holes,
    generate_binary_structure,
    label as cc_label,
)
from scipy.optimize import minimize
from scipy.spatial import cKDTree

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from build_ct_abdomen_assets import (  # noqa: E402
    best_slice_index,
    download_if_needed,
    ensure_outward_winding_and_normals,
    grid_zyx_to_world,
    pack_glb,
    surface_nets,
    taubin_smooth,
)

VH_BASE_URL = (
    "https://huggingface.co/datasets/BoneHub/visible-human-3d-models/resolve/main/"
    "visible_human_3d_models/CT"
)
BP3D_STL_BASE_URL = (
    "https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/main/"
    "assets/BodyParts3D_data/stl"
)

# 1..14: Parcellación anatómica BodyParts3D restringida estrictamente al cráneo real del TAC
# 15..22: Máscaras directas Ground Truth del Visible Human CT (Mandíbula + C1–C7)
SKULL_ORGAN_SPECS = [
    {"label": 1, "id": "frontal", "fmas": ("FMA52734",), "step": 2, "iso": 0.36, "sigma": 0.80},
    {"label": 2, "id": "parietal_derecho", "fmas": ("FMA52788",), "step": 2, "iso": 0.36, "sigma": 0.80},
    {"label": 3, "id": "parietal_izquierdo", "fmas": ("FMA52789",), "step": 2, "iso": 0.36, "sigma": 0.80},
    {"label": 4, "id": "occipital", "fmas": ("FMA52735",), "step": 2, "iso": 0.36, "sigma": 0.80},
    {"label": 5, "id": "temporal_derecho", "fmas": ("FMA52738",), "step": 2, "iso": 0.35, "sigma": 0.80},
    {"label": 6, "id": "temporal_izquierdo", "fmas": ("FMA52739",), "step": 2, "iso": 0.35, "sigma": 0.80},
    {"label": 7, "id": "esfenoides", "fmas": ("FMA52736",), "step": 2, "iso": 0.34, "sigma": 0.78},
    {"label": 8, "id": "etmoides", "fmas": ("FMA52740",), "step": 1, "iso": 0.32, "sigma": 0.72},
    {"label": 9, "id": "maxilar_derecho", "fmas": ("FMA53649",), "step": 2, "iso": 0.35, "sigma": 0.80},
    {"label": 10, "id": "maxilar_izquierdo", "fmas": ("FMA53650",), "step": 2, "iso": 0.35, "sigma": 0.80},
    {"label": 11, "id": "cigomatico_derecho", "fmas": ("FMA52892",), "step": 1, "iso": 0.34, "sigma": 0.76},
    {"label": 12, "id": "cigomatico_izquierdo", "fmas": ("FMA52893",), "step": 1, "iso": 0.34, "sigma": 0.76},
    {"label": 13, "id": "huesos_nasales", "fmas": ("FMA53647", "FMA53648"), "step": 1, "iso": 0.28, "sigma": 0.65},
    {
        "label": 14,
        "id": "palatinos_vomer",
        "fmas": ("FMA53655", "FMA53656", "FMA9710", "FMA54737", "FMA54738"),
        "step": 1,
        "iso": 0.30,
        "sigma": 0.72,
    },
    {"label": 15, "id": "mandibula", "src": "mandible", "step": 2, "iso": 0.38, "sigma": 0.80},
    {"label": 16, "id": "vertebra_c1", "src": "VERTEBRA_C1", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 17, "id": "vertebra_c2", "src": "VERTEBRA_C2", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 18, "id": "vertebra_c3", "src": "VERTEBRA_C3", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 19, "id": "vertebra_c4", "src": "VERTEBRA_C4", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 20, "id": "vertebra_c5", "src": "VERTEBRA_C5", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 21, "id": "vertebra_c6", "src": "VERTEBRA_C6", "step": 1, "iso": 0.36, "sigma": 0.76},
    {"label": 22, "id": "vertebra_c7", "src": "VERTEBRA_C7", "step": 1, "iso": 0.36, "sigma": 0.76},
]

ANCHOR_FMAS = {
    "mandible": ("FMA52748",),
    "atlas": ("FMA12519",),
}

PAIRED_SWAP_LR = {
    2: 3,   # parietal_derecho <-> parietal_izquierdo
    5: 6,   # temporal_derecho <-> temporal_izquierdo
    9: 10,  # maxilar_derecho <-> maxilar_izquierdo
    11: 12, # cigomatico_derecho <-> cigomatico_izquierdo
}


def parse_nrrd_header(path: Path) -> tuple[dict[str, str], dict[str, dict[str, str]], int]:
    raw_head = bytearray()
    with path.open("rb") as f:
        while len(raw_head) < 256 * 1024:
            chunk = f.read(8192)
            if not chunk:
                break
            raw_head.extend(chunk)
            sep_idx = raw_head.find(b"\n\n")
            sep_len = 2
            if sep_idx == -1:
                sep_idx = raw_head.find(b"\r\n\r\n")
                sep_len = 4
            if sep_idx != -1:
                hdr_bytes = bytes(raw_head[:sep_idx])
                data_offset = sep_idx + sep_len
                break
        else:
            raise RuntimeError(f"Cabecera NRRD no encontrada en {path}")

    hdr: dict[str, str] = {}
    segs: dict[str, dict[str, str]] = {}
    for line in hdr_bytes.decode("utf-8", errors="replace").splitlines():
        line_s = line.strip()
        if not line_s or line_s.startswith("#"):
            continue
        if ":=" in line_s:
            k, v = line_s.split(":=", 1)
            for key in ("Name", "LabelValue", "Layer", "Extent"):
                tok = f"_{key}"
                if k.startswith("Segment") and k.endswith(tok):
                    segs.setdefault(k[: -len(tok)], {})[key] = v.strip()
                    break
        elif ":" in line_s:
            k, v = line_s.split(":", 1)
            hdr[k.strip()] = v.strip()
    return hdr, segs, data_offset


def _nrrd_dtype(type_str: str, endian: str = "little") -> np.dtype:
    e = "<" if endian.lower().startswith("little") else ">"
    t = type_str.strip().lower()
    mapping = {
        "unsigned char": np.dtype("u1"),
        "uint8": np.dtype("u1"),
        "signed char": np.dtype("i1"),
        "int8": np.dtype("i1"),
        "short": np.dtype(f"{e}i2"),
        "int16": np.dtype(f"{e}i2"),
        "unsigned short": np.dtype(f"{e}u2"),
        "uint16": np.dtype(f"{e}u2"),
        "int": np.dtype(f"{e}i4"),
        "int32": np.dtype(f"{e}i4"),
        "float": np.dtype(f"{e}f4"),
    }
    return mapping[t]


def stream_nrrd_slab(
    path: Path,
    z_start: int = 0,
    z_end: int | None = None,
    find_nonzero_z: bool = False,
) -> tuple[np.ndarray, dict[str, str], dict[str, dict[str, str]], list[float], tuple[int, int] | None]:
    hdr, segs, data_offset = parse_nrrd_header(path)
    sizes = [int(x) for x in hdr["sizes"].split()]
    kinds = hdr.get("kinds", "").split()
    encoding = hdr.get("encoding", "raw").lower()
    dt = _nrrd_dtype(hdr["type"], hdr.get("endian", "little"))

    # Parse spacing from space directions
    sdirs_raw = hdr.get("space directions", "").replace("none", "").strip()
    spacings = []
    for tok in sdirs_raw.split(")"):
        tok = tok.strip(" (")
        if not tok:
            continue
        vec = [float(v) for v in tok.split(",")]
        spacings.append(float(np.linalg.norm(vec)))
    if len(spacings) < 3:
        spacings = [1.0, 1.0, 1.0]

    has_list_dim = len(sizes) == 4 and (kinds[0] == "list" if kinds else sizes[0] <= 16)
    if has_list_dim:
        nl, nx, ny, nz = sizes
        slice_shape = (ny, nx, nl)
    else:
        nx, ny, nz = sizes[-3], sizes[-2], sizes[-1]
        slice_shape = (ny, nx)

    z0 = max(0, z_start)
    z1 = nz if z_end is None else min(nz, z_end)
    slice_elems = int(np.prod(slice_shape))
    slice_bytes = slice_elems * dt.itemsize

    out_slab = None if find_nonzero_z else np.empty((max(0, z1 - z0),) + slice_shape, dtype=dt)
    nonzero_slices: list[int] = []
    # When find_nonzero_z is True AND z_start==0 we might also need SKULL slab if we store nonzero only;
    # better yet, store nonzero range if requested, or allocate only when needed.
    # For SKULL (uint8, nz~1800) only ~290 slices are non-empty -> collect slices in a dict if find_nonzero_z!
    collected_slices: dict[int, np.ndarray] = {}

    dec = zlib.decompressobj(16 + zlib.MAX_WBITS) if encoding == "gzip" else None
    buf = bytearray()
    cur_z = 0

    with path.open("rb") as f:
        f.seek(data_offset)
        while cur_z < nz:
            if not find_nonzero_z and cur_z >= z1:
                break
            while len(buf) < slice_bytes:
                raw_chunk = f.read(1 << 20)
                if not raw_chunk:
                    if dec is not None:
                        rem = dec.flush()
                        if rem:
                            buf.extend(rem)
                    break
                if dec is not None:
                    buf.extend(dec.decompress(raw_chunk))
                else:
                    buf.extend(raw_chunk)
            if len(buf) < slice_bytes:
                break

            while len(buf) >= slice_bytes and cur_z < nz:
                if find_nonzero_z:
                    sl = np.frombuffer(buf[:slice_bytes], dtype=dt).reshape(slice_shape)
                    if np.any(sl):
                        collected_slices[cur_z] = sl.copy()
                        nonzero_slices.append(cur_z)
                else:
                    if cur_z >= z1:
                        del buf[:slice_bytes]
                        cur_z += 1
                        break
                    if cur_z >= z0:
                        sl = np.frombuffer(buf[:slice_bytes], dtype=dt).reshape(slice_shape)
                        out_slab[cur_z - z0] = sl
                del buf[:slice_bytes]
                cur_z += 1

    if find_nonzero_z:
        if not nonzero_slices:
            raise RuntimeError(f"Sin vóxeles distintos de cero en {path}")
        nz_lo, nz_hi = min(nonzero_slices), max(nonzero_slices) + 1
        slab = np.zeros((nz_hi - nz_lo,) + slice_shape, dtype=dt)
        for zi, sl in collected_slices.items():
            slab[zi - nz_lo] = sl
        return slab, hdr, segs, spacings[:3], (nz_lo, nz_hi)

    assert out_slab is not None
    return out_slab, hdr, segs, spacings[:3], (z0, z1)


def stream_nifti_ct_slab(path: Path, z_lo: int, z_hi: int) -> tuple[np.ndarray, tuple[float, float, float]]:
    with gzip.open(path, "rb") as f:
        hdr_bytes = f.read(348)
    dim = struct.unpack_from("<8h", hdr_bytes, 40)
    dt_code = struct.unpack_from("<h", hdr_bytes, 70)[0]
    pixdim = struct.unpack_from("<8f", hdr_bytes, 76)
    vox_offset = int(struct.unpack_from("<f", hdr_bytes, 108)[0])
    scl_slope = float(struct.unpack_from("<f", hdr_bytes, 112)[0])
    scl_inter = float(struct.unpack_from("<f", hdr_bytes, 116)[0])

    nx, ny, nz = int(dim[1]), int(dim[2]), int(dim[3])
    dt_map = {4: np.dtype("<i2"), 8: np.dtype("<i4"), 16: np.dtype("<f4"), 512: np.dtype("<u2")}
    dt = dt_map[dt_code]

    skip_bytes = vox_offset + z_lo * ny * nx * dt.itemsize
    need_bytes = (z_hi - z_lo) * ny * nx * dt.itemsize

    dec = zlib.decompressobj(16 + zlib.MAX_WBITS)
    buf = bytearray()
    skipped = 0

    with path.open("rb") as f:
        while len(buf) < need_bytes:
            chunk = f.read(1 << 20)
            if not chunk:
                out = dec.flush()
            else:
                out = dec.decompress(chunk)
            if out:
                if skipped < skip_bytes:
                    rem_skip = skip_bytes - skipped
                    if len(out) <= rem_skip:
                        skipped += len(out)
                    else:
                        take = out[rem_skip:]
                        skipped = skip_bytes
                        rem_need = need_bytes - len(buf)
                        buf.extend(take[:rem_need])
                else:
                    rem_need = need_bytes - len(buf)
                    buf.extend(out[:rem_need])
            if not chunk:
                break

    if len(buf) < need_bytes:
        raise RuntimeError(f"Lectura incompleta de NIfTI {path}: {len(buf)} < {need_bytes}")

    raw = np.frombuffer(buf, dtype=dt).reshape((z_hi - z_lo, ny, nx))
    if dt_code == 512:
        # Visible Human CT DICOM->uint16: >=32768 es relleno negativo envuelto (-1024 HU)
        ct_hu = np.where(raw >= 32768, -1024, raw.astype(np.int32) - 1024)
    else:
        if np.isfinite(scl_slope) and scl_slope != 0.0 and (scl_slope != 1.0 or (np.isfinite(scl_inter) and scl_inter != 0.0)):
            ct_hu = np.rint(raw.astype(np.float32) * scl_slope + (scl_inter if np.isfinite(scl_inter) else 0.0)).astype(np.int32)
        else:
            ct_hu = raw.astype(np.int32)
    ct_hu = np.clip(ct_hu, -1024, 3071).astype(np.int32)
    spacing = (abs(float(pixdim[1])), abs(float(pixdim[2])), abs(float(pixdim[3])))
    return ct_hu, spacing


def load_stl_surface_points(stl_path: Path, voxel_grid_mm: float = 1.2) -> np.ndarray:
    data = stl_path.read_bytes()
    ntri = struct.unpack_from("<I", data, 80)[0]
    rec_dt = np.dtype([("n", "<3f4"), ("v", "<3f4", (3,)), ("attr", "<u2")])
    tris = np.frombuffer(data, dtype=rec_dt, offset=84, count=ntri)["v"]  # (ntri, 3, 3)

    v0 = tris[:, 0, :]
    v1 = tris[:, 1, :]
    v2 = tris[:, 2, :]
    pts_list = [
        v0,
        v1,
        v2,
        (v0 + v1 + v2) / 3.0,
        0.5 * (v0 + v1),
        0.5 * (v1 + v2),
        0.5 * (v2 + v0),
    ]
    pts = np.concatenate(pts_list, axis=0).astype(np.float64)
    if voxel_grid_mm > 0 and len(pts) > 0:
        keys = np.round(pts / voxel_grid_mm).astype(np.int64)
        _, uniq_idx = np.unique(keys, axis=0, return_index=True)
        pts = pts[uniq_idx]
    return pts


def dedup_points_grid(pts: np.ndarray, grid_mm: float) -> np.ndarray:
    if len(pts) == 0:
        return pts
    keys = np.round(pts / grid_mm).astype(np.int64)
    _, idx = np.unique(keys, axis=0, return_index=True)
    return pts[idx]


def extract_surface_mm(mask: np.ndarray, spacing_xyz: tuple[float, float, float]) -> np.ndarray:
    struct6 = generate_binary_structure(3, 1)
    surf = mask & (~binary_erosion(mask, structure=struct6, border_value=0))
    zs, ys, xs = np.where(surf)
    if len(zs) == 0:
        zs, ys, xs = np.where(mask)
    sx, sy, sz = spacing_xyz
    return np.stack([xs * sx, ys * sy, zs * sz], axis=1).astype(np.float64)


def _rotation_matrix_xyz(rx: float, ry: float, rz: float) -> np.ndarray:
    cx, sx_v = np.cos(rx), np.sin(rx)
    cy, sy_v = np.cos(ry), np.sin(ry)
    cz, sz_v = np.cos(rz), np.sin(rz)
    Rx = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx_v], [0.0, sx_v, cx]])
    Ry = np.array([[cy, 0.0, sy_v], [0.0, 1.0, 0.0], [-sy_v, 0.0, cy]])
    Rz = np.array([[cz, -sz_v, 0.0], [sz_v, cz, 0.0], [0.0, 0.0, 1.0]])
    return Rz @ Ry @ Rx


SOLID_REG_LABELS = (1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13)


def register_bp3d_to_ct(
    bp3d_bone_pts: dict[int, np.ndarray],
    bp3d_mand_pts: np.ndarray,
    bp3d_c1_pts: np.ndarray,
    ct_cran_surf_mm: np.ndarray,
    ct_mand_surf_mm: np.ndarray,
    ct_c1_center_mm: np.ndarray,
    case_id: str,
) -> tuple[dict[int, np.ndarray], float, float]:
    all_bp_cran = np.concatenate([bp3d_bone_pts[k] for k in SOLID_REG_LABELS], axis=0)
    bp_min, bp_max = all_bp_cran.min(axis=0), all_bp_cran.max(axis=0)
    ct_min, ct_max = ct_cran_surf_mm.min(axis=0), ct_cran_surf_mm.max(axis=0)

    c_bp = 0.5 * (bp_min + bp_max)
    c_ct = 0.5 * (ct_min + ct_max)
    init_scale = (ct_max - ct_min) / np.maximum(bp_max - bp_min, 1e-6)

    # Submuestreo uniforme para registro rápido 9-DOF
    bp_cran_sub = dedup_points_grid(all_bp_cran, 3.2)
    ct_cran_sub = dedup_points_grid(ct_cran_surf_mm, 3.2)
    bp_mand_sub = dedup_points_grid(bp3d_mand_pts, 2.8)
    ct_mand_sub = dedup_points_grid(ct_mand_surf_mm, 2.8)
    bp_c1_mean = bp3d_c1_pts.mean(axis=0)

    if len(bp_cran_sub) > 3500:
        bp_cran_sub = bp_cran_sub[np.linspace(0, len(bp_cran_sub) - 1, 3500, dtype=int)]
    if len(ct_cran_sub) > 5000:
        ct_cran_sub = ct_cran_sub[np.linspace(0, len(ct_cran_sub) - 1, 5000, dtype=int)]
    if len(bp_mand_sub) > 1200:
        bp_mand_sub = bp_mand_sub[np.linspace(0, len(bp_mand_sub) - 1, 1200, dtype=int)]
    if len(ct_mand_sub) > 2000:
        ct_mand_sub = ct_mand_sub[np.linspace(0, len(ct_mand_sub) - 1, 2000, dtype=int)]

    tree_ct_cran = cKDTree(ct_cran_sub)
    tree_ct_mand = cKDTree(ct_mand_sub)

    def apply_9dof(pts: np.ndarray, params_scaled: np.ndarray) -> np.ndarray:
        # params_scaled: [tx(mm), ty(mm), tz(mm), dsx(%), dsy(%), dsz(%), rx(deg), ry(deg), rz(deg)]
        tx, ty, tz, dsx, dsy, dsz, rxd, ryd, rzd = params_scaled
        s = init_scale * (1.0 + np.array([dsx, dsy, dsz]) * 0.01)
        R = _rotation_matrix_xyz(np.deg2rad(rxd), np.deg2rad(ryd), np.deg2rad(rzd))
        return ((pts - c_bp) * s) @ R.T + c_ct + np.array([tx, ty, tz])

    def loss_9dof(params: np.ndarray) -> float:
        # Límites suaves para evitar divergencia
        tx, ty, tz, dsx, dsy, dsz, rxd, ryd, rzd = params
        if max(abs(rxd), abs(ryd), abs(rzd)) > 25.0 or max(abs(dsx), abs(dsy), abs(dsz)) > 35.0:
            return 1e6 + float(np.sum(params ** 2))
        w_cran = apply_9dof(bp_cran_sub, params)
        d_bc, _ = tree_ct_cran.query(w_cran)
        d_cb, _ = cKDTree(w_cran).query(ct_cran_sub)

        w_mand = apply_9dof(bp_mand_sub, params)
        d_bm, _ = tree_ct_mand.query(w_mand)
        d_mb, _ = cKDTree(w_mand).query(ct_mand_sub)

        w_c1 = apply_9dof(bp_c1_mean[None, :], params)[0]
        d_c1 = float(np.linalg.norm(w_c1 - ct_c1_center_mm))

        return (
            1.0 * float(d_bc.mean())
            + 1.0 * float(d_cb.mean())
            + 0.35 * float(d_bm.mean())
            + 0.35 * float(d_mb.mean())
            + 0.25 * d_c1
        )

    res = minimize(
        loss_9dof,
        np.zeros(9, dtype=np.float64),
        method="Powell",
        options={"maxiter": 600, "xtol": 0.15, "ftol": 0.02},
    )
    best_p = res.x

    # Transformación 9-DOF aplicada a los 14 huesos; RMS y puntos TPS solo con huesos sólidos
    affine_bones = {lbl: apply_9dof(pts, best_p) for lbl, pts in bp3d_bone_pts.items()}
    affine_cran = np.concatenate([affine_bones[k] for k in SOLID_REG_LABELS], axis=0)
    full_ct_tree = cKDTree(ct_cran_surf_mm)
    d_aff, _ = full_ct_tree.query(dedup_points_grid(affine_cran, 2.0))
    aff_rms = float(np.sqrt(np.mean(d_aff ** 2)))
    print(f"[{case_id}:skull] Registro 9-DOF (sólidos) Chamfer RMS={aff_rms:.2f} mm (params={np.round(best_p, 2).tolist()})")

    # Stage 3: Warping TPS suavizado sobre puntos de control estratificados (~280 pts)
    ctrl_src = dedup_points_grid(affine_cran, 9.5)
    if len(ctrl_src) > 320:
        ctrl_src = ctrl_src[np.linspace(0, len(ctrl_src) - 1, 320, dtype=int)]
    elif len(ctrl_src) < 120:
        ctrl_src = dedup_points_grid(affine_cran, 6.0)
        if len(ctrl_src) > 320:
            ctrl_src = ctrl_src[np.linspace(0, len(ctrl_src) - 1, 320, dtype=int)]

    dists_ctrl, nn_idx = full_ct_tree.query(ctrl_src)
    valid_ctrl = dists_ctrl <= 12.0
    if int(valid_ctrl.sum()) < 40:
        raise RuntimeError(
            f"[{case_id}:skull] Muy pocos puntos de control TPS válidos ({int(valid_ctrl.sum())}); "
            f"aff_rms={aff_rms:.2f} mm"
        )
    P = ctrl_src[valid_ctrl]
    Q = ct_cran_surf_mm[nn_idx[valid_ctrl]]

    rbf = RBFInterpolator(P, Q - P, kernel="thin_plate_spline", smoothing=50.0)
    warped_bones: dict[int, np.ndarray] = {}
    for lbl, pts in affine_bones.items():
        disp = rbf(pts)
        warped_bones[lbl] = pts + disp

    warped_cran = np.concatenate([warped_bones[k] for k in SOLID_REG_LABELS], axis=0)
    d_tps, _ = full_ct_tree.query(dedup_points_grid(warped_cran, 2.0))
    tps_rms = float(np.sqrt(np.mean(d_tps ** 2)))
    print(f"[{case_id}:skull] Post-TPS (sólidos) RMS={tps_rms:.2f} mm (ctrl={len(P)})")
    if tps_rms > 3.0:
        raise RuntimeError(f"[{case_id}:skull] Error de registro TPS demasiado alto: {tps_rms:.2f} mm > 3.0 mm")

    return warped_bones, aff_rms, tps_rms


def write_skull_attribution(
    dest: Path,
    subject_id: str,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    ct_bytes: int,
    lbl_bytes: int,
) -> None:
    content = f"""# Atribución de Datos Anatómicos y TAC Craneocervical

## Fuente de Imagen CT y Segmentaciones Base
- **Dataset CT:** [BoneHub/visible-human-3d-models](https://huggingface.co/datasets/BoneHub/visible-human-3d-models) (sujeto `{subject_id}` -> caso `{case_id}`, derivado del **Visible Human Project** / University of Denver).
- **Licencia CT / Mandíbula / C1–C7:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
- **Atlas osteológico de suturas craneales (parcelación 1..14):** [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html) (DBCLS, **CC BY-SA 2.1 Japan**), registrado de forma no rígida y enmascarado estrictamente dentro del hueso craneofacial real del TAC.

## Activos Generados para AbdoTAC 3D · Cráneo
- `ct_volume.i16.gz`: Volumen TAC real de cabeza y cuello en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, espaciado `{meta['spacingMm']}` mm, {ct_bytes / (1024 * 1024):.2f} MB).
- `label_volume.u8.gz`: Máscara osteológica craneocervical (`uint8`, etiquetas `0..22`: 14 huesos del cráneo + mandíbula + C1–C7, {lbl_bytes / 1024:.1f} KB).
- `organs_skull.glb`: Mallas 3D suavizadas de los 22 huesos de cráneo y columna cervical + contorno óseo de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_skull_case(subject_id: str, case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"vh_skull_{subject_id}"
    bp3d_dir = Path(tempfile.gettempdir()) / "bp3d_skull"

    ct_path = cache_dir / f"{subject_id}.nii.gz"
    skull_nrrd_path = cache_dir / "SKULL.seg.nrrd"
    spine_nrrd_path = cache_dir / "SPINAL_COLUMN.seg.nrrd"

    print(f"[{case_id}:skull] Verificando/descargando {subject_id} SKULL & SPINAL_COLUMN NRRD...")
    download_if_needed(f"{VH_BASE_URL}/Segmentation/{subject_id}/SKULL.seg.nrrd", skull_nrrd_path)
    download_if_needed(f"{VH_BASE_URL}/Segmentation/{subject_id}/SPINAL_COLUMN.seg.nrrd", spine_nrrd_path)
    print(f"[{case_id}:skull] Verificando/descargando {subject_id} CT NIfTI (~420-500 MB)...")
    download_if_needed(f"{VH_BASE_URL}/Image/{subject_id}.nii.gz", ct_path)

    # Descargar todos los STLs BodyParts3D necesarios
    bp3d_bone_pts: dict[int, np.ndarray] = {}
    for spec in SKULL_ORGAN_SPECS:
        if "fmas" not in spec:
            continue
        pts_list = []
        for fma in spec["fmas"]:
            stl_p = download_if_needed(f"{BP3D_STL_BASE_URL}/{fma}.stl", bp3d_dir / f"{fma}.stl")
            pts_list.append(load_stl_surface_points(stl_p, voxel_grid_mm=1.2))
        bp3d_bone_pts[spec["label"]] = dedup_points_grid(np.concatenate(pts_list, axis=0), 1.2)

    mand_stl = download_if_needed(f"{BP3D_STL_BASE_URL}/{ANCHOR_FMAS['mandible'][0]}.stl", bp3d_dir / "FMA52748.stl")
    atlas_stl = download_if_needed(f"{BP3D_STL_BASE_URL}/{ANCHOR_FMAS['atlas'][0]}.stl", bp3d_dir / "FMA12519.stl")
    bp3d_mand_pts = load_stl_surface_points(mand_stl, voxel_grid_mm=1.2)
    bp3d_c1_pts = load_stl_surface_points(atlas_stl, voxel_grid_mm=1.2)

    # 1. Leer SKULL.seg.nrrd en streaming para ubicar rango Z exacto del cráneo + mandíbula
    skull_nz_slab, skull_hdr, skull_segs, nrrd_spacing, skull_z_range = stream_nrrd_slab(
        skull_nrrd_path, find_nonzero_z=True
    )
    assert skull_z_range is not None
    skull_z0, skull_z1 = skull_z_range
    nx_full, ny_full, nz_full = [int(x) for x in skull_hdr["sizes"].split()[-3:]]

    # Resolver valores de SKULL_CRANIAL_MAXILLA y SKULL_MANDIBLE desde cabecera NRRD
    skull_name_to_val = {info["Name"]: int(info["LabelValue"]) for info in skull_segs.values() if "Name" in info}
    cran_val = skull_name_to_val.get("SKULL_CRANIAL_MAXILLA", 1)
    mand_val = skull_name_to_val.get("SKULL_MANDIBLE", 2)

    # 2. Escanear SPINAL_COLUMN.seg.nrrd desde slab cervical para ubicar C1–C7 exactas
    z_scan_lo = max(0, skull_z0 - 340)
    z_scan_hi = min(nz_full, skull_z1 + 4)
    spine_scan_slab, _, spine_segs, _, _ = stream_nrrd_slab(
        spine_nrrd_path, z_start=z_scan_lo, z_end=z_scan_hi, find_nonzero_z=False
    )

    cerv_masks_scan: dict[str, np.ndarray] = {}
    c7_z_min = skull_z0
    for info in spine_segs.values():
        nm = info.get("Name", "")
        if nm in {f"VERTEBRA_C{i}" for i in range(1, 8)}:
            ly = int(info.get("Layer", "0"))
            lv = int(info["LabelValue"])
            m = (spine_scan_slab[..., ly] == lv) if spine_scan_slab.ndim == 4 else (spine_scan_slab == lv)
            if not np.any(m):
                raise RuntimeError(f"[{case_id}:skull] Vértebra faltante en NRRD: {nm}")
            zs_v = np.where(m.any(axis=(1, 2)))[0] + z_scan_lo
            c7_z_min = min(c7_z_min, int(zs_v.min()))
            cerv_masks_scan[nm] = m

    if len(cerv_masks_scan) != 7:
        raise RuntimeError(f"[{case_id}:skull] Faltan vértebras cervicales: {sorted(cerv_masks_scan.keys())}")

    z_lo = max(z_scan_lo, min(skull_z0, c7_z_min) - 8)
    z_hi = z_scan_hi

    # Recortar SKULL y VERTEBRA_C1..C7 exactamente al rango [z_lo : z_hi]
    slab_len = z_hi - z_lo
    cran_full = np.zeros((slab_len, ny_full, nx_full), dtype=bool)
    mand_full = np.zeros((slab_len, ny_full, nx_full), dtype=bool)
    ov_z0 = max(z_lo, skull_z0)
    ov_z1 = min(z_hi, skull_z1)
    if ov_z1 > ov_z0:
        sk_sub = skull_nz_slab[ov_z0 - skull_z0 : ov_z1 - skull_z0]
        cran_full[ov_z0 - z_lo : ov_z1 - z_lo] = sk_sub == cran_val
        mand_full[ov_z0 - z_lo : ov_z1 - z_lo] = sk_sub == mand_val

    cerv_full: dict[str, np.ndarray] = {}
    for nm, m_scan in cerv_masks_scan.items():
        cerv_full[nm] = m_scan[z_lo - z_scan_lo : z_hi - z_scan_lo].copy()

    del skull_nz_slab, spine_scan_slab, cerv_masks_scan

    # 3. Leer NIfTI CT en streaming SOLO en [z_lo : z_hi]
    ct_crop, raw_spacing = stream_nifti_ct_slab(ct_path, z_lo, z_hi)
    if ct_crop.shape != cran_full.shape:
        raise RuntimeError(f"[{case_id}:skull] Shape mismatch CT {ct_crop.shape} vs NRRD {cran_full.shape}")

    # Calibración HU + alineación NIfTI/NRRD
    med_hu = float(np.median(ct_crop[cran_full]))
    p5_hu = float(np.percentile(ct_crop, 5))
    print(f"[{case_id}:skull] Calibración HU: mediana hueso craneal={med_hu:.1f} HU, p5={p5_hu:.1f} HU")
    if med_hu <= 300.0 or p5_hu >= -900.0:
        raise RuntimeError(
            f"[{case_id}:skull] Falló verificación HU/alineación (med_hu={med_hu:.1f}, p5={p5_hu:.1f})"
        )

    # Verificar orientación LPS (Y anterior < posterior, Z inferior < superior)
    def mean_axis(mask: np.ndarray, axis: int) -> float:
        return float(np.where(mask)[axis].mean())

    assert mean_axis(mand_full, 1) < mean_axis(cerv_full["VERTEBRA_C2"], 1), (
        f"[{case_id}:skull] Orientación Y inválida: mandíbula >= C2"
    )
    z_chain = [mean_axis(cran_full, 0)] + [mean_axis(cerv_full[f"VERTEBRA_C{i}"], 0) for i in range(1, 8)]
    for idx in range(len(z_chain) - 1):
        assert z_chain[idx] > z_chain[idx + 1], f"[{case_id}:skull] Cadena Z inválida en índice {idx}: {z_chain}"

    # Recorte XY compacto alrededor de huesos craneocervicales + margen blando de 30 mm (evita mesa TAC y hombros)
    sx_raw, sy_raw, sz_raw = raw_spacing
    fg_xy = cran_full | mand_full
    for m_v in cerv_full.values():
        fg_xy |= m_v
    ys_fg, xs_fg = np.where(fg_xy.any(axis=0))
    pad_x = int(round(30.0 / sx_raw))
    pad_y = int(round(30.0 / sy_raw))
    y_lo = max(0, int(ys_fg.min()) - pad_y)
    y_hi = min(ny_full, int(ys_fg.max()) + pad_y + 1)
    x_lo = max(0, int(xs_fg.min()) - pad_x)
    x_hi = min(nx_full, int(xs_fg.max()) + pad_x + 1)

    ct_crop = ct_crop[:, y_lo:y_hi, x_lo:x_hi]
    cran_crop = cran_full[:, y_lo:y_hi, x_lo:x_hi]
    mand_crop = mand_full[:, y_lo:y_hi, x_lo:x_hi]
    cerv_crop = {k: v[:, y_lo:y_hi, x_lo:x_hi] for k, v in cerv_full.items()}
    del cran_full, mand_full, cerv_full

    # Downsampling de alta nitidez axial: XY nativo (ds=1), Z cada 2 mm (ds_z=2)
    ds_x, ds_y, ds_z = 1, 1, 2

    ct_xy = ct_crop[:, ::ds_y, ::ds_x]
    slabs = [
        ct_xy[z0 : min(z0 + ds_z, ct_xy.shape[0])].mean(axis=0)
        for z0 in range(0, ct_xy.shape[0], ds_z)
    ]
    ct_ds = np.clip(np.rint(np.stack(slabs, axis=0)), -1024, 3071).astype("<i2")
    ct_ds = (np.rint(ct_ds / 2.0) * 2).astype("<i2")
    ct_ds[ct_ds <= -960] = -1000

    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sx_raw * ds_x, 3),
        round(sy_raw * ds_y, 3),
        round(sz_raw * ds_z, 3),
    ]
    print(
        f"[{case_id}:skull] Crop Z=[{z_lo}:{z_hi}] Y=[{y_lo}:{y_hi}] X=[{x_lo}:{x_hi}] "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm}"
    )

    # Registro BodyParts3D -> cráneo CT del sujeto y parcelación dentro de SKULL_CRANIAL_MAXILLA
    ct_cran_surf_mm = extract_surface_mm(cran_crop, raw_spacing)
    ct_mand_surf_mm = extract_surface_mm(mand_crop, raw_spacing)
    c1_zs, c1_ys, c1_xs = np.where(cerv_crop["VERTEBRA_C1"])
    ct_c1_center_mm = np.array(
        [c1_xs.mean() * sx_raw, c1_ys.mean() * sy_raw, c1_zs.mean() * sz_raw],
        dtype=np.float64,
    )

    warped_bones, _, _ = register_bp3d_to_ct(
        bp3d_bone_pts,
        bp3d_mand_pts,
        bp3d_c1_pts,
        ct_cran_surf_mm,
        ct_mand_surf_mm,
        ct_c1_center_mm,
        case_id,
    )

    # Construir un único cKDTree sobre todas las nubes de superficie deformadas (1..14)
    all_pts_list = []
    all_lbls_list = []
    for lbl, pts in warped_bones.items():
        all_pts_list.append(pts)
        all_lbls_list.append(np.full(len(pts), lbl, dtype=np.uint8))
    atlas_pts = np.concatenate(all_pts_list, axis=0)
    atlas_lbls = np.concatenate(all_lbls_list, axis=0)
    atlas_tree = cKDTree(atlas_pts)

    cran_ds = cran_crop[::ds_z, ::ds_y, ::ds_x]
    mand_ds = mand_crop[::ds_z, ::ds_y, ::ds_x]
    cerv_ds = {k: v[::ds_z, ::ds_y, ::ds_x] for k, v in cerv_crop.items()}

    # Etiquetado de cada vóxel del cráneo real (1..14)
    cz, cy, cx = np.where(cran_ds)
    sx_mm, sy_mm, sz_mm = spacing_mm
    vox_mm = np.stack([cx * sx_mm, cy * sy_mm, cz * sz_mm], axis=1).astype(np.float64)
    _, nn_atlas = atlas_tree.query(vox_mm, workers=-1)
    assigned = atlas_lbls[nn_atlas].copy()

    # Coherencia bilateral derecha/izquierda usando línea media X real del cráneo CT
    x_mid = 0.5 * (float(cx.min()) + float(cx.max()))
    for r_lbl, l_lbl in PAIRED_SWAP_LR.items():
        r_on_left = (assigned == r_lbl) & (cx > x_mid)
        l_on_right = (assigned == l_lbl) & (cx < x_mid)
        assigned[r_on_left] = l_lbl
        assigned[l_on_right] = r_lbl

    label_cran = np.zeros((nz, ny, nx), dtype=np.uint8)
    label_cran[cz, cy, cx] = assigned

    # Recuperar láminas óseas finas reales del TAC (>=150 HU) en etmoides (8), nasales (13) y palatinos/vómer (14)
    cerv_union = np.zeros((nz, ny, nx), dtype=bool)
    for m_c in cerv_ds.values():
        cerv_union |= m_c
    extra_bone_mask = (ct_ds >= 150) & (~cran_ds) & (~mand_ds) & (~cerv_union)
    recovered_thin_mask = np.zeros((nz, ny, nx), dtype=bool)
    if np.any(extra_bone_mask):
        bz, by, bx = np.where(extra_bone_mask)
        b_mm = np.stack([bx * sx_mm, by * sy_mm, bz * sz_mm], axis=1).astype(np.float64)
        d_extra, nn_extra = atlas_tree.query(b_mm, workers=-1)
        lbl_extra = atlas_lbls[nn_extra]
        rec_sel = (
            ((lbl_extra == 8) & (d_extra <= 2.8))
            | (((lbl_extra == 13) | (lbl_extra == 14)) & (d_extra <= 2.5))
        )
        if np.any(rec_sel):
            rz, ry, rx = bz[rec_sel], by[rec_sel], bx[rec_sel]
            label_cran[rz, ry, rx] = lbl_extra[rec_sel]
            recovered_thin_mask[rz, ry, rx] = True

    cran_effective = cran_ds | recovered_thin_mask

    # Limpieza de islas mínimas por componente conexo (26-conectividad) dentro de cran_effective
    struct26 = np.ones((3, 3, 3), dtype=np.int32)
    kept_mask = np.zeros((nz, ny, nx), dtype=bool)
    stray_mask = np.zeros((nz, ny, nx), dtype=bool)
    for lbl in range(1, 15):
        bm = cran_effective & (label_cran == lbl)
        tot = int(bm.sum())
        if tot == 0:
            raise RuntimeError(f"[{case_id}:skull] Etiqueta {lbl} vacía tras registro")
        comp, ncomp = cc_label(bm, structure=struct26)
        counts = np.bincount(comp.ravel())[1:]
        max_sz = int(counts.max())
        thresh = max(1, int(0.04 * tot))
        keep_ids = [ci + 1 for ci, cnt in enumerate(counts) if cnt == max_sz or cnt >= thresh]
        is_kept = np.isin(comp, keep_ids)
        kept_mask |= is_kept
        stray_mask |= bm & (~is_kept)

    if np.any(stray_mask):
        kz, ky, kx = np.where(kept_mask)
        sz_s, sy_s, sx_s = np.where(stray_mask)
        k_pts = np.stack([kx * sx_mm, ky * sy_mm, kz * sz_mm], axis=1)
        s_pts = np.stack([sx_s * sx_mm, sy_s * sy_mm, sz_s * sz_mm], axis=1)
        _, nn_k = cKDTree(k_pts).query(s_pts)
        label_cran[sz_s, sy_s, sx_s] = label_cran[kz[nn_k], ky[nn_k], kx[nn_k]]

    # Volcar cráneo parcelado (1..14) + mandíbula y C1..C7 Ground Truth (15..22) con prioridad
    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    label_ds[cran_effective] = label_cran[cran_effective]
    label_ds[mand_ds] = 15
    for idx_c in range(1, 8):
        label_ds[cerv_ds[f"VERTEBRA_C{idx_c}"]] = 15 + idx_c

    # Estadísticas por estructura y validaciones anatómicas estrictas
    organ_slices = {}
    label_to_id = {}
    for spec in SKULL_ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        min_req = 150 if oid in ("etmoides", "huesos_nasales") else 400
        print(f"  [{lbl_idx:2d}] {oid:22s}: {voxels:7d} voxels")
        if voxels < min_req:
            raise RuntimeError(f"[{case_id}:skull] Etiqueta {lbl_idx} ({oid}) insuficiente: {voxels} < {min_req}")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Comprobaciones de orientación X, Y, Z
    assert organ_slices["parietal_derecho"]["sagittal"] < organ_slices["parietal_izquierdo"]["sagittal"]
    assert organ_slices["temporal_derecho"]["sagittal"] < organ_slices["temporal_izquierdo"]["sagittal"]
    assert organ_slices["maxilar_derecho"]["sagittal"] < organ_slices["maxilar_izquierdo"]["sagittal"]
    assert organ_slices["cigomatico_derecho"]["sagittal"] < organ_slices["cigomatico_izquierdo"]["sagittal"]

    assert (
        organ_slices["huesos_nasales"]["coronal"]
        < organ_slices["frontal"]["coronal"]
        < organ_slices["esfenoides"]["coronal"]
        < organ_slices["occipital"]["coronal"]
    ), f"[{case_id}:skull] Orientación Y cráneo inválida"
    assert (
        organ_slices["maxilar_derecho"]["coronal"]
        < organ_slices["temporal_derecho"]["coronal"]
        < organ_slices["occipital"]["coronal"]
    ), f"[{case_id}:skull] Orientación Y facial-temporal-occipital inválida"
    assert organ_slices["mandibula"]["coronal"] < organ_slices["vertebra_c2"]["coronal"]

    assert (
        organ_slices["parietal_derecho"]["axial"]
        > organ_slices["frontal"]["axial"]
        > organ_slices["esfenoides"]["axial"]
        > organ_slices["maxilar_derecho"]["axial"]
        > organ_slices["mandibula"]["axial"]
        > organ_slices["vertebra_c5"]["axial"]
        > organ_slices["vertebra_c7"]["axial"]
    ), f"[{case_id}:skull] Orientación Z craneofacial inválida"
    assert (
        organ_slices["occipital"]["axial"]
        > organ_slices["vertebra_c1"]["axial"]
        > organ_slices["vertebra_c2"]["axial"]
        > organ_slices["vertebra_c3"]["axial"]
        > organ_slices["vertebra_c4"]["axial"]
        > organ_slices["vertebra_c5"]["axial"]
        > organ_slices["vertebra_c6"]["axial"]
        > organ_slices["vertebra_c7"]["axial"]
    ), f"[{case_id}:skull] Orientación Z cervical C1-C7 inválida"

    # Encuadre hero en 3D
    target_height = 0.96
    y_base = 0.14
    phys_height_mm = max((nz - 1) * sz_mm, 1e-6)
    scale_m_per_mm = target_height / phys_height_mm
    half_wx = ((nx - 1) * 0.5) * sx_mm * scale_m_per_mm
    half_wz = ((ny - 1) * 0.5) * sy_mm * scale_m_per_mm
    world_bounds = {
        "min": [round(-half_wx, 5), round(y_base, 5), round(-half_wz, 5)],
        "max": [round(half_wx, 5), round(y_base + target_height, 5), round(half_wz, 5)],
    }

    thin_bones = {
        "huesos_nasales",
        "palatinos_vomer",
        "etmoides",
        "cigomatico_derecho",
        "cigomatico_izquierdo",
    }
    glb_path = assets_dir / "organs_skull.glb"
    glb_bytes = 0

    for boost in (0, 1, 2, 3, 4):
        nodes_data = []
        for spec in SKULL_ORGAN_SPECS:
            eff_step = spec["step"] + (boost if spec["step"] >= 2 else (boost // 2))
            # label_ds está en grilla [ds_z, ds_y, ds_x]
            m_strides_ds = (eff_step, eff_step, eff_step)
            m = label_ds[:: m_strides_ds[0], :: m_strides_ds[1], :: m_strides_ds[2]] == spec["label"]
            if spec["id"] in thin_bones:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:skull] Malla 3D vacía para {spec['id']} (boost={boost})")
            verts_zyx = taubin_smooth(verts_zyx, faces, iters=6)
            verts_world = grid_zyx_to_world(
                verts_zyx,
                (nx, ny, nz),
                (sx_mm, sy_mm, sz_mm),
                scale_m_per_mm,
                y_base,
                m_strides_ds,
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

        ref_step = 2 + boost
        ref_strides = (ref_step, ref_step, ref_step)
        ct_ref_sub = ct_ds[::ref_step, ::ref_step, ::ref_step]
        lbl_ref_sub = label_ds[::ref_step, ::ref_step, ::ref_step]
        extra_ref = (ct_ref_sub > 300) & (lbl_ref_sub == 0)
        if int(extra_ref.sum()) < 200:
            extra_ref = lbl_ref_sub > 0
        ref_mask = binary_fill_holes(binary_closing(extra_ref, iterations=1))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.80, iso=0.40)
        if len(verts_zyx) == 0 or len(faces) == 0:
            ref_mask = binary_closing(lbl_ref_sub > 0, iterations=1)
            verts_zyx, faces = surface_nets(ref_mask, sigma=0.80, iso=0.40)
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
        print(f"[{case_id}:skull] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:skull] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    ct_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:skull] Volumen TAC: {ct_gz_path} ({ct_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:skull] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "subjectId": subject_id,
        "region": "skull",
        "source": "Visible Human Project / BoneHub (CC-BY-4.0) + BodyParts3D (CC-BY-SA-2.1)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_skull_attribution(
        assets_dir / "ATTRIBUTION.md", subject_id, case_id, meta, glb_bytes, ct_bytes, lbl_bytes
    )
    print(f"[{case_id}:skull] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Construir activos TAC craneocervicales (cráneo + C1-C7) desde Visible Human + BodyParts3D"
    )
    parser.add_argument("--subject", default="01_Male", help="Sujeto BoneHub (01_Male o 02_Female)")
    parser.add_argument("--case-id", default="", help="ID de caso (vh_male o vh_female)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida")
    args = parser.parse_args()

    case_id = args.case_id or ("vh_male" if "Male" in args.subject else "vh_female")
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "skull" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_skull_case(args.subject, case_id, out_dir)


if __name__ == "__main__":
    main()
