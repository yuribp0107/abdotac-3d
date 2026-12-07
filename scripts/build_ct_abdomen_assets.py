#!/usr/bin/env python3
"""
Construye los activos reales de TAC abdominal y mallas 3D para AbdoTAC 3D
a partir de un caso de MedOtter/totalsegmentator-organs (CC-BY-4.0).

Uso:
  python3 scripts/build_ct_abdomen_assets.py --case s0010 --out-dir assets/cases/s0010

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import argparse
import gzip
import json
import struct
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes, gaussian_filter

DATASET_BASE_URL = "https://huggingface.co/datasets/MedOtter/totalsegmentator-organs/resolve/main"
FILES = ("ct.nii.gz", "organs_label.nii.gz", "cardiac_label.nii.gz")

GLB_MAGIC = 0x46546C67  # 'glTF'
CHUNK_JSON = 0x4E4F534A  # 'JSON'
CHUNK_BIN = 0x004E4942   # 'BIN\0'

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

# Prioridad de solapamiento: adrenals > gallbladder > vessels > pancreas > duodenum >
# kidneys > bladder > spleen > stomach > liver > small bowel > colon
ORGAN_SPECS = [
    {"label": 9, "id": "suprarrenal_derecha", "src": ("org", (1,)), "step": 1, "iso": 0.30, "sigma": 0.8},
    {"label": 10, "id": "suprarrenal_izquierda", "src": ("org", (0,)), "step": 1, "iso": 0.28, "sigma": 0.8},
    {"label": 2, "id": "vesicula", "src": ("org", (5,)), "step": 2, "iso": 0.36, "sigma": 0.85},
    {"label": 14, "id": "aorta", "src": ("card", (0,)), "step": 2, "iso": 0.36, "sigma": 0.85},
    {"label": 15, "id": "vena_cava", "src": ("card", (10,)), "step": 2, "iso": 0.36, "sigma": 0.85},
    {"label": 16, "id": "vena_porta", "src": ("card", (11,)), "step": 2, "iso": 0.34, "sigma": 0.85},
    {"label": 17, "id": "arterias_iliacas", "src": ("card", (6, 7)), "step": 2, "iso": 0.36, "sigma": 0.85},
    {"label": 18, "id": "venas_iliacas", "src": ("card", (8, 9)), "step": 2, "iso": 0.36, "sigma": 0.85},
    {"label": 4, "id": "pancreas", "src": ("org", (14,)), "step": 2, "iso": 0.38, "sigma": 0.9},
    {"label": 6, "id": "duodeno", "src": ("org", (3,)), "step": 2, "iso": 0.38, "sigma": 0.9},
    {"label": 7, "id": "rinon_derecho", "src": ("org", (7,)), "step": 2, "iso": 0.42, "sigma": 0.8},
    {"label": 8, "id": "rinon_izquierdo", "src": ("org", (6,)), "step": 2, "iso": 0.42, "sigma": 0.8},
    {"label": 13, "id": "vejiga", "src": ("org", (19,)), "step": 3, "iso": 0.42, "sigma": 0.8},
    {"label": 3, "id": "bazo", "src": ("org", (16,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 5, "id": "estomago", "src": ("org", (17,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 1, "id": "higado", "src": ("org", (8,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 11, "id": "intestino_delgado", "src": ("org", (15,)), "step": 3, "iso": 0.38, "sigma": 0.75},
    {"label": 12, "id": "colon", "src": ("org", (2,)), "step": 3, "iso": 0.38, "sigma": 0.75},
]


def download_if_needed(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "AbdoTAC3D-Builder/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        dest.write_bytes(resp.read())
    return dest


def load_nifti(path: Path, dtype: np.dtype | None = None, apply_scaling: bool = False) -> tuple[np.ndarray, tuple[float, float, float]]:
    with gzip.open(path, "rb") as f:
        raw = f.read()
    dim = struct.unpack_from("<8h", raw, 40)
    datatype_code = struct.unpack_from("<h", raw, 70)[0]
    pixdim = struct.unpack_from("<8f", raw, 76)
    vox_offset = int(struct.unpack_from("<f", raw, 108)[0])
    scl_slope = float(struct.unpack_from("<f", raw, 112)[0])
    scl_inter = float(struct.unpack_from("<f", raw, 116)[0])

    ndim = dim[0]
    shape_f = dim[1 : 1 + ndim]
    file_dtype = NIFTI_DTYPES.get(datatype_code, np.dtype(dtype) if dtype is not None else np.dtype("<f4"))
    arr = np.frombuffer(raw, dtype=file_dtype, offset=vox_offset).reshape(shape_f, order="F")

    if apply_scaling and np.isfinite(scl_slope) and scl_slope != 0.0:
        inter = scl_inter if np.isfinite(scl_inter) else 0.0
        if scl_slope != 1.0 or inter != 0.0:
            arr = arr.astype(np.float32) * scl_slope + inter

    if dtype is not None and arr.dtype != np.dtype(dtype):
        arr = arr.astype(dtype)

    spacing = (abs(float(pixdim[1])), abs(float(pixdim[2])), abs(float(pixdim[3])))
    return arr, spacing


def surface_nets(mask: np.ndarray, sigma: float = 0.85, iso: float = 0.42) -> tuple[np.ndarray, np.ndarray]:
    """
    Surface Nets vectorizado en NumPy sobre una máscara binaria 3D [Z, Y, X].
    Devuelve vértices en coordenadas de grilla [z, y, x] y triángulos [N, 3].
    """
    padded = np.pad(mask.astype(np.float32), 1, mode="constant", constant_values=0.0)
    vol = gaussian_filter(padded, sigma=sigma)

    nz, ny, nx = vol.shape
    inside = vol >= iso

    # Evaluar las 8 esquinas de cada cubo (nz-1, ny-1, nx-1)
    c000 = inside[:-1, :-1, :-1]
    c100 = inside[1:, :-1, :-1]
    c010 = inside[:-1, 1:, :-1]
    c110 = inside[1:, 1:, :-1]
    c001 = inside[:-1, :-1, 1:]
    c101 = inside[1:, :-1, 1:]
    c011 = inside[:-1, 1:, 1:]
    c111 = inside[1:, 1:, 1:]

    corner_sum = (
        c000.astype(np.uint8)
        + c100.astype(np.uint8)
        + c010.astype(np.uint8)
        + c110.astype(np.uint8)
        + c001.astype(np.uint8)
        + c101.astype(np.uint8)
        + c011.astype(np.uint8)
        + c111.astype(np.uint8)
    )
    active = (corner_sum > 0) & (corner_sum < 8)
    az, ay, ax = np.where(active)
    if len(az) == 0:
        return np.zeros((0, 3), dtype=np.float32), np.zeros((0, 3), dtype=np.uint32)

    cell_to_vid = np.full((nz - 1, ny - 1, nx - 1), -1, dtype=np.int32)
    cell_to_vid[az, ay, ax] = np.arange(len(az), dtype=np.int32)

    # Posición de vértice: promedio de cruces de iso-superficie en las 12 aristas del cubo
    pos_sum = np.zeros((len(az), 3), dtype=np.float32)
    cross_count = np.zeros(len(az), dtype=np.float32)

    cube_edges = [
        # (dz0, dy0, dx0, dz1, dy1, dx1)
        (0, 0, 0, 0, 0, 1), (0, 1, 0, 0, 1, 1), (1, 0, 0, 1, 0, 1), (1, 1, 0, 1, 1, 1),
        (0, 0, 0, 0, 1, 0), (0, 0, 1, 0, 1, 1), (1, 0, 0, 1, 1, 0), (1, 0, 1, 1, 1, 1),
        (0, 0, 0, 1, 0, 0), (0, 0, 1, 1, 0, 1), (0, 1, 0, 1, 1, 0), (0, 1, 1, 1, 1, 1),
    ]
    for dz0, dy0, dx0, dz1, dy1, dx1 in cube_edges:
        v0 = vol[az + dz0, ay + dy0, ax + dx0]
        v1 = vol[az + dz1, ay + dy1, ax + dx1]
        cross = (v0 >= iso) != (v1 >= iso)
        if not np.any(cross):
            continue
        denom = v1[cross] - v0[cross]
        denom = np.where(np.abs(denom) < 1e-6, 1e-6, denom)
        t = np.clip((iso - v0[cross]) / denom, 0.0, 1.0)
        pz = az[cross] + dz0 + t * (dz1 - dz0)
        py = ay[cross] + dy0 + t * (dy1 - dy0)
        px = ax[cross] + dx0 + t * (dx1 - dx0)
        pos_sum[cross, 0] += pz
        pos_sum[cross, 1] += py
        pos_sum[cross, 2] += px
        cross_count[cross] += 1.0

    cross_count = np.maximum(cross_count, 1.0)
    verts_zyx = pos_sum / cross_count[:, None] - 1.0  # deshacer el padding=1

    tris = []

    # Aristas interiores en X: (iz, iy, ix) -> (iz, iy, ix+1)
    ex_z, ex_y, ex_x = np.where(inside[1:-1, 1:-1, :-1] != inside[1:-1, 1:-1, 1:])
    if len(ex_z) > 0:
        iz, iy, ix = ex_z + 1, ex_y + 1, ex_x
        v00 = cell_to_vid[iz - 1, iy - 1, ix]
        v10 = cell_to_vid[iz, iy - 1, ix]
        v11 = cell_to_vid[iz, iy, ix]
        v01 = cell_to_vid[iz - 1, iy, ix]
        flip = inside[iz, iy, ix]
        q1 = np.where(flip[:, None], np.stack([v00, v01, v11], 1), np.stack([v00, v11, v01], 1))
        q2 = np.where(flip[:, None], np.stack([v00, v11, v10], 1), np.stack([v00, v10, v11], 1))
        tris.append(q1)
        tris.append(q2)

    # Aristas interiores en Y: (iz, iy, ix) -> (iz, iy+1, ix)
    ey_z, ey_y, ey_x = np.where(inside[1:-1, :-1, 1:-1] != inside[1:-1, 1:, 1:-1])
    if len(ey_z) > 0:
        iz, iy, ix = ey_z + 1, ey_y, ey_x + 1
        v00 = cell_to_vid[iz - 1, iy, ix - 1]
        v10 = cell_to_vid[iz, iy, ix - 1]
        v11 = cell_to_vid[iz, iy, ix]
        v01 = cell_to_vid[iz - 1, iy, ix]
        flip = inside[iz, iy, ix]
        q1 = np.where(flip[:, None], np.stack([v00, v10, v11], 1), np.stack([v00, v11, v10], 1))
        q2 = np.where(flip[:, None], np.stack([v00, v11, v01], 1), np.stack([v00, v01, v11], 1))
        tris.append(q1)
        tris.append(q2)

    # Aristas interiores en Z: (iz, iy, ix) -> (iz+1, iy, ix)
    ez_z, ez_y, ez_x = np.where(inside[:-1, 1:-1, 1:-1] != inside[1:, 1:-1, 1:-1])
    if len(ez_z) > 0:
        iz, iy, ix = ez_z, ez_y + 1, ez_x + 1
        v00 = cell_to_vid[iz, iy - 1, ix - 1]
        v10 = cell_to_vid[iz, iy, ix - 1]
        v11 = cell_to_vid[iz, iy, ix]
        v01 = cell_to_vid[iz, iy - 1, ix]
        flip = inside[iz, iy, ix]
        q1 = np.where(flip[:, None], np.stack([v00, v01, v11], 1), np.stack([v00, v11, v01], 1))
        q2 = np.where(flip[:, None], np.stack([v00, v11, v10], 1), np.stack([v00, v10, v11], 1))
        tris.append(q1)
        tris.append(q2)

    if not tris:
        return np.zeros((0, 3), dtype=np.float32), np.zeros((0, 3), dtype=np.uint32)

    faces = np.concatenate(tris, axis=0).astype(np.uint32)
    return verts_zyx, faces


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iters: int = 6, lam: float = 0.5, mu: float = -0.53) -> np.ndarray:
    if len(verts) == 0 or len(faces) == 0:
        return verts
    n = len(verts)
    i0, i1, i2 = faces[:, 0], faces[:, 1], faces[:, 2]
    src = np.concatenate([i0, i1, i1, i2, i2, i0])
    dst = np.concatenate([i1, i0, i2, i1, i0, i2])

    deg = np.zeros(n, dtype=np.float32)
    np.add.at(deg, src, 1.0)
    deg = np.maximum(deg, 1.0)

    v = verts.astype(np.float32).copy()
    for _ in range(iters):
        for factor in (lam, mu):
            acc = np.zeros_like(v)
            np.add.at(acc, src, v[dst])
            avg = acc / deg[:, None]
            v = v + factor * (avg - v)
    return v


def ensure_outward_winding_and_normals(verts: np.ndarray, faces: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    v0 = verts[faces[:, 0]]
    v1 = verts[faces[:, 1]]
    v2 = verts[faces[:, 2]]
    signed_vol = float(np.sum(np.einsum("ij,ij->i", v0, np.cross(v1, v2))) / 6.0)
    if signed_vol < 0.0:
        faces = faces[:, [0, 2, 1]].copy()
        v1, v2 = v2, v1

    fn = np.cross(v1 - v0, v2 - v0)
    vn = np.zeros_like(verts, dtype=np.float32)
    np.add.at(vn, faces[:, 0], fn)
    np.add.at(vn, faces[:, 1], fn)
    np.add.at(vn, faces[:, 2], fn)
    norms = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = vn / np.maximum(norms, 1e-8)
    return faces, vn


def grid_zyx_to_world(
    verts_zyx: np.ndarray,
    dims_xyz: tuple[int, int, int],
    spacing_mm: tuple[float, float, float],
    scale_m_per_mm: float,
    y_base: float,
    mesh_strides_zyx: tuple[int, int, int],
    ds_strides_zyx: tuple[int, int, int],
) -> np.ndarray:
    nx, ny, nz = dims_xyz
    sx, sy, sz = spacing_mm
    sz_step, sy_step, sx_step = mesh_strides_zyx
    ds_z, ds_y, ds_x = ds_strides_zyx

    z_g = verts_zyx[:, 0] * (sz_step / float(ds_z))
    y_g = verts_zyx[:, 1] * (sy_step / float(ds_y))
    x_g = verts_zyx[:, 2] * (sx_step / float(ds_x))

    wx = (x_g - (nx - 1) * 0.5) * (sx * scale_m_per_mm)
    wy = y_base + z_g * (sz * scale_m_per_mm)
    wz = ((ny - 1) * 0.5 - y_g) * (sy * scale_m_per_mm)
    return np.stack([wx, wy, wz], axis=1).astype(np.float32)


def pack_glb(nodes_data: list[dict], output_path: Path, case_id: str) -> int:
    bin_buf = bytearray()
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []

    def append_chunk(arr: np.ndarray, target: int) -> int:
        raw = np.ascontiguousarray(arr).tobytes()
        pad = (-len(bin_buf)) % 4
        if pad:
            bin_buf.extend(b"\x00" * pad)
        offset = len(bin_buf)
        bin_buf.extend(raw)
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(raw),
            "target": target,
        })
        return bv_idx

    for item in nodes_data:
        verts = item["verts"].astype(np.float32)
        norms = item["norms"].astype(np.float32)
        faces = item["faces"].astype(np.uint32)
        flat_idx = faces.reshape(-1)

        pos_bv = append_chunk(verts, 34962)  # ARRAY_BUFFER
        norm_bv = append_chunk(norms, 34962)
        if len(verts) <= 65535:
            idx_arr = flat_idx.astype(np.uint16)
            idx_ctype = 5123  # UNSIGNED_SHORT
        else:
            idx_arr = flat_idx.astype(np.uint32)
            idx_ctype = 5125  # UNSIGNED_INT
        idx_bv = append_chunk(idx_arr, 34963)  # ELEMENT_ARRAY_BUFFER

        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv,
            "componentType": 5126,
            "count": int(len(verts)),
            "type": "VEC3",
            "min": [float(x) for x in verts.min(axis=0)],
            "max": [float(x) for x in verts.max(axis=0)],
        })

        norm_acc = len(accessors)
        accessors.append({
            "bufferView": norm_bv,
            "componentType": 5126,
            "count": int(len(norms)),
            "type": "VEC3",
        })

        idx_acc = len(accessors)
        accessors.append({
            "bufferView": idx_bv,
            "componentType": idx_ctype,
            "count": int(len(idx_arr)),
            "type": "SCALAR",
        })

        mesh_idx = len(meshes)
        meshes.append({
            "name": item["name"],
            "primitives": [{
                "attributes": {
                    "POSITION": pos_acc,
                    "NORMAL": norm_acc,
                },
                "indices": idx_acc,
                "material": 0,
                "mode": 4,
            }],
        })

        nodes.append({
            "name": item["name"],
            "mesh": mesh_idx,
            "extras": {
                "organId": item["name"],
                "labelIndex": item["label"],
            },
        })

    bin_pad = (-len(bin_buf)) % 4
    if bin_pad:
        bin_buf.extend(b"\x00" * bin_pad)

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": f"AbdoTAC 3D build_ct_abdomen_assets.py (TotalSegmentator {case_id} CC-BY-4.0)",
        },
        "scene": 0,
        "scenes": [{"name": "AbdomenScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "materials": [{
            "name": "OrganBaseMaterial",
            "pbrMetallicRoughness": {
                "baseColorFactor": [0.85, 0.45, 0.42, 1.0],
                "metallicFactor": 0.05,
                "roughnessFactor": 0.45,
            },
        }],
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_buf)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_pad = (-len(json_bytes)) % 4
    if json_pad:
        json_bytes += b" " * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    out = bytearray()
    out.extend(struct.pack("<III", GLB_MAGIC, 2, total_len))
    out.extend(struct.pack("<II", len(json_bytes), CHUNK_JSON))
    out.extend(json_bytes)
    out.extend(struct.pack("<II", len(bin_buf), CHUNK_BIN))
    out.extend(bin_buf)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(bytes(out))
    return len(out)


def best_slice_index(mask: np.ndarray, axis: int) -> int:
    axes_other = tuple(i for i in range(3) if i != axis)
    areas = mask.sum(axis=axes_other)
    if areas.max() == 0:
        return mask.shape[axis] // 2
    return int(np.argmax(areas))


def choose_stride(dim_len: int, spacing_mm: float, max_dim: int, target_mm: float = 3.0) -> int:
    s = max(1, int(round(target_mm / max(spacing_mm, 0.2))))
    while (dim_len + s - 1) // s > max_dim:
        s += 1
    return s


def write_attribution(dest: Path, case_id: str, meta: dict, glb_bytes: int, ct_bytes: int, lbl_bytes: int) -> None:
    content = f"""# Atribución de Datos Anatómicos y TAC Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `{case_id}`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D
- `ct_volume.i16.gz`: Volumen TAC real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {ct_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..18`, {lbl_bytes / 1024:.1f} KB).
- `organs_abdomen.glb`: Mallas 3D suavizadas de los 18 órganos abdominales/pélvicos + esqueleto óseo de referencia (`{glb_bytes / (1024 * 1024):.2f} MB`).
"""
    dest.write_text(content, encoding="utf-8")


def build_case(case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    base_url = f"{DATASET_BASE_URL}/{case_id}"
    cache_dir = Path(tempfile.gettempdir()) / f"totalseg_{case_id}"

    for fname in FILES:
        print(f"[{case_id}] Verificando/descargando {fname}...")
        download_if_needed(f"{base_url}/{fname}", cache_dir / fname)

    ct_raw, raw_spacing = load_nifti(cache_dir / "ct.nii.gz", np.int32, apply_scaling=True)
    org_raw, _ = load_nifti(cache_dir / "organs_label.nii.gz", np.uint8)
    card_raw, _ = load_nifti(cache_dir / "cardiac_label.nii.gz", np.uint8)

    # Verificar los 18 órganos en bruto y calcular bounding box Z
    union_z = np.zeros(ct_raw.shape[2], dtype=bool)
    for spec in ORGAN_SPECS:
        src_arr = org_raw if spec["src"][0] == "org" else card_raw
        m = np.zeros(ct_raw.shape, dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        if not np.any(m):
            raise RuntimeError(f"[{case_id}] Órgano faltante en segmentación bruta: {spec['id']}")
        union_z |= m.any(axis=(0, 1))

    z_idx = np.where(union_z)[0]
    z_lo = max(0, int(z_idx.min()) - 6)
    z_hi = min(ct_raw.shape[2], int(z_idx.max()) + 7)
    if case_id == "s0004" and ct_raw.shape[2] >= 332:
        z_lo, z_hi = 24, 332

    # Transponer a [Z, Y, X]
    ct_crop = np.transpose(ct_raw[:, :, z_lo:z_hi], (2, 1, 0))
    org_crop = np.transpose(org_raw[:, :, :, z_lo:z_hi], (0, 3, 2, 1))
    card_crop = np.transpose(card_raw[:, :, :, z_lo:z_hi], (0, 3, 2, 1))

    # Alinear orientación radiológica usando centroides de órganos clave
    def raw_mask(oid: str) -> np.ndarray:
        spec = next(s for s in ORGAN_SPECS if s["id"] == oid)
        src_arr = org_crop if spec["src"][0] == "org" else card_crop
        m = np.zeros(ct_crop.shape, dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        return m

    def centroid_axis(mask: np.ndarray, axis: int) -> float:
        coords = np.where(mask)[axis]
        return float(coords.mean())

    # X: Derecho ('D', lado izquierdo visor) < Izquierdo ('I') => higado < bazo
    if centroid_axis(raw_mask("higado"), 2) > centroid_axis(raw_mask("bazo"), 2):
        ct_crop = ct_crop[:, :, ::-1]
        org_crop = org_crop[:, :, :, ::-1]
        card_crop = card_crop[:, :, :, ::-1]

    # Y: Anterior ('A', arriba) < Posterior ('P', abajo) => estomago < aorta
    if centroid_axis(raw_mask("estomago"), 1) > centroid_axis(raw_mask("aorta"), 1):
        ct_crop = ct_crop[:, ::-1, :]
        org_crop = org_crop[:, :, ::-1, :]
        card_crop = card_crop[:, :, ::-1, :]

    # Z: Inferior ('Inf', 0) -> Superior ('S', nz-1) => higado > vejiga
    if centroid_axis(raw_mask("higado"), 0) < centroid_axis(raw_mask("vejiga"), 0):
        ct_crop = ct_crop[::-1, :, :]
        org_crop = org_crop[:, ::-1, :, :]
        card_crop = card_crop[:, ::-1, :, :]

    # Recorte XY ajustado al contorno corporal + órganos para eliminar aire periférico del gantry
    fg_body = ct_crop > -450
    for spec in ORGAN_SPECS:
        fg_body |= raw_mask(spec["id"])
    fg_xy = fg_body.any(axis=0)
    ys_fg, xs_fg = np.where(fg_xy)
    if ys_fg.size > 0 and xs_fg.size > 0:
        y_lo = max(0, int(ys_fg.min()) - 12)
        y_hi = min(ct_crop.shape[1], int(ys_fg.max()) + 13)
        x_lo = max(0, int(xs_fg.min()) - 12)
        x_hi = min(ct_crop.shape[2], int(xs_fg.max()) + 13)
        ct_crop = ct_crop[:, y_lo:y_hi, x_lo:x_hi]
        org_crop = org_crop[:, :, y_lo:y_hi, x_lo:x_hi]
        card_crop = card_crop[:, :, y_lo:y_hi, x_lo:x_hi]

    sx_raw, sy_raw, sz_raw = raw_spacing
    nz_c, ny_c, nx_c = ct_crop.shape
    ds_x = choose_stride(nx_c, sx_raw, max_dim=320, target_mm=1.5)
    ds_y = choose_stride(ny_c, sy_raw, max_dim=280, target_mm=1.5)
    ds_z = choose_stride(nz_c, sz_raw, max_dim=176, target_mm=3.0)

    mesh_base_x = choose_stride(nx_c, sx_raw, max_dim=168, target_mm=3.0)
    mesh_base_y = choose_stride(ny_c, sy_raw, max_dim=140, target_mm=3.0)
    mesh_base_z = choose_stride(nz_c, sz_raw, max_dim=176, target_mm=3.0)

    ct_xy = ct_crop[:, ::ds_y, ::ds_x]
    if ds_z > 1:
        slabs = [
            ct_xy[z0 : min(z0 + ds_z, ct_xy.shape[0])].mean(axis=0)
            for z0 in range(0, ct_xy.shape[0], ds_z)
        ]
        ct_ds = np.clip(np.rint(np.stack(slabs, axis=0)), -2048, 4096).astype("<i2")
    else:
        ct_ds = np.clip(ct_xy, -2048, 4096).astype("<i2")

    ct_ds = (np.rint(ct_ds / 2.0) * 2).astype("<i2")
    ct_ds[ct_ds <= -960] = -1000

    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sx_raw * ds_x, 3),
        round(sy_raw * ds_y, 3),
        round(sz_raw * ds_z, 3),
    ]
    print(
        f"[{case_id}] Crop Z=[{z_lo}:{z_hi}] strides=(z={ds_z},y={ds_y},x={ds_x}) "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm}"
    )

    def build_mask(spec: dict, strides_zyx: tuple[int, int, int]) -> np.ndarray:
        sz_s, sy_s, sx_s = strides_zyx
        src_arr = org_crop if spec["src"][0] == "org" else card_crop
        if sz_s > 1 or sy_s > 1 or sx_s > 1:
            src_arr = src_arr[:, ::sz_s, ::sy_s, ::sx_s]
        m = np.zeros(src_arr.shape[1:], dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        return m

    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    for spec in reversed(ORGAN_SPECS):
        label_ds[build_mask(spec, (ds_z, ds_y, ds_x))] = spec["label"]

    organ_slices = {}
    label_to_id = {}
    for spec in ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}] La etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles tras downsampling.")
        zs = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs.min()), int(zs.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Verificar las 3 desigualdades de orientación radiológica en organ_slices
    assert organ_slices["higado"]["sagittal"] < organ_slices["bazo"]["sagittal"], (
        f"[{case_id}] Orientación X inválida: higado={organ_slices['higado']['sagittal']} vs bazo={organ_slices['bazo']['sagittal']}"
    )
    assert organ_slices["estomago"]["coronal"] < organ_slices["aorta"]["coronal"], (
        f"[{case_id}] Orientación Y inválida: estomago={organ_slices['estomago']['coronal']} vs aorta={organ_slices['aorta']['coronal']}"
    )
    assert organ_slices["higado"]["axial"] > organ_slices["vejiga"]["axial"], (
        f"[{case_id}] Orientación Z inválida: higado={organ_slices['higado']['axial']} vs vejiga={organ_slices['vejiga']['axial']}"
    )

    # Escala mundial: altura ~1.10 m, inferior en y >= 0.08
    target_height = 1.10
    y_base = 0.08
    sx_mm, sy_mm, sz_mm = spacing_mm
    phys_height_mm = max((nz - 1) * sz_mm, 1e-6)
    scale_m_per_mm = target_height / phys_height_mm
    half_wx = ((nx - 1) * 0.5) * sx_mm * scale_m_per_mm
    half_wz = ((ny - 1) * 0.5) * sy_mm * scale_m_per_mm
    world_bounds = {
        "min": [round(-half_wx, 5), round(y_base, 5), round(-half_wz, 5)],
        "max": [round(half_wx, 5), round(y_base + target_height, 5), round(half_wz, 5)],
    }

    def mesh_strides_for_step(step: int) -> tuple[int, int, int]:
        if mesh_base_x == 2 and mesh_base_y == 2 and mesh_base_z == 2:
            return (step, step, step)
        return (
            max(1, int(round(mesh_base_z * step / 2.0))),
            max(1, int(round(mesh_base_y * step / 2.0))),
            max(1, int(round(mesh_base_x * step / 2.0))),
        )

    glb_path = assets_dir / "organs_abdomen.glb"
    glb_bytes = 0
    for boost in (0, 1, 2):
        nodes_data = []
        for spec in ORGAN_SPECS:
            eff_step = spec["step"] + (boost if spec["step"] >= 2 else 0)
            m_strides = mesh_strides_for_step(eff_step)
            m = build_mask(spec, m_strides)
            if spec["id"] in ("suprarrenal_izquierda", "suprarrenal_derecha", "vena_porta", "arterias_iliacas", "venas_iliacas"):
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}] Malla vacía para {spec['id']}")
            verts_zyx = taubin_smooth(verts_zyx, faces, iters=6)
            verts_world = grid_zyx_to_world(
                verts_zyx,
                (nx, ny, nz),
                (sx_mm, sy_mm, sz_mm),
                scale_m_per_mm,
                y_base,
                m_strides,
                (ds_z, ds_y, ds_x),
            )
            faces, norms = ensure_outward_winding_and_normals(verts_world, faces)
            nodes_data.append({
                "name": spec["id"],
                "label": spec["label"],
                "verts": verts_world,
                "norms": norms,
                "faces": faces,
            })

        bone_strides = mesh_strides_for_step(3 + boost)
        bone_sub = ct_crop[:: bone_strides[0], :: bone_strides[1], :: bone_strides[2]] > 250
        bone_mask = binary_fill_holes(binary_closing(bone_sub, iterations=1))
        verts_zyx, faces = surface_nets(bone_mask, sigma=0.80, iso=0.40)
        verts_zyx = taubin_smooth(verts_zyx, faces, iters=4)
        verts_world = grid_zyx_to_world(
            verts_zyx,
            (nx, ny, nz),
            (sx_mm, sy_mm, sz_mm),
            scale_m_per_mm,
            y_base,
            bone_strides,
            (ds_z, ds_y, ds_x),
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
        print(f"[{case_id}] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    ct_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}] Volumen TAC: {ct_gz_path} ({ct_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "source": "TotalSegmentator (CC-BY-4.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_attribution(assets_dir / "ATTRIBUTION.md", case_id, meta, glb_bytes, ct_bytes, lbl_bytes)
    print(f"[{case_id}] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Construir activos TAC 2D y 3D desde TotalSegmentator")
    parser.add_argument("--case", default="s0004", help="ID del caso en MedOtter/totalsegmentator-organs")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/ o assets/cases/<case>)")
    args = parser.parse_args()

    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" if args.case == "s0004" else root / "assets" / "cases" / args.case)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_case(args.case, out_dir)


if __name__ == "__main__":
    main()
