#!/usr/bin/env python3
"""
Construye los activos reales de TAC abdominal y mallas 3D para AbdoTAC 3D
a partir del caso s0004 de MedOtter/totalsegmentator-organs (CC-BY-4.0).

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import gzip
import json
import os
import struct
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes, gaussian_filter

BASE_URL = "https://huggingface.co/datasets/MedOtter/totalsegmentator-organs/resolve/main/s0004"
FILES = ("ct.nii.gz", "organs_label.nii.gz", "cardiac_label.nii.gz")

GLB_MAGIC = 0x46546C67  # 'glTF'
CHUNK_JSON = 0x4E4F534A  # 'JSON'
CHUNK_BIN = 0x004E4942   # 'BIN\0'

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


def load_nifti(path: Path, dtype: np.dtype) -> tuple[np.ndarray, tuple[float, float, float]]:
    with gzip.open(path, "rb") as f:
        raw = f.read()
    dim = struct.unpack_from("<8h", raw, 40)
    pixdim = struct.unpack_from("<8f", raw, 76)
    vox_offset = int(struct.unpack_from("<f", raw, 108)[0])
    ndim = dim[0]
    shape_f = dim[1 : 1 + ndim]
    arr = np.frombuffer(raw, dtype=dtype, offset=vox_offset).reshape(shape_f, order="F")
    spacing = (float(pixdim[1]), float(pixdim[2]), float(pixdim[3]))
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


def grid_zyx_to_world(verts_zyx: np.ndarray, dims_xyz: tuple[int, int, int], scale_m: float, y_base: float, step: int) -> np.ndarray:
    nx, ny, nz = dims_xyz
    ratio = step / 2.0
    z_g = verts_zyx[:, 0] * ratio
    y_g = verts_zyx[:, 1] * ratio
    x_g = verts_zyx[:, 2] * ratio

    wx = (x_g - (nx - 1) * 0.5) * scale_m
    wy = y_base + z_g * scale_m
    wz = ((ny - 1) * 0.5 - y_g) * scale_m
    return np.stack([wx, wy, wz], axis=1).astype(np.float32)


def pack_glb(nodes_data: list[dict], output_path: Path) -> int:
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

    for idx, item in enumerate(nodes_data):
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
            "generator": "AbdoTAC 3D build_ct_abdomen_assets.py (TotalSegmentator s0004 CC-BY-4.0)",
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


def write_attribution(dest: Path, meta: dict, glb_bytes: int, ct_bytes: int, lbl_bytes: int) -> None:
    content = f"""# Atribución de Datos Anatómicos y TAC Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `s0004`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D
- `ct_volume.i16.gz`: Volumen TAC real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {ct_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..18`, {lbl_bytes / 1024:.1f} KB).
- `organs_abdomen.glb`: Mallas 3D suavizadas de los 18 órganos abdominales/pélvicos + esqueleto óseo de referencia (`{glb_bytes / (1024 * 1024):.2f} MB`).
"""
    dest.write_text(content, encoding="utf-8")


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    assets_dir = root / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)

    cache_dir = Path(tempfile.gettempdir()) / "totalseg_s0004"
    for fname in FILES:
        print(f"Verificando/descargando {fname}...")
        download_if_needed(f"{BASE_URL}/{fname}", cache_dir / fname)

    ct_raw, raw_spacing = load_nifti(cache_dir / "ct.nii.gz", np.int32)
    org_raw, _ = load_nifti(cache_dir / "organs_label.nii.gz", np.uint8)
    card_raw, _ = load_nifti(cache_dir / "cardiac_label.nii.gz", np.uint8)

    # Recortar z in [24, 332] -> (255, 177, 308) y reorientar:
    # X: Right(0) -> Left(nx-1)  [invertir X original]
    # Y: Anterior(0) -> Posterior(ny-1) [invertir Y original]
    # Z: Inferior(0) -> Superior(nz-1)
    ct_crop = np.transpose(ct_raw[::-1, ::-1, 24:332], (2, 1, 0))
    org_crop = np.transpose(org_raw[:, ::-1, ::-1, 24:332], (0, 3, 2, 1))
    card_crop = np.transpose(card_raw[:, ::-1, ::-1, 24:332], (0, 3, 2, 1))

    # Downsample 2x -> [Z, Y, X] = (154, 89, 128)
    ct_ds = np.clip(ct_crop[::2, ::2, ::2], -2048, 4096).astype("<i2")
    nz, ny, nx = ct_ds.shape
    spacing_mm = [round(raw_spacing[0] * 2.0, 3), round(raw_spacing[1] * 2.0, 3), round(raw_spacing[2] * 2.0, 3)]

    # Construir label_volume con orden de prioridad estricto
    org_ds = org_crop[:, ::2, ::2, ::2]
    card_ds = card_crop[:, ::2, ::2, ::2]
    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)

    def build_mask(spec: dict, step: int) -> np.ndarray:
        src_arr = org_crop if spec["src"][0] == "org" else card_crop
        if step > 1:
            src_arr = src_arr[:, ::step, ::step, ::step]
        m = np.zeros(src_arr.shape[1:], dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        return m

    for spec in reversed(ORGAN_SPECS):
        label_ds[build_mask(spec, 2)] = spec["label"]

    # Verificar que las 18 etiquetas tengan > 0 vóxeles
    organ_slices = {}
    label_to_id = {}
    for spec in ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        assert voxels > 0, f"La etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles."
        zs = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs.min()), int(zs.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Escala mundial: altura ~1.10 m, inferior en y >= 0.08
    target_height = 1.10
    y_base = 0.08
    scale_m = target_height / float(nz - 1)
    world_bounds = {
        "min": [round(-((nx - 1) * 0.5) * scale_m, 5), round(y_base, 5), round(-((ny - 1) * 0.5) * scale_m, 5)],
        "max": [round(((nx - 1) * 0.5) * scale_m, 5), round(y_base + target_height, 5), round(((ny - 1) * 0.5) * scale_m, 5)],
    }

    # Generar mallas 3D suaves para los 18 órganos + esqueleto_ref
    nodes_data = []
    for spec in ORGAN_SPECS:
        step = spec["step"]
        m = build_mask(spec, step)
        if spec["id"] in ("suprarrenal_izquierda", "suprarrenal_derecha", "vena_porta", "arterias_iliacas", "venas_iliacas"):
            m = binary_closing(m, iterations=1)
        verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
        assert len(verts_zyx) > 0 and len(faces) > 0, f"Malla vacía para {spec['id']}"
        verts_zyx = taubin_smooth(verts_zyx, faces, iters=6)
        verts_world = grid_zyx_to_world(verts_zyx, (nx, ny, nz), scale_m, y_base, step)
        faces, norms = ensure_outward_winding_and_normals(verts_world, faces)
        nodes_data.append({
            "name": spec["id"],
            "label": spec["label"],
            "verts": verts_world,
            "norms": norms,
            "faces": faces,
        })
        print(f"  Malla {spec['id']:22s}: {len(verts_world):5d} verts, {len(faces):5d} tris")

    # Esqueleto óseo de referencia (CT > 250 HU suavizado y rellenado)
    bone_mask = binary_fill_holes(binary_closing(ct_crop[::3, ::3, ::3] > 250, iterations=1))
    verts_zyx, faces = surface_nets(bone_mask, sigma=0.80, iso=0.40)
    verts_zyx = taubin_smooth(verts_zyx, faces, iters=4)
    verts_world = grid_zyx_to_world(verts_zyx, (nx, ny, nz), scale_m, y_base, 3)
    faces, norms = ensure_outward_winding_and_normals(verts_world, faces)
    nodes_data.append({
        "name": "esqueleto_ref",
        "label": 0,
        "verts": verts_world,
        "norms": norms,
        "faces": faces,
    })
    print(f"  Malla {'esqueleto_ref':22s}: {len(verts_world):5d} verts, {len(faces):5d} tris")

    glb_path = assets_dir / "organs_abdomen.glb"
    glb_bytes = pack_glb(nodes_data, glb_path)
    print(f"GLB generado: {glb_path} ({glb_bytes / (1024 * 1024):.3f} MB)")
    assert glb_bytes < 3 * 1024 * 1024, f"GLB supera 3 MB: {glb_bytes}"

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    ct_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"Volumen TAC: {ct_gz_path} ({ct_bytes / (1024 * 1024):.3f} MB)")
    print(f"Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": "s0004",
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
    print(f"Metadatos:   {meta_path}")

    write_attribution(assets_dir / "ATTRIBUTION.md", meta, glb_bytes, ct_bytes, lbl_bytes)


if __name__ == "__main__":
    main()
