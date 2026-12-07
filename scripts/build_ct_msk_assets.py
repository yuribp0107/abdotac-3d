#!/usr/bin/env python3
"""
Construye los activos reales de TAC musculoesquelético de cuerpo completo
(tórax, abdomen y pelvis) y mallas 3D para AbdoTAC 3D (región MSK)
a partir de un caso de MedOtter/totalsegmentator-organs (CC-BY-4.0).

Uso:
  /usr/bin/python3 scripts/build_ct_msk_assets.py --case s0004 --out-dir assets/msk/s0004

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
    DATASET_BASE_URL,
    best_slice_index,
    choose_stride,
    download_if_needed,
    ensure_outward_winding_and_normals,
    grid_zyx_to_world,
    load_nifti,
    pack_glb,
    surface_nets,
    taubin_smooth,
)

MSK_FILES = ("ct.nii.gz", "muscles_label.nii.gz", "vertebrae_label.nii.gz", "ribs_label.nii.gz")

# Prioridad de solapamiento: huesos individuales/cinturas > parrilla costal > musculatura profunda > intermedia > superficial
MSK_ORGAN_SPECS = [
    {"label": 1, "id": "clavicula_derecha", "src": ("musc", (4,)), "step": 2, "iso": 0.36, "sigma": 0.8},
    {"label": 2, "id": "clavicula_izquierda", "src": ("musc", (3,)), "step": 2, "iso": 0.36, "sigma": 0.8},
    {"label": 3, "id": "escapula_derecha", "src": ("musc", (20,)), "step": 3, "iso": 0.36, "sigma": 0.85},
    {"label": 4, "id": "escapula_izquierda", "src": ("musc", (19,)), "step": 3, "iso": 0.36, "sigma": 0.85},
    {"label": 5, "id": "humero_derecho", "src": ("musc", (16,)), "step": 2, "iso": 0.40, "sigma": 0.85},
    {"label": 6, "id": "humero_izquierdo", "src": ("musc", (15,)), "step": 2, "iso": 0.40, "sigma": 0.85},
    {"label": 7, "id": "costillas_derechas", "src": ("ribs", (12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23)), "step": 3, "iso": 0.34, "sigma": 0.8},
    {"label": 8, "id": "costillas_izquierdas", "src": ("ribs", (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)), "step": 3, "iso": 0.34, "sigma": 0.8},
    {"label": 9, "id": "columna_toracica_sup", "src": ("vert", (13, 17, 18, 19)), "step": 3, "iso": 0.40, "sigma": 0.8},
    {"label": 10, "id": "columna_toracica_med", "src": ("vert", (20, 21, 22, 23)), "step": 3, "iso": 0.40, "sigma": 0.8},
    {"label": 11, "id": "columna_toracica_inf", "src": ("vert", (24, 14, 15, 16)), "step": 3, "iso": 0.40, "sigma": 0.8},
    {"label": 12, "id": "vertebra_l1", "src": ("vert", (8,)), "step": 2, "iso": 0.40, "sigma": 0.8},
    {"label": 13, "id": "vertebra_l2", "src": ("vert", (9,)), "step": 2, "iso": 0.40, "sigma": 0.8},
    {"label": 14, "id": "vertebra_l3", "src": ("vert", (10,)), "step": 2, "iso": 0.40, "sigma": 0.8},
    {"label": 15, "id": "vertebra_l4", "src": ("vert", (11,)), "step": 2, "iso": 0.40, "sigma": 0.8},
    {"label": 16, "id": "vertebra_l5", "src": ("vert", (12,)), "step": 2, "iso": 0.40, "sigma": 0.8},
    {"label": 17, "id": "sacro", "src": ("vert", (0,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 18, "id": "coxal_derecho", "src": ("musc", (14,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 19, "id": "coxal_izquierdo", "src": ("musc", (13,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 20, "id": "femur_derecho", "src": ("musc", (6,)), "step": 2, "iso": 0.42, "sigma": 0.85},
    {"label": 21, "id": "femur_izquierdo", "src": ("musc", (5,)), "step": 2, "iso": 0.42, "sigma": 0.85},
    {"label": 22, "id": "erector_espinal_derecho", "src": ("musc", (1,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 23, "id": "erector_espinal_izquierdo", "src": ("musc", (0,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 24, "id": "iliopsoas_derecho", "src": ("musc", (18,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 25, "id": "iliopsoas_izquierdo", "src": ("musc", (17,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 30, "id": "gluteo_menor_derecho", "src": ("musc", (12,)), "step": 2, "iso": 0.38, "sigma": 0.85},
    {"label": 31, "id": "gluteo_menor_izquierdo", "src": ("musc", (11,)), "step": 2, "iso": 0.38, "sigma": 0.85},
    {"label": 28, "id": "gluteo_medio_derecho", "src": ("musc", (10,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 29, "id": "gluteo_medio_izquierdo", "src": ("musc", (9,)), "step": 3, "iso": 0.40, "sigma": 0.85},
    {"label": 26, "id": "gluteo_mayor_derecho", "src": ("musc", (8,)), "step": 3, "iso": 0.42, "sigma": 0.85},
    {"label": 27, "id": "gluteo_mayor_izquierdo", "src": ("musc", (7,)), "step": 3, "iso": 0.42, "sigma": 0.85},
]


def write_msk_attribution(
    dest: Path, case_id: str, meta: dict, glb_bytes: int, ct_bytes: int, lbl_bytes: int
) -> None:
    content = f"""# Atribución de Datos Anatómicos y TAC Musculoesquelético

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `{case_id}`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · MSK
- `ct_volume.i16.gz`: Volumen TAC tóraco-abdomino-pélvico real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {ct_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara anatómica multi-estructura (`uint8`, etiquetas `0..31`, {lbl_bytes / 1024:.1f} KB).
- `organs_msk.glb`: Mallas 3D suavizadas de 31 estructuras óseas y musculares de tórax, abdomen y pelvis + esqueleto de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_msk_case(case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    base_url = f"{DATASET_BASE_URL}/{case_id}"
    cache_dir = Path(tempfile.gettempdir()) / f"totalseg_{case_id}"

    for fname in MSK_FILES:
        print(f"[{case_id}:msk] Verificando/descargando {fname}...")
        download_if_needed(f"{base_url}/{fname}", cache_dir / fname)

    ct_raw, raw_spacing = load_nifti(cache_dir / "ct.nii.gz", np.int32, apply_scaling=True)
    musc_raw, _ = load_nifti(cache_dir / "muscles_label.nii.gz", np.uint8)
    vert_raw, _ = load_nifti(cache_dir / "vertebrae_label.nii.gz", np.uint8)
    ribs_raw, _ = load_nifti(cache_dir / "ribs_label.nii.gz", np.uint8)

    src_raw_map = {"musc": musc_raw, "vert": vert_raw, "ribs": ribs_raw}
    union_z = np.zeros(ct_raw.shape[2], dtype=bool)
    for spec in MSK_ORGAN_SPECS:
        src_arr = src_raw_map[spec["src"][0]]
        m = np.zeros(ct_raw.shape, dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        if not np.any(m):
            raise RuntimeError(f"[{case_id}:msk] Estructura faltante en bruto: {spec['id']}")
        union_z |= m.any(axis=(0, 1))

    z_idx = np.where(union_z)[0]
    z_lo = max(0, int(z_idx.min()) - 4)
    z_hi = min(ct_raw.shape[2], int(z_idx.max()) + 4)

    ct_crop = np.transpose(ct_raw[:, :, z_lo:z_hi], (2, 1, 0))
    musc_crop = np.transpose(musc_raw[:, :, :, z_lo:z_hi], (0, 3, 2, 1))
    vert_crop = np.transpose(vert_raw[:, :, :, z_lo:z_hi], (0, 3, 2, 1))
    ribs_crop = np.transpose(ribs_raw[:, :, :, z_lo:z_hi], (0, 3, 2, 1))

    def raw_mask(oid: str) -> np.ndarray:
        spec = next(s for s in MSK_ORGAN_SPECS if s["id"] == oid)
        src_arr = {"musc": musc_crop, "vert": vert_crop, "ribs": ribs_crop}[spec["src"][0]]
        m = np.zeros(ct_crop.shape, dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        return m

    def centroid_axis(mask: np.ndarray, axis: int) -> float:
        coords = np.where(mask)[axis]
        return float(coords.mean())

    # X: Derecho ('D', lado izquierdo visor) < Izquierdo ('I') => coxal_derecho < coxal_izquierdo
    if centroid_axis(raw_mask("coxal_derecho"), 2) > centroid_axis(raw_mask("coxal_izquierdo"), 2):
        ct_crop = ct_crop[:, :, ::-1]
        musc_crop = musc_crop[:, :, :, ::-1]
        vert_crop = vert_crop[:, :, :, ::-1]
        ribs_crop = ribs_crop[:, :, :, ::-1]

    # Y: Anterior ('A', arriba) < Posterior ('P', abajo) => iliopsoas_derecho < gluteo_mayor_derecho
    if centroid_axis(raw_mask("iliopsoas_derecho"), 1) > centroid_axis(raw_mask("gluteo_mayor_derecho"), 1):
        ct_crop = ct_crop[:, ::-1, :]
        musc_crop = musc_crop[:, :, ::-1, :]
        vert_crop = vert_crop[:, :, ::-1, :]
        ribs_crop = ribs_crop[:, :, ::-1, :]

    # Z: Inferior ('Inf', 0) -> Superior ('S', nz-1) => clavicula_derecha > femur_derecho
    if centroid_axis(raw_mask("clavicula_derecha"), 0) < centroid_axis(raw_mask("femur_derecho"), 0):
        ct_crop = ct_crop[::-1, :, :]
        musc_crop = musc_crop[:, ::-1, :, :]
        vert_crop = vert_crop[:, ::-1, :, :]
        ribs_crop = ribs_crop[:, ::-1, :, :]

    # Recorte XY ajustado al contorno corporal + todas las estructuras MSK
    fg_body = ct_crop > -450
    for spec in MSK_ORGAN_SPECS:
        fg_body |= raw_mask(spec["id"])
    fg_xy = fg_body.any(axis=0)
    ys_fg, xs_fg = np.where(fg_xy)
    if ys_fg.size > 0 and xs_fg.size > 0:
        y_lo = max(0, int(ys_fg.min()) - 10)
        y_hi = min(ct_crop.shape[1], int(ys_fg.max()) + 11)
        x_lo = max(0, int(xs_fg.min()) - 10)
        x_hi = min(ct_crop.shape[2], int(xs_fg.max()) + 11)
        ct_crop = ct_crop[:, y_lo:y_hi, x_lo:x_hi]
        musc_crop = musc_crop[:, :, y_lo:y_hi, x_lo:x_hi]
        vert_crop = vert_crop[:, :, y_lo:y_hi, x_lo:x_hi]
        ribs_crop = ribs_crop[:, :, y_lo:y_hi, x_lo:x_hi]

    sx_raw, sy_raw, sz_raw = raw_spacing
    nz_c, ny_c, nx_c = ct_crop.shape
    ds_x = choose_stride(nx_c, sx_raw, max_dim=320, target_mm=1.5)
    ds_y = choose_stride(ny_c, sy_raw, max_dim=280, target_mm=1.5)
    ds_z = choose_stride(nz_c, sz_raw, max_dim=230, target_mm=3.0)

    mesh_base_x = choose_stride(nx_c, sx_raw, max_dim=168, target_mm=3.0)
    mesh_base_y = choose_stride(ny_c, sy_raw, max_dim=140, target_mm=3.0)
    mesh_base_z = choose_stride(nz_c, sz_raw, max_dim=230, target_mm=3.0)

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
        f"[{case_id}:msk] Crop Z=[{z_lo}:{z_hi}] strides=(z={ds_z},y={ds_y},x={ds_x}) "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm}"
    )

    def build_mask(spec: dict, strides_zyx: tuple[int, int, int]) -> np.ndarray:
        sz_s, sy_s, sx_s = strides_zyx
        src_arr = {"musc": musc_crop, "vert": vert_crop, "ribs": ribs_crop}[spec["src"][0]]
        if sz_s > 1 or sy_s > 1 or sx_s > 1:
            src_arr = src_arr[:, ::sz_s, ::sy_s, ::sx_s]
        m = np.zeros(src_arr.shape[1:], dtype=bool)
        for ch in spec["src"][1]:
            m |= src_arr[ch] > 127
        return m

    label_ds = np.zeros((nz, ny, nx), dtype=np.uint8)
    for spec in reversed(MSK_ORGAN_SPECS):
        label_ds[build_mask(spec, (ds_z, ds_y, ds_x))] = spec["label"]

    organ_slices = {}
    label_to_id = {}
    for spec in MSK_ORGAN_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:msk] La etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles tras downsampling.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    assert organ_slices["clavicula_derecha"]["sagittal"] < organ_slices["clavicula_izquierda"]["sagittal"], (
        f"[{case_id}:msk] Orientación X inválida en clavículas"
    )
    assert organ_slices["costillas_derechas"]["sagittal"] < organ_slices["costillas_izquierdas"]["sagittal"], (
        f"[{case_id}:msk] Orientación X inválida en costillas"
    )
    assert organ_slices["coxal_derecho"]["sagittal"] < organ_slices["coxal_izquierdo"]["sagittal"], (
        f"[{case_id}:msk] Orientación X inválida en coxales"
    )
    assert organ_slices["femur_derecho"]["sagittal"] < organ_slices["femur_izquierdo"]["sagittal"], (
        f"[{case_id}:msk] Orientación X inválida en fémures"
    )
    assert organ_slices["clavicula_derecha"]["coronal"] < organ_slices["escapula_derecha"]["coronal"], (
        f"[{case_id}:msk] Orientación Y inválida: clavícula vs escápula"
    )
    assert organ_slices["iliopsoas_derecho"]["coronal"] < organ_slices["gluteo_mayor_derecho"]["coronal"], (
        f"[{case_id}:msk] Orientación Y inválida: iliopsoas vs glúteo mayor"
    )
    assert (
        organ_slices["clavicula_derecha"]["axial"]
        > organ_slices["columna_toracica_med"]["axial"]
        > organ_slices["vertebra_l1"]["axial"]
        > organ_slices["vertebra_l5"]["axial"]
        > organ_slices["sacro"]["axial"]
        > organ_slices["femur_derecho"]["axial"]
    ), f"[{case_id}:msk] Orientación Z inválida en tronco completo MSK"

    target_height = 1.18
    y_base = 0.06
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

    bone_spec_ids = {spec["id"] for spec in MSK_ORGAN_SPECS if spec["label"] <= 21}
    glb_path = assets_dir / "organs_msk.glb"
    glb_bytes = 0
    thin_structures = {
        "clavicula_derecha",
        "clavicula_izquierda",
        "costillas_derechas",
        "costillas_izquierdas",
        "escapula_derecha",
        "escapula_izquierda",
        "gluteo_menor_derecho",
        "gluteo_menor_izquierdo",
    }

    for boost in (0, 1, 2, 3, 4):
        nodes_data = []
        for spec in MSK_ORGAN_SPECS:
            eff_step = spec["step"] + (boost if spec["step"] >= 2 else (boost // 2))
            m_strides = mesh_strides_for_step(eff_step)
            m = build_mask(spec, m_strides)
            if spec["id"] in thin_structures:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:msk] Malla vacía para {spec['id']}")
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
        bone_raw_mask = ct_crop[:: bone_strides[0], :: bone_strides[1], :: bone_strides[2]] > 250
        seg_bones_mask = np.zeros_like(bone_raw_mask, dtype=bool)
        for spec in MSK_ORGAN_SPECS:
            if spec["id"] in bone_spec_ids:
                seg_bones_mask |= build_mask(spec, bone_strides)
        extra_bone_mask = bone_raw_mask & (~seg_bones_mask)
        if int(extra_bone_mask.sum()) < 200:
            extra_bone_mask = bone_raw_mask
        ref_mask = binary_fill_holes(binary_closing(extra_bone_mask, iterations=1))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.80, iso=0.40)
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
        print(f"[{case_id}:msk] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:msk] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    ct_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:msk] Volumen TAC: {ct_gz_path} ({ct_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:msk] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "region": "msk",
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
    write_msk_attribution(assets_dir / "ATTRIBUTION.md", case_id, meta, glb_bytes, ct_bytes, lbl_bytes)
    print(f"[{case_id}:msk] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Construir activos TAC musculoesquelético de tórax, abdomen y pelvis desde TotalSegmentator"
    )
    parser.add_argument("--case", default="s0004", help="ID del caso en MedOtter/totalsegmentator-organs")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/msk/<case>)")
    args = parser.parse_args()

    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "msk" / args.case)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_msk_case(args.case, out_dir)


if __name__ == "__main__":
    main()
