#!/usr/bin/env python3
"""
Construye los activos reales de RM abdominal T1 multi-órgano y mallas 3D para
AbdoTAC 3D (región `abdomen_mri` / pestaña `RM Abdomen`) a partir del dataset abierto
AMOS22 MRI (`MedOtter/amos22-mri-dataset`, CC-BY-4.0).

Uso:
  /usr/bin/python3 scripts/build_mri_abdomen_assets.py --case amos_0554 --out-dir assets/abdomen_mri/amos_0554
  /usr/bin/python3 scripts/build_mri_abdomen_assets.py --case amos_0590 --out-dir assets/abdomen_mri/amos_0590

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from build_ct_abdomen_assets import (  # noqa: E402
    best_slice_index,
    download_if_needed,
    ensure_outward_winding_and_normals,
    grid_zyx_to_world,
    load_nifti,
    pack_glb,
    surface_nets,
    taubin_smooth,
)

AMOS22_BASE_URL = "https://huggingface.co/datasets/MedOtter/amos22-mri-dataset/resolve/main"

# 13 estructuras abdominales en AMOS22 MRI (orden de labelIndex 1..13)
ABDOMEN_MRI_SPECS = [
    {"label": 1, "id": "higado", "raw": 6, "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 2, "id": "vesicula", "raw": 4, "step": 2, "iso": 0.36, "sigma": 0.82},
    {"label": 3, "id": "bazo", "raw": 1, "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 4, "id": "estomago", "raw": 7, "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 5, "id": "esofago", "raw": 5, "step": 1, "iso": 0.32, "sigma": 0.78},
    {"label": 6, "id": "pancreas", "raw": 10, "step": 2, "iso": 0.38, "sigma": 0.85},
    {"label": 7, "id": "duodeno", "raw": 13, "step": 2, "iso": 0.36, "sigma": 0.82},
    {"label": 8, "id": "rinon_derecho", "raw": 2, "step": 2, "iso": 0.42, "sigma": 0.80},
    {"label": 9, "id": "rinon_izquierdo", "raw": 3, "step": 2, "iso": 0.42, "sigma": 0.80},
    {"label": 10, "id": "suprarrenal_derecha", "raw": 11, "step": 1, "iso": 0.28, "sigma": 0.72},
    {"label": 11, "id": "suprarrenal_izquierda", "raw": 12, "step": 1, "iso": 0.28, "sigma": 0.72},
    {"label": 12, "id": "aorta", "raw": 8, "step": 2, "iso": 0.36, "sigma": 0.82},
    {"label": 13, "id": "vena_cava", "raw": 9, "step": 2, "iso": 0.36, "sigma": 0.82},
]

# Escribir vísceras grandes primero y vasos/estructuras pequeñas al final para no perder detalles
WRITE_ORDER_IDS = (
    "higado",
    "estomago",
    "bazo",
    "rinon_derecho",
    "rinon_izquierdo",
    "pancreas",
    "duodeno",
    "aorta",
    "vena_cava",
    "esofago",
    "vesicula",
    "suprarrenal_derecha",
    "suprarrenal_izquierda",
)


def write_abdomen_mri_attribution(
    dest: Path,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    vol_bytes: int,
    lbl_bytes: int,
) -> None:
    content = f"""# Atribución de Datos de RM Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/amos22-mri-dataset](https://huggingface.co/datasets/MedOtter/amos22-mri-dataset) (caso `{case_id}`, derivado de **AMOS22**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Abdomen
- `ct_volume.i16.gz`: Volumen RM abdominal T1 normalizado (`int16` little-endian `0..1200`, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {vol_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..13`, {lbl_bytes / 1024:.1f} KB).
- `organs_abdomen_mri.glb`: Mallas 3D suavizadas de 13 órganos y grandes vasos abdominales + silueta corporal de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_abdomen_mri_case(case_id: str, split: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"amos22_{case_id}"

    img_sub = "imagesTr" if split == "train" else "imagesVa"
    lbl_sub = "labelsTr" if split == "train" else "labelsVa"
    img_path = download_if_needed(
        f"{AMOS22_BASE_URL}/{split}/{img_sub}/{case_id}.nii.gz",
        cache_dir / f"{case_id}_img.nii.gz",
    )
    lbl_path = download_if_needed(
        f"{AMOS22_BASE_URL}/{split}/{lbl_sub}/{case_id}.nii.gz",
        cache_dir / f"{case_id}_lbl.nii.gz",
    )

    img_raw, raw_sp = load_nifti(img_path, np.float32, apply_scaling=True)
    lbl_raw, _ = load_nifti(lbl_path, np.int16, apply_scaling=False)
    if img_raw.shape != lbl_raw.shape:
        raise RuntimeError(f"[{case_id}:abdomen_mri] Formas distintas: img={img_raw.shape} vs lbl={lbl_raw.shape}")

    # load_nifti devuelve [X, Y, Z] en orden Fortran -> transponer a [Z, Y, X]
    img_zyx = np.transpose(img_raw, (2, 1, 0)).copy()
    lbl_zyx = np.transpose(lbl_raw, (2, 1, 0)).copy()
    sp_xyz = (float(raw_sp[0] or 1.0), float(raw_sp[1] or 1.0), float(raw_sp[2] or 1.0))

    for spec in ABDOMEN_MRI_SPECS:
        if not np.any(lbl_zyx == spec["raw"]):
            raise RuntimeError(f"[{case_id}:abdomen_mri] Falta etiqueta bruta {spec['raw']} ({spec['id']})")

    def centroid_axis(raw_val: int, axis: int) -> float:
        return float(np.where(lbl_zyx == raw_val)[axis].mean())

    # X: Derecho ('D', izquierda del visor) < Izquierdo ('I', derecha) -> hígado(6) < bazo(1)
    if centroid_axis(6, 2) > centroid_axis(1, 2):
        img_zyx = img_zyx[:, :, ::-1]
        lbl_zyx = lbl_zyx[:, :, ::-1]

    # Y: Anterior ('A', arriba) < Posterior ('P', abajo) -> estómago(7) < riñón izq(3)
    if centroid_axis(7, 1) > centroid_axis(3, 1):
        img_zyx = img_zyx[:, ::-1, :]
        lbl_zyx = lbl_zyx[:, ::-1, :]

    # Z: Inferior ('Inf', 0) -> Superior ('S', nz-1) -> esófago(5) > duodeno(13)
    if centroid_axis(5, 0) < centroid_axis(13, 0):
        img_zyx = img_zyx[::-1, :, :]
        lbl_zyx = lbl_zyx[::-1, :, :]

    # Recorte alrededor del abdomen superior etiquetado y contorno corporal en X/Y
    pos_all = img_zyx[img_zyx > 0]
    p995_all = float(np.percentile(pos_all, 99.5)) if pos_all.size > 0 else 1.0
    fg_thresh = max(40.0, 0.04 * p995_all)
    fg_xy = (img_zyx > fg_thresh) | (lbl_zyx > 0)
    _, ys, xs = np.where(fg_xy)
    zs_lbl = np.where(lbl_zyx > 0)[0]

    z_lo = max(0, int(zs_lbl.min()) - 14)
    z_hi = min(img_zyx.shape[0], int(zs_lbl.max()) + 15)
    y_lo = max(0, int(ys.min()) - 4)
    y_hi = min(img_zyx.shape[1], int(ys.max()) + 5)
    x_lo = max(0, int(xs.min()) - 6)
    x_hi = min(img_zyx.shape[2], int(xs.max()) + 7)

    img_crop = img_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi].astype(np.float32)
    lbl_crop = lbl_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]

    # Normalización robusta de señal RM a [0..1200] en int16 + compresión limpia
    pos_vals = img_crop[img_crop > 0]
    p995 = float(np.percentile(pos_vals, 99.5)) if pos_vals.size > 0 else 1.0
    scale_mri = 1000.0 / max(p995, 1e-4)
    vol_i16 = np.clip(np.rint(img_crop * scale_mri), 0, 1200).astype(np.int32)
    vol_i16[vol_i16 <= 20] = 0
    vol_i16 = np.clip(((vol_i16 + 4) // 8) * 8, 0, 1200).astype("<i2")

    # Downsampling [1.64, 1.10, 1.64] mm
    ds_z, ds_y, ds_x = 2, 1, 2
    ct_ds = vol_i16[::ds_z, ::ds_y, ::ds_x]
    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sp_xyz[0] * ds_x, 3),
        round(sp_xyz[1] * ds_y, 3),
        round(sp_xyz[2] * ds_z, 3),
    ]
    print(
        f"[{case_id}:abdomen_mri] Crop=({x_hi-x_lo},{y_hi-y_lo},{z_hi-z_lo}) "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm} p99.5={p995:.1f}"
    )

    spec_by_id = {s["id"]: s for s in ABDOMEN_MRI_SPECS}

    def build_mask(spec: dict, strides_zyx: tuple[int, int, int]) -> np.ndarray:
        sz_s, sy_s, sx_s = strides_zyx
        sub = lbl_crop[::sz_s, ::sy_s, ::sx_s]
        return sub == spec["raw"]

    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    for oid in WRITE_ORDER_IDS:
        spec = spec_by_id[oid]
        label_ds[build_mask(spec, (ds_z, ds_y, ds_x))] = spec["label"]

    organ_slices = {}
    label_to_id = {}
    for spec in ABDOMEN_MRI_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:abdomen_mri] Etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    assert organ_slices["higado"]["sagittal"] < organ_slices["bazo"]["sagittal"], (
        f"[{case_id}:abdomen_mri] Orientación X inválida: hígado vs bazo"
    )
    assert organ_slices["rinon_derecho"]["sagittal"] < organ_slices["rinon_izquierdo"]["sagittal"], (
        f"[{case_id}:abdomen_mri] Orientación X inválida: riñón derecho vs izquierdo"
    )
    assert organ_slices["estomago"]["coronal"] < organ_slices["rinon_izquierdo"]["coronal"], (
        f"[{case_id}:abdomen_mri] Orientación Y inválida: estómago vs riñón izquierdo"
    )
    assert organ_slices["esofago"]["axial"] > organ_slices["duodeno"]["axial"], (
        f"[{case_id}:abdomen_mri] Orientación Z inválida: esófago vs duodeno"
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

    thin_ids = {"suprarrenal_derecha", "suprarrenal_izquierda", "esofago", "vesicula"}
    glb_path = assets_dir / "organs_abdomen_mri.glb"
    glb_bytes = 0
    for boost in (0, 1, 2):
        nodes_data = []
        for spec in ABDOMEN_MRI_SPECS:
            base_s = spec["step"]
            eff_xz = base_s * 2 + (boost * 2 if base_s >= 2 else boost)
            eff_y = max(1, (base_s + boost) // 2 + 1)
            if spec["id"] in thin_ids:
                eff_xz = max(2, 2 + boost)
                eff_y = max(1, 1 + boost // 2)
            m_strides = (eff_xz, eff_y, eff_xz)
            m = build_mask(spec, m_strides)
            if spec["id"] in thin_ids:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:abdomen_mri] Malla vacía para {spec['id']}")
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

        # Silueta corporal abdominal de referencia
        ref_xz = 8 + boost * 2
        ref_y = 3 + boost
        ref_strides = (ref_xz, ref_y, ref_xz)
        ref_thresh = max(20.0, 0.08 * p995)
        ref_sub = (img_crop[::ref_xz, ::ref_y, ::ref_xz] > ref_thresh) | (
            lbl_crop[::ref_xz, ::ref_y, ::ref_xz] > 0
        )
        ref_mask = binary_fill_holes(binary_closing(ref_sub, iterations=2))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.85, iso=0.40)
        if len(verts_zyx) > 0 and len(faces) > 0:
            verts_zyx = taubin_smooth(verts_zyx, faces, iters=4)
            verts_world = grid_zyx_to_world(
                verts_zyx,
                (nx, ny, nz),
                (sx_mm, sy_mm, sz_mm),
                scale_m_per_mm,
                y_base,
                ref_strides,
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
        print(f"[{case_id}:abdomen_mri] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:abdomen_mri] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    vol_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:abdomen_mri] Volumen RM:  {ct_gz_path} ({vol_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:abdomen_mri] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "region": "abdomen_mri",
        "modality": "MRI-T1",
        "source": "AMOS22 Dataset (CC-BY-4.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_abdomen_mri_attribution(assets_dir / "ATTRIBUTION.md", case_id, meta, glb_bytes, vol_bytes, lbl_bytes)
    print(f"[{case_id}:abdomen_mri] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Construir activos RM abdominal desde MedOtter/amos22-mri-dataset")
    parser.add_argument("--case", default="amos_0554", help="ID de caso AMOS22 (amos_0554, amos_0590, ...)")
    parser.add_argument("--split", default="train", help="Split del dataset (train o valid)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/abdomen_mri/<case>)")
    args = parser.parse_args()

    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "abdomen_mri" / args.case)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_abdomen_mri_case(args.case, args.split, out_dir)


if __name__ == "__main__":
    main()
