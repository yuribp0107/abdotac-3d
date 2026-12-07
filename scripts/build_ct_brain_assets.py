#!/usr/bin/env python3
"""
Construye los activos reales de RM cerebral T1 y mallas 3D para AbdoTAC 3D (región Cerebro)
a partir de casos del IXI Dataset alojados en MedOtter/ixi-brain (CC-BY-SA-3.0).

Uso:
  /usr/bin/python3 scripts/build_ct_brain_assets.py --subject subject_0 --case-id ixi_0 --out-dir assets/brain/ixi_0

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

IXI_BASE_URL = "https://huggingface.co/datasets/MedOtter/ixi-brain/resolve/main"

# Prioridad de solapamiento: estructuras pequeñas internas primero -> hemisferios al final
BRAIN_ORGAN_SPECS = [
    {"label": 6, "id": "tercer_ventriculo", "fs": (14,), "step": 1, "iso": 0.30, "sigma": 0.75},
    {"label": 7, "id": "cuarto_ventriculo", "fs": (15,), "step": 1, "iso": 0.30, "sigma": 0.75},
    {"label": 13, "id": "amigdala", "fs": (18, 54), "step": 1, "iso": 0.32, "sigma": 0.80},
    {"label": 11, "id": "globo_palido", "fs": (13, 52), "step": 1, "iso": 0.34, "sigma": 0.80},
    {"label": 12, "id": "hipocampo", "fs": (17, 53), "step": 1, "iso": 0.34, "sigma": 0.80},
    {"label": 9, "id": "nucleo_caudado", "fs": (11, 50), "step": 1, "iso": 0.34, "sigma": 0.80},
    {"label": 10, "id": "putamen", "fs": (12, 51), "step": 2, "iso": 0.36, "sigma": 0.80},
    {"label": 8, "id": "talamo", "fs": (10, 49), "step": 2, "iso": 0.38, "sigma": 0.85},
    {"label": 3, "id": "cuerpo_calloso", "fs": (251, 252, 253, 254, 255), "step": 1, "iso": 0.32, "sigma": 0.80},
    {"label": 4, "id": "ventriculo_lat_derecho", "fs": (43, 44), "step": 2, "iso": 0.34, "sigma": 0.80},
    {"label": 5, "id": "ventriculo_lat_izquierdo", "fs": (4, 5), "step": 2, "iso": 0.34, "sigma": 0.80},
    {"label": 14, "id": "tronco_encefalico", "fs": (16,), "step": 2, "iso": 0.40, "sigma": 0.85},
    {"label": 15, "id": "cerebelo_derecho", "fs": (46, 47), "step": 2, "iso": 0.40, "sigma": 0.85},
    {"label": 16, "id": "cerebelo_izquierdo", "fs": (7, 8), "step": 2, "iso": 0.40, "sigma": 0.85},
    {"label": 1, "id": "hemisferio_derecho", "fs": (41, 42), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 2, "id": "hemisferio_izquierdo", "fs": (2, 3), "step": 3, "iso": 0.42, "sigma": 0.85},
]


def write_brain_attribution(
    dest: Path, subject_id: str, case_id: str, meta: dict, glb_bytes: int, vol_bytes: int, lbl_bytes: int
) -> None:
    content = f"""# Atribución de Datos Neuroanatómicos y RM Cerebral T1

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/ixi-brain](https://huggingface.co/datasets/MedOtter/ixi-brain) (sujeto `{subject_id}` -> caso `{case_id}`, derivado de **IXI Dataset**).
- **Licencia:** Creative Commons Attribution-ShareAlike 3.0 Unported (**CC BY-SA 3.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by-sa/3.0/deed.es

## Activos Generados para AbdoTAC 3D · Cerebro
- `ct_volume.i16.gz`: Volumen RM T1 cerebral reescalado (`int16` little-endian `0..1200`, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {vol_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara neuroanatómica multi-estructura (`uint8`, etiquetas `0..16`, {lbl_bytes / 1024:.1f} KB).
- `organs_brain.glb`: Mallas 3D suavizadas de 16 estructuras cerebrales, ventriculares y de fosa posterior + contorno encefálico de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_brain_case(subject_id: str, case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"ixi_{subject_id}"
    img_path = download_if_needed(f"{IXI_BASE_URL}/images/{subject_id}.nii.gz", cache_dir / f"{subject_id}.nii.gz")
    lbl_path = download_if_needed(f"{IXI_BASE_URL}/masks/{subject_id}_seg.nii.gz", cache_dir / f"{subject_id}_seg.nii.gz")

    img_raw, raw_sp = load_nifti(img_path, np.float32, apply_scaling=False)
    lbl_raw, _ = load_nifti(lbl_path, np.int16, apply_scaling=False)

    # MedOtter/ixi-brain viene como [X_RL, Z_SI, Y_PA] (160, 192, 224) con espaciado 1x1x1 mm
    img_zyx = np.transpose(img_raw, (1, 2, 0)).copy()
    lbl_zyx = np.transpose(lbl_raw, (1, 2, 0)).copy()
    # sp en ejes transpuestos (x=raw[0], y=raw[2], z=raw[1])
    sp_xyz = (float(raw_sp[0] or 1.0), float(raw_sp[2] or 1.0), float(raw_sp[1] or 1.0))

    # Verificar las 16 estructuras en bruto
    for spec in BRAIN_ORGAN_SPECS:
        m = np.isin(lbl_zyx, spec["fs"])
        if not np.any(m):
            raise RuntimeError(f"[{case_id}:brain] Estructura faltante en bruto: {spec['id']}")

    def centroid_axis(fs_vals: tuple[int, ...], axis: int) -> float:
        m = np.isin(lbl_zyx, fs_vals)
        return float(np.where(m)[axis].mean())

    # X: Derecho ('D', izquierda del visor) < Izquierdo ('I', derecha)
    if centroid_axis((41, 42), 2) > centroid_axis((2, 3), 2):
        img_zyx = img_zyx[:, :, ::-1]
        lbl_zyx = lbl_zyx[:, :, ::-1]

    # Y: Anterior ('A', arriba) < Posterior ('P', abajo) => caudado < cerebelo
    if centroid_axis((11, 50), 1) > centroid_axis((46, 47), 1):
        img_zyx = img_zyx[:, ::-1, :]
        lbl_zyx = lbl_zyx[:, ::-1, :]

    # Z: Inferior ('Inf', 0) -> Superior ('S', nz-1) => cuerpo calloso > tronco
    if centroid_axis((251, 252, 253, 254, 255), 0) < centroid_axis((16,), 0):
        img_zyx = img_zyx[::-1, :, :]
        lbl_zyx = lbl_zyx[::-1, :, :]

    # Recorte ajustado alrededor del encéfalo + margen 4 vóxeles
    fg = (img_zyx > 0.02) | (lbl_zyx > 0)
    zs, ys, xs = np.where(fg)
    pad = 4
    z_lo, z_hi = max(0, int(zs.min()) - pad), min(img_zyx.shape[0], int(zs.max()) + pad + 1)
    y_lo, y_hi = max(0, int(ys.min()) - pad), min(img_zyx.shape[1], int(ys.max()) + pad + 1)
    x_lo, x_hi = max(0, int(xs.min()) - pad), min(img_zyx.shape[2], int(xs.max()) + pad + 1)

    img_crop = img_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]
    lbl_crop = lbl_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]

    # Normalización robusta de intensidad RM T1 a rango [0..1200] en int16
    pos_vals = img_crop[img_crop > 0.01]
    p995 = float(np.percentile(pos_vals, 99.5)) if pos_vals.size > 0 else 1.0
    scale_t1 = 1000.0 / max(p995, 1e-4)
    vol_i16 = np.clip(np.rint(img_crop * scale_t1), 0, 1200).astype("<i2")

    ds_z, ds_y, ds_x = 2, 2, 2
    ct_ds = vol_i16[::ds_z, ::ds_y, ::ds_x]
    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sp_xyz[0] * ds_x, 3),
        round(sp_xyz[1] * ds_y, 3),
        round(sp_xyz[2] * ds_z, 3),
    ]
    print(
        f"[{case_id}:brain] Crop=({x_hi-x_lo},{y_hi-y_lo},{z_hi-z_lo}) "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm} p99.5={p995:.4f}"
    )

    def build_mask(spec: dict, strides_zyx: tuple[int, int, int]) -> np.ndarray:
        sz_s, sy_s, sx_s = strides_zyx
        sub = lbl_crop[::sz_s, ::sy_s, ::sx_s]
        return np.isin(sub, spec["fs"])

    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    for spec in reversed(BRAIN_ORGAN_SPECS):
        label_ds[build_mask(spec, (ds_z, ds_y, ds_x))] = spec["label"]

    organ_slices = {}
    label_to_id = {}
    for spec in BRAIN_ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:brain] Etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles tras downsampling.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    assert organ_slices["hemisferio_derecho"]["sagittal"] < organ_slices["hemisferio_izquierdo"]["sagittal"], (
        f"[{case_id}:brain] Orientación X inválida en hemisferios"
    )
    assert organ_slices["cerebelo_derecho"]["sagittal"] < organ_slices["cerebelo_izquierdo"]["sagittal"], (
        f"[{case_id}:brain] Orientación X inválida en cerebelo"
    )
    assert organ_slices["nucleo_caudado"]["coronal"] < organ_slices["cerebelo_derecho"]["coronal"], (
        f"[{case_id}:brain] Orientación Y inválida: caudado={organ_slices['nucleo_caudado']['coronal']} vs cerebelo={organ_slices['cerebelo_derecho']['coronal']}"
    )
    assert organ_slices["cuerpo_calloso"]["axial"] > organ_slices["tronco_encefalico"]["axial"], (
        f"[{case_id}:brain] Orientación Z inválida: calloso={organ_slices['cuerpo_calloso']['axial']} vs tronco={organ_slices['tronco_encefalico']['axial']}"
    )

    target_height = 0.88
    y_base = 0.16
    sx_mm, sy_mm, sz_mm = spacing_mm
    phys_height_mm = max((nz - 1) * sz_mm, 1e-6)
    scale_m_per_mm = target_height / phys_height_mm
    half_wx = ((nx - 1) * 0.5) * sx_mm * scale_m_per_mm
    half_wz = ((ny - 1) * 0.5) * sy_mm * scale_m_per_mm
    world_bounds = {
        "min": [round(-half_wx, 5), round(y_base, 5), round(-half_wz, 5)],
        "max": [round(half_wx, 5), round(y_base + target_height, 5), round(half_wz, 5)],
    }

    thin_ids = {"tercer_ventriculo", "cuarto_ventriculo", "amigdala", "globo_palido", "cuerpo_calloso"}
    glb_path = assets_dir / "organs_brain.glb"
    glb_bytes = 0
    for boost in (0, 1, 2):
        nodes_data = []
        for spec in BRAIN_ORGAN_SPECS:
            eff_step = spec["step"] + (boost if spec["step"] >= 2 else boost // 2)
            m_strides = (eff_step, eff_step, eff_step)
            m = build_mask(spec, m_strides)
            if spec["id"] in thin_ids:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:brain] Malla vacía para {spec['id']}")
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

        ref_step = 4 + boost
        ref_strides = (ref_step, ref_step, ref_step)
        ref_sub = (img_crop[::ref_step, ::ref_step, ::ref_step] > 0.03) | (
            lbl_crop[::ref_step, ::ref_step, ::ref_step] > 0
        )
        ref_mask = binary_fill_holes(binary_closing(ref_sub, iterations=2))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.85, iso=0.40)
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
        print(f"[{case_id}:brain] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:brain] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    vol_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:brain] Volumen RM:  {ct_gz_path} ({vol_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:brain] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "subjectId": subject_id,
        "region": "brain",
        "modality": "MRI-T1",
        "source": "IXI Dataset (CC-BY-SA-3.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_brain_attribution(assets_dir / "ATTRIBUTION.md", subject_id, case_id, meta, glb_bytes, vol_bytes, lbl_bytes)
    print(f"[{case_id}:brain] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Construir activos RM cerebral 2D y 3D desde MedOtter/ixi-brain")
    parser.add_argument("--subject", default="subject_0", help="Sujeto en MedOtter/ixi-brain (subject_0, subject_1, ...)")
    parser.add_argument("--case-id", default="", help="ID de caso en la app (por defecto ixi_0, ixi_1, ...)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/brain/<case-id>)")
    args = parser.parse_args()

    case_id = args.case_id or args.subject.replace("subject_", "ixi_")
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "brain" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_brain_case(args.subject, case_id, out_dir)


if __name__ == "__main__":
    main()
