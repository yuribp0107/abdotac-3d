#!/usr/bin/env python3
"""
Construye los activos reales de TAC osteológico de extremidad superior izquierda
(hombro, brazo, codo, antebrazo y mano: 23 huesos individuales) y mallas 3D para
AbdoTAC 3D (región `upper_limb` / pestaña `Ext. Sup.`) a partir de los volúmenes
CT del Visible Human Project (BoneHub/visible-human-3d-models, CC BY 4.0).

Uso:
  /usr/bin/python3 scripts/build_ct_upper_limb_assets.py --subject 02_Female --case-id vh_female --out-dir assets/upper_limb/vh_female
  /usr/bin/python3 scripts/build_ct_upper_limb_assets.py --subject 01_Male --case-id vh_male --out-dir assets/upper_limb/vh_male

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
    pack_glb,
    surface_nets,
    taubin_smooth,
)
from build_ct_lower_limb_assets import (  # noqa: E402
    slice_zslab_strided,
    strided_mesh_step,
)
from build_ct_skull_assets import (  # noqa: E402
    VH_BASE_URL,
    parse_nrrd_header,
    stream_nifti_ct_slab,
    stream_nrrd_slab,
)

# 23 estructuras directas Ground Truth del Visible Human CT (UPPER_EXTREMITY_LEFT + HAND_LEFT)
UPPER_LIMB_ORGAN_SPECS = [
    {"label": 1, "id": "clavicula", "src": ("ue", "CLAVICLE_LEFT"), "base_stride": (3, 3, 3), "iso": 0.40, "sigma": 0.85},
    {"label": 2, "id": "escapula", "src": ("ue", "SCAPULA_LEFT"), "base_stride": (3, 3, 3), "iso": 0.40, "sigma": 0.85},
    {"label": 3, "id": "humero", "src": ("ue", "HUMERUS_LEFT"), "base_stride": (3, 3, 3), "iso": 0.42, "sigma": 0.85},
    {"label": 4, "id": "radio", "src": ("ue", "RADIUS_LEFT"), "base_stride": (3, 2, 2), "iso": 0.38, "sigma": 0.82},
    {"label": 5, "id": "cubito", "src": ("ue", "ULNA_LEFT"), "base_stride": (3, 2, 2), "iso": 0.38, "sigma": 0.82},
    {"label": 6, "id": "escafoides", "src": ("ha", "SCAPHOID_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.75},
    {"label": 7, "id": "semilunar", "src": ("ha", "LUNATE_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.75},
    {"label": 8, "id": "piramidal", "src": ("ha", "TRIQUETRUM_LEFT"), "base_stride": (2, 2, 2), "iso": 0.34, "sigma": 0.72},
    {"label": 9, "id": "pisiforme", "src": ("ha", "PISIFORM_LEFT"), "base_stride": (1, 2, 2), "iso": 0.30, "sigma": 0.68},
    {"label": 10, "id": "trapecio", "src": ("ha", "TRAPEZIUM_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.75},
    {"label": 11, "id": "trapezoide", "src": ("ha", "TRAPEZOID_LEFT"), "base_stride": (1, 2, 2), "iso": 0.32, "sigma": 0.72},
    {"label": 12, "id": "grande", "src": ("ha", "CAPITATE_LEFT"), "base_stride": (2, 2, 2), "iso": 0.36, "sigma": 0.78},
    {"label": 13, "id": "ganchoso", "src": ("ha", "HAMATE_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.75},
    {"label": 14, "id": "metacarpiano_1", "src": ("ha", "METACARPAL_1_LEFT"), "base_stride": (2, 2, 2), "iso": 0.36, "sigma": 0.78},
    {"label": 15, "id": "metacarpiano_2", "src": ("ha", "METACARPAL_2_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.76},
    {"label": 16, "id": "metacarpiano_3", "src": ("ha", "METACARPAL_3_LEFT"), "base_stride": (2, 2, 2), "iso": 0.35, "sigma": 0.76},
    {"label": 17, "id": "metacarpiano_4", "src": ("ha", "METACARPAL_4_LEFT"), "base_stride": (2, 2, 2), "iso": 0.34, "sigma": 0.75},
    {"label": 18, "id": "metacarpiano_5", "src": ("ha", "METACARPAL_5_LEFT"), "base_stride": (2, 2, 2), "iso": 0.34, "sigma": 0.75},
    {"label": 19, "id": "falanges_mano_1", "src": ("ha", "PHALANGE_HAND_1_LEFT"), "base_stride": (2, 2, 2), "iso": 0.34, "sigma": 0.72},
    {"label": 20, "id": "falanges_mano_2", "src": ("ha", "PHALANGE_HAND_2_LEFT"), "base_stride": (2, 2, 2), "iso": 0.32, "sigma": 0.70},
    {"label": 21, "id": "falanges_mano_3", "src": ("ha", "PHALANGE_HAND_3_LEFT"), "base_stride": (2, 2, 2), "iso": 0.32, "sigma": 0.70},
    {"label": 22, "id": "falanges_mano_4", "src": ("ha", "PHALANGE_HAND_4_LEFT"), "base_stride": (2, 2, 2), "iso": 0.31, "sigma": 0.69},
    {"label": 23, "id": "falanges_mano_5", "src": ("ha", "PHALANGE_HAND_5_LEFT"), "base_stride": (2, 2, 2), "iso": 0.30, "sigma": 0.68},
]

WRITE_ORDER_IDS = (
    # Huesos largos / cintura escapular primero
    "clavicula",
    "escapula",
    "humero",
    "radio",
    "cubito",
    # Carpos mayores después
    "grande",
    "ganchoso",
    "escafoides",
    "semilunar",
    "trapecio",
    "piramidal",
    # Carpos más pequeños al final del carpo para evitar sobreescritura en bordes
    "trapezoide",
    "pisiforme",
    # Metacarpo y falanges
    "metacarpiano_1",
    "metacarpiano_2",
    "metacarpiano_3",
    "metacarpiano_4",
    "metacarpiano_5",
    "falanges_mano_1",
    "falanges_mano_2",
    "falanges_mano_3",
    "falanges_mano_4",
    "falanges_mano_5",
)

THIN_OR_SMALL_IDS = {
    "pisiforme",
    "trapezoide",
    "piramidal",
    "metacarpiano_4",
    "metacarpiano_5",
    "falanges_mano_1",
    "falanges_mano_2",
    "falanges_mano_3",
    "falanges_mano_4",
    "falanges_mano_5",
}


def tight_z_window(
    hdr: dict[str, str],
    segs: dict[str, dict[str, str]],
    fallback: tuple[int, int] = (880, 1660),
) -> tuple[int, int]:
    """Calcula el rango Z compacto a partir de Segment*_Extent (ignorando placeholders 0..nz-1)."""
    sizes = [int(x) for x in hdr["sizes"].split()]
    nz_full = sizes[-1]
    ez0, ez1 = nz_full, 0
    for info in segs.values():
        ext_raw = info.get("Extent", "").split()
        if len(ext_raw) == 6:
            ext = [int(x) for x in ext_raw]
            if not (ext[4] == 0 and ext[5] >= nz_full - 1):
                ez0 = min(ez0, ext[4])
                ez1 = max(ez1, ext[5] + 1)
    if ez0 >= ez1:
        return (max(0, fallback[0]), min(nz_full, fallback[1]))
    return (max(0, ez0 - 4), min(nz_full, ez1 + 4))


def write_upper_limb_attribution(
    dest: Path,
    subject_id: str,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    ct_bytes: int,
    lbl_bytes: int,
) -> None:
    content = f"""# Atribución de Datos Anatómicos y TAC de Extremidad Superior

## Fuente de Imagen CT y Segmentaciones Anatómicas
- **Dataset:** [BoneHub/visible-human-3d-models](https://huggingface.co/datasets/BoneHub/visible-human-3d-models) (sujeto `{subject_id}` -> caso `{case_id}`, derivado del **Visible Human Project** / University of Denver).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · Ext. Sup.
- `ct_volume.i16.gz`: Volumen TAC real de extremidad superior izquierda en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, espaciado `{meta['spacingMm']}` mm, {ct_bytes / (1024 * 1024):.2f} MB).
- `label_volume.u8.gz`: Máscara osteológica directa de 23 huesos (`uint8`, etiquetas `0..23`: clavícula, escápula, húmero, radio, cúbito, 8 huesos del carpo, 5 metacarpianos y 5 grupos de falanges de la mano izquierda, {lbl_bytes / 1024:.1f} KB).
- `organs_upper_limb.glb`: Mallas 3D suavizadas de los 23 huesos de extremidad superior izquierda + esqueleto de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_upper_limb_case(subject_id: str, case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"vh_upper_limb_{subject_id}"
    skull_cache_dir = Path(tempfile.gettempdir()) / f"vh_skull_{subject_id}"

    ue_nrrd_path = cache_dir / "UPPER_EXTREMITY_LEFT.seg.nrrd"
    ha_nrrd_path = cache_dir / "HAND_LEFT.seg.nrrd"

    reused_ct = skull_cache_dir / f"{subject_id}.nii.gz"
    if reused_ct.exists() and reused_ct.stat().st_size > 0:
        ct_path = reused_ct
        print(f"[{case_id}:upper_limb] Reutilizando CT en caché {ct_path}...")
    else:
        ct_path = cache_dir / f"{subject_id}.nii.gz"
        print(f"[{case_id}:upper_limb] Verificando/descargando {subject_id} CT NIfTI (~420-500 MB)...")
        download_if_needed(f"{VH_BASE_URL}/Image/{subject_id}.nii.gz", ct_path)

    print(f"[{case_id}:upper_limb] Verificando/descargando {subject_id} UPPER_EXTREMITY_LEFT & HAND_LEFT NRRD...")
    download_if_needed(f"{VH_BASE_URL}/Segmentation/{subject_id}/UPPER_EXTREMITY_LEFT.seg.nrrd", ue_nrrd_path)
    download_if_needed(f"{VH_BASE_URL}/Segmentation/{subject_id}/HAND_LEFT.seg.nrrd", ha_nrrd_path)

    # 1. Calcular ventanas Z compactas desde las cabeceras NRRD antes de descomprimir
    ue_hdr, ue_segs_hdr, _ = parse_nrrd_header(ue_nrrd_path)
    ha_hdr, ha_segs_hdr, _ = parse_nrrd_header(ha_nrrd_path)
    nx_full, ny_full, nz_full = [int(x) for x in ue_hdr["sizes"].split()[-3:]]

    ue_z0, ue_z1 = tight_z_window(ue_hdr, ue_segs_hdr, fallback=(880, 1660))
    ha_z0, ha_z1 = tight_z_window(ha_hdr, ha_segs_hdr, fallback=(880, 1300))

    ue_slab, _, ue_segs, nrrd_spacing, _ = stream_nrrd_slab(ue_nrrd_path, z_start=ue_z0, z_end=ue_z1)
    ha_slab, _, ha_segs, _, _ = stream_nrrd_slab(ha_nrrd_path, z_start=ha_z0, z_end=ha_z1)

    segs_by_src = {"ue": ue_segs, "ha": ha_segs}
    slabs_by_src = {"ue": (ue_z0, ue_slab), "ha": (ha_z0, ha_slab)}

    # Extraer sub-máscaras óseas y bounding-box global sumando el desplazamiento z_base del slab
    bone_slabs_full: dict[str, tuple[int, int, np.ndarray]] = {}
    z_min_u, z_max_u = nz_full, 0
    y_min_u, y_max_u = ny_full, 0
    x_min_u, x_max_u = nx_full, 0

    for spec in UPPER_LIMB_ORGAN_SPECS:
        oid = spec["id"]
        src_key, seg_name = spec["src"]
        segs = segs_by_src[src_key]
        z_base, slab = slabs_by_src[src_key]
        match = [info for info in segs.values() if info.get("Name") == seg_name]
        if not match:
            raise RuntimeError(f"[{case_id}:upper_limb] Segmento '{seg_name}' no encontrado en NRRD ({src_key})")
        info = match[0]
        ly = int(info.get("Layer", "0"))
        lv = int(info["LabelValue"])
        m = (slab[..., ly] == lv) if slab.ndim == 4 else (slab == lv)
        if not np.any(m):
            raise RuntimeError(f"[{case_id}:upper_limb] Máscara vacía en bruto: {oid} ({seg_name})")
        zs_b = np.where(m.any(axis=(1, 2)))[0]
        lz0, lz1 = int(zs_b.min()), int(zs_b.max()) + 1
        ys_b, xs_b = np.where(m[lz0:lz1].any(axis=0))
        bz0 = z_base + lz0
        bz1 = z_base + lz1
        bone_slabs_full[oid] = (bz0, bz1, m[lz0:lz1].copy())

        z_min_u = min(z_min_u, bz0)
        z_max_u = max(z_max_u, bz1 - 1)
        y_min_u = min(y_min_u, int(ys_b.min()))
        y_max_u = max(y_max_u, int(ys_b.max()))
        x_min_u = min(x_min_u, int(xs_b.min()))
        x_max_u = max(x_max_u, int(xs_b.max()))

    del ue_slab, ha_slab, slabs_by_src

    z_lo = max(0, z_min_u - 6)
    z_hi = min(nz_full, z_max_u + 8)
    sx_nrrd, sy_nrrd = nrrd_spacing[0], nrrd_spacing[1]
    pad_x = int(round(22.0 / sx_nrrd))
    pad_y = int(round(22.0 / sy_nrrd))
    y_lo = max(0, y_min_u - pad_y)
    y_hi = min(ny_full, y_max_u + pad_y + 1)
    x_lo = max(0, x_min_u - pad_x)
    x_hi = min(nx_full, x_max_u + pad_x + 1)

    # Recortar todas las sub-máscaras óseas a [z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]
    raw_crop_shape = (z_hi - z_lo, y_hi - y_lo, x_hi - x_lo)
    bone_slabs_crop: dict[str, tuple[int, int, np.ndarray]] = {}
    for oid, (bz0, bz1, m_sub) in bone_slabs_full.items():
        bone_slabs_crop[oid] = (
            bz0 - z_lo,
            bz1 - z_lo,
            m_sub[:, y_lo:y_hi, x_lo:x_hi].copy(),
        )
    del bone_slabs_full

    # 2. Streamear CT NIfTI SOLO en [z_lo:z_hi] y recortar XY
    ct_slab_raw, raw_spacing = stream_nifti_ct_slab(ct_path, z_lo, z_hi)
    ct_crop = ct_slab_raw[:, y_lo:y_hi, x_lo:x_hi].copy()
    del ct_slab_raw
    if ct_crop.shape != raw_crop_shape:
        raise RuntimeError(f"[{case_id}:upper_limb] Shape mismatch CT {ct_crop.shape} vs crop {raw_crop_shape}")

    # Verificación HU dentro de húmero + radio (75° percentil cortical > 450 HU) y aire < -900 HU
    hum_rad_hu = []
    for check_oid in ("humero", "radio"):
        rz0, rz1, rmask = bone_slabs_crop[check_oid]
        vals = ct_crop[rz0:rz1][rmask]
        hum_rad_hu.append(vals)
    bone_p75 = float(np.percentile(np.concatenate(hum_rad_hu), 75))
    ct_p5 = float(np.percentile(ct_crop, 5))
    print(f"[{case_id}:upper_limb] Calibración HU: húmero/radio p75={bone_p75:.1f} HU, CT p5={ct_p5:.1f} HU")
    if bone_p75 <= 450.0 or ct_p5 >= -900.0:
        raise RuntimeError(
            f"[{case_id}:upper_limb] Falló verificación HU/alineación (p75={bone_p75:.1f}, p5={ct_p5:.1f})"
        )

    # 3. Downsampling (z=2, y=2, x=2) + promedio de slab en Z
    ds_z, ds_y, ds_x = 2, 2, 2
    sx_raw, sy_raw, sz_raw = raw_spacing

    ct_xy = ct_crop[:, ::ds_y, ::ds_x]
    slabs_z = [
        ct_xy[z0 : min(z0 + ds_z, ct_xy.shape[0])].mean(axis=0)
        for z0 in range(0, ct_xy.shape[0], ds_z)
    ]
    ct_ds = np.clip(np.rint(np.stack(slabs_z, axis=0)), -1024, 3071).astype("<i2")
    ct_ds = (np.rint(ct_ds / 2.0) * 2).astype("<i2")
    ct_ds[ct_ds <= -960] = -1000

    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sx_raw * ds_x, 3),
        round(sy_raw * ds_y, 3),
        round(sz_raw * ds_z, 3),
    ]
    print(
        f"[{case_id}:upper_limb] Crop Z=[{z_lo}:{z_hi}] Y=[{y_lo}:{y_hi}] X=[{x_lo}:{x_hi}] "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm}"
    )

    # Etiquetar volumen 2D submuestreado en orden de prioridad (huesos pequeños al final)
    spec_by_id = {s["id"]: s for s in UPPER_LIMB_ORGAN_SPECS}
    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    for oid in WRITE_ORDER_IDS:
        rz0, _, rmask = bone_slabs_crop[oid]
        m_ds = slice_zslab_strided(rz0, rmask, raw_crop_shape, (ds_z, ds_y, ds_x))
        label_ds[m_ds] = spec_by_id[oid]["label"]

    # Estadísticas por estructura y validaciones anatómicas estrictas
    organ_slices = {}
    label_to_id = {}
    for spec in UPPER_LIMB_ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        print(f"  [{lbl_idx:2d}] {oid:22s}: {voxels:7d} voxels")
        if voxels < 100:
            raise RuntimeError(f"[{case_id}:upper_limb] Etiqueta {lbl_idx} ({oid}) insuficiente: {voxels} < 100")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Validaciones de orientación LPS para extremidad superior izquierda
    # X (sagittal): Medial < Lateral en brazo izquierdo (Derecha paciente=0 -> Izquierda paciente=nx-1)
    assert (
        organ_slices["clavicula"]["sagittal"]
        < organ_slices["escapula"]["sagittal"]
        < organ_slices["humero"]["sagittal"]
    ), f"[{case_id}:upper_limb] Orientación X inválida: cintura escapular y húmero"
    assert organ_slices["trapecio"]["sagittal"] < organ_slices["piramidal"]["sagittal"], (
        f"[{case_id}:upper_limb] Orientación X inválida: trapecio vs piramidal"
    )
    assert organ_slices["metacarpiano_1"]["sagittal"] < organ_slices["metacarpiano_5"]["sagittal"], (
        f"[{case_id}:upper_limb] Orientación X inválida: metacarpiano 1 vs 5"
    )
    assert organ_slices["falanges_mano_1"]["sagittal"] < organ_slices["falanges_mano_5"]["sagittal"], (
        f"[{case_id}:upper_limb] Orientación X inválida: falanges 1 vs 5"
    )

    # Y (coronal): Anterior < Posterior
    assert organ_slices["clavicula"]["coronal"] < organ_slices["escapula"]["coronal"], (
        f"[{case_id}:upper_limb] Orientación Y inválida: clavícula vs escápula"
    )
    assert organ_slices["metacarpiano_1"]["coronal"] < organ_slices["humero"]["coronal"], (
        f"[{case_id}:upper_limb] Orientación Y inválida: metacarpiano 1 vs húmero"
    )
    assert organ_slices["trapezoide"]["coronal"] < organ_slices["pisiforme"]["coronal"], (
        f"[{case_id}:upper_limb] Orientación Y inválida: trapezoide vs pisiforme"
    )

    # Z (axial): Distal/Inferior < Proximal/Superior
    assert organ_slices["clavicula"]["axial"] > organ_slices["radio"]["axial"], (
        f"[{case_id}:upper_limb] Orientación Z clavícula vs radio inválida"
    )
    assert (
        organ_slices["humero"]["axial"]
        > organ_slices["radio"]["axial"]
        > organ_slices["escafoides"]["axial"]
        > organ_slices["metacarpiano_3"]["axial"]
        > organ_slices["falanges_mano_3"]["axial"]
    ), f"[{case_id}:upper_limb] Orientación Z proximal-distal radial inválida"
    assert (
        organ_slices["escapula"]["axial"]
        > organ_slices["cubito"]["axial"]
        > organ_slices["semilunar"]["axial"]
        > organ_slices["falanges_mano_2"]["axial"]
    ), f"[{case_id}:upper_limb] Orientación Z proximal-distal cubital inválida"

    # 4. Encuadre 3D de extremidad superior completa (cintura escapular hasta punta de dedos)
    target_height = 1.12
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

    glb_path = assets_dir / "organs_upper_limb.glb"
    glb_bytes = 0

    for boost in (0, 1, 2, 3, 4):
        nodes_data = []
        for spec in UPPER_LIMB_ORGAN_SPECS:
            oid = spec["id"]
            rz0, _, rmask = bone_slabs_crop[oid]
            m_strides = strided_mesh_step(spec["base_stride"], boost)
            m = slice_zslab_strided(rz0, rmask, raw_crop_shape, m_strides)
            if oid in THIN_OR_SMALL_IDS:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:upper_limb] Malla vacía para {oid} (boost={boost})")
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
                "name": oid,
                "label": spec["label"],
                "verts": verts_world,
                "norms": norms,
                "faces": faces,
            })

        # Esqueleto de referencia residual (esternón, costillas superiores en el FOV de hombro)
        ref_step_z = 2 + boost
        ref_step_xy = 2 + (boost // 2)
        ct_ref_sub = ct_ds[::ref_step_z, ::ref_step_xy, ::ref_step_xy]
        lbl_ref_sub = label_ds[::ref_step_z, ::ref_step_xy, ::ref_step_xy]
        extra_ref = (ct_ref_sub > 300) & (lbl_ref_sub == 0)
        if int(extra_ref.sum()) < 200:
            extra_ref = lbl_ref_sub > 0
        ref_mask = binary_fill_holes(binary_closing(extra_ref, iterations=1))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.80, iso=0.40)
        if len(verts_zyx) == 0 or len(faces) == 0:
            ref_mask = binary_closing(lbl_ref_sub > 0, iterations=1)
            verts_zyx, faces = surface_nets(ref_mask, sigma=0.80, iso=0.40)
        verts_zyx = taubin_smooth(verts_zyx, faces, iters=4)
        ref_strides_raw = (ref_step_z * ds_z, ref_step_xy * ds_y, ref_step_xy * ds_x)
        verts_world = grid_zyx_to_world(
            verts_zyx,
            (nx, ny, nz),
            (sx_mm, sy_mm, sz_mm),
            scale_m_per_mm,
            y_base,
            ref_strides_raw,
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
        print(f"[{case_id}:upper_limb] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:upper_limb] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    ct_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:upper_limb] Volumen TAC: {ct_gz_path} ({ct_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:upper_limb] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "subjectId": subject_id,
        "region": "upper_limb",
        "source": "Visible Human Project / BoneHub (CC-BY-4.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_upper_limb_attribution(
        assets_dir / "ATTRIBUTION.md", subject_id, case_id, meta, glb_bytes, ct_bytes, lbl_bytes
    )
    print(f"[{case_id}:upper_limb] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Construir activos TAC de extremidad superior izquierda (23 huesos) desde Visible Human / BoneHub"
    )
    parser.add_argument("--subject", default="02_Female", help="Sujeto BoneHub (02_Female o 01_Male)")
    parser.add_argument("--case-id", default="", help="ID de caso (vh_female o vh_male)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida")
    args = parser.parse_args()

    case_id = args.case_id or ("vh_male" if "Male" in args.subject else "vh_female")
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "upper_limb" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_upper_limb_case(args.subject, case_id, out_dir)


if __name__ == "__main__":
    main()
