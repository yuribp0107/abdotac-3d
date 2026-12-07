#!/usr/bin/env python3
"""
Construye los activos reales de RM de columna lumbar (T2-SPACE) y mallas 3D para
AbdoTAC 3D (región `lumbar_mri` / pestaña `RM Lumbar`) a partir del dataset abierto
SPIDER (`MedOtter/SPIDER`, CC-BY-4.0).

Uso:
  /usr/bin/python3 scripts/build_mri_lumbar_assets.py --subject 5_t2_SPACE --case-id spider_5 --out-dir assets/lumbar_mri/spider_5
  /usr/bin/python3 scripts/build_mri_lumbar_assets.py --subject 22_t2_SPACE --case-id spider_22 --out-dir assets/lumbar_mri/spider_22

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
import tempfile
import zlib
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

SPIDER_BASE_URL = "https://huggingface.co/datasets/MedOtter/SPIDER/resolve/main"

MHA_DTYPES = {
    "MET_UCHAR": np.dtype("<u1"),
    "MET_CHAR": np.dtype("<i1"),
    "MET_USHORT": np.dtype("<u2"),
    "MET_SHORT": np.dtype("<i2"),
    "MET_UINT": np.dtype("<u4"),
    "MET_INT": np.dtype("<i4"),
    "MET_FLOAT": np.dtype("<f4"),
    "MET_DOUBLE": np.dtype("<f8"),
}

# 15 estructuras lumbares en SPIDER: vértebras (1..7 -> T11..L5), discos (201..207) y canal (100)
LUMBAR_MRI_SPECS = [
    {"label": 1, "id": "vertebra_t11", "raw": 7, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 2, "id": "vertebra_t12", "raw": 6, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 3, "id": "vertebra_l1", "raw": 5, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 4, "id": "vertebra_l2", "raw": 4, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 5, "id": "vertebra_l3", "raw": 3, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 6, "id": "vertebra_l4", "raw": 2, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 7, "id": "vertebra_l5", "raw": 1, "step": 2, "iso": 0.40, "sigma": 0.80},
    {"label": 8, "id": "disco_t11_t12", "raw": 207, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 9, "id": "disco_t12_l1", "raw": 206, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 10, "id": "disco_l1_l2", "raw": 205, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 11, "id": "disco_l2_l3", "raw": 204, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 12, "id": "disco_l3_l4", "raw": 203, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 13, "id": "disco_l4_l5", "raw": 202, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 14, "id": "disco_l5_s1", "raw": 201, "step": 1, "iso": 0.34, "sigma": 0.72},
    {"label": 15, "id": "canal_espinal", "raw": 100, "step": 2, "iso": 0.38, "sigma": 0.80},
]

# Orden de escritura: vértebras primero -> canal espinal -> discos finos al final
WRITE_ORDER_IDS = (
    "vertebra_t11",
    "vertebra_t12",
    "vertebra_l1",
    "vertebra_l2",
    "vertebra_l3",
    "vertebra_l4",
    "vertebra_l5",
    "canal_espinal",
    "disco_t11_t12",
    "disco_t12_l1",
    "disco_l1_l2",
    "disco_l2_l3",
    "disco_l3_l4",
    "disco_l4_l5",
    "disco_l5_s1",
)


def load_mha(path: Path) -> tuple[np.ndarray, tuple[float, float, float], dict[str, str]]:
    """
    Lee un archivo MetaImage (.mha) devolviendo (array_kji, spacing_ijk, header).
    """
    raw = path.read_bytes()
    hdr: dict[str, str] = {}
    pos = 0
    while True:
        nl = raw.index(b"\n", pos)
        line = raw[pos:nl].decode("ascii", errors="replace").strip()
        pos = nl + 1
        if "=" in line:
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip()
            hdr[k] = v
            if k == "ElementDataFile":
                break

    payload = raw[pos:]
    if hdr.get("CompressedData", "False") == "True":
        payload = zlib.decompress(payload)

    nx, ny, nz = (int(x) for x in hdr["DimSize"].split())
    sp = tuple(abs(float(x)) for x in hdr["ElementSpacing"].split()[:3])
    dtype = MHA_DTYPES[hdr["ElementType"]]
    if hdr.get("BinaryDataByteOrderMSB", "False") == "True":
        dtype = dtype.newbyteorder(">")

    arr_kji = np.frombuffer(payload, dtype=dtype, count=nx * ny * nz).reshape((nz, ny, nx)).copy()
    return arr_kji, (sp[0], sp[1], sp[2]), hdr


def reorient_mha_to_zyx(
    img_kji: np.ndarray,
    lbl_kji: np.ndarray,
    sp_ijk: tuple[float, float, float],
    hdr: dict[str, str],
) -> tuple[np.ndarray, np.ndarray, tuple[float, float, float]]:
    """
    Reorienta desde ejes brutos (k, j, i) del .mha a nuestro volumen canónico (Z=Inf->S, Y=A->P, X=D->I).
    En MetaImage/ITK, cada fila de TransformMatrix representa la dirección en LPS (+L, +P, +S) de
    cada eje de vóxel (i=0, j=1, k=2).
    """
    tm_vals = [float(x) for x in hdr.get("TransformMatrix", "1 0 0 0 1 0 0 0 1").split()]
    mat = np.array(tm_vals[:9], dtype=np.float64).reshape(3, 3)

    # En numpy arr_kji tiene eje 0=k (vox_axis=2), eje 1=j (vox_axis=1), eje 2=i (vox_axis=0)
    vox_to_np_axis = {0: 2, 1: 1, 2: 0}
    lps_target_to_src: dict[int, tuple[int, bool]] = {}
    for vox_axis in range(3):
        vec_lps = mat[vox_axis]
        lps_axis = int(np.argmax(np.abs(vec_lps)))
        flip = bool(vec_lps[lps_axis] < 0)
        lps_target_to_src[lps_axis] = (vox_axis, flip)

    if len(lps_target_to_src) != 3:
        raise RuntimeError(f"TransformMatrix degenerado en .mha: {tm_vals}")

    # Orden destino: (Z=S=lps_2, Y=P=lps_1, X=L=lps_0)
    z_src, z_flip = lps_target_to_src[2]
    y_src, y_flip = lps_target_to_src[1]
    x_src, x_flip = lps_target_to_src[0]

    perm = (vox_to_np_axis[z_src], vox_to_np_axis[y_src], vox_to_np_axis[x_src])
    img_zyx = np.transpose(img_kji, perm).copy()
    lbl_zyx = np.transpose(lbl_kji, perm).copy()

    if z_flip:
        img_zyx = img_zyx[::-1, :, :]
        lbl_zyx = lbl_zyx[::-1, :, :]
    if y_flip:
        img_zyx = img_zyx[:, ::-1, :]
        lbl_zyx = lbl_zyx[:, ::-1, :]
    if x_flip:
        img_zyx = img_zyx[:, :, ::-1]
        lbl_zyx = lbl_zyx[:, :, ::-1]

    sp_xyz = (float(sp_ijk[x_src]), float(sp_ijk[y_src]), float(sp_ijk[z_src]))

    # Verificación anatómica adicional: T11 (raw=7) > L5 (raw=1) en Z; canal (raw=100) > L3 (raw=3) en Y
    z_t11 = float(np.where(lbl_zyx == 7)[0].mean())
    z_l5 = float(np.where(lbl_zyx == 1)[0].mean())
    if z_t11 < z_l5:
        img_zyx = img_zyx[::-1, :, :]
        lbl_zyx = lbl_zyx[::-1, :, :]

    y_canal = float(np.where(lbl_zyx == 100)[1].mean())
    y_l3 = float(np.where(lbl_zyx == 3)[1].mean())
    if y_canal < y_l3:
        img_zyx = img_zyx[:, ::-1, :]
        lbl_zyx = lbl_zyx[:, ::-1, :]

    return img_zyx, lbl_zyx, sp_xyz


def write_lumbar_attribution(
    dest: Path,
    subject_id: str,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    vol_bytes: int,
    lbl_bytes: int,
) -> None:
    content = f"""# Atribución de Datos de RM Lumbar T2-SPACE

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/SPIDER](https://huggingface.co/datasets/MedOtter/SPIDER) (serie `{subject_id}` -> caso `{case_id}`, derivado de **SPIDER**, *van der Graaf et al., Scientific Data 2024*).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Lumbar
- `ct_volume.i16.gz`: Volumen RM T2-SPACE lumbar normalizado (`int16` little-endian `0..1200`, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {vol_bytes / 1024:.1f} KB).
- `label_volume.u8.gz`: Máscara anatómica de columna lumbar (`uint8`, etiquetas `0..15`: vértebras T11–L5, discos T11–S1 y canal espinal, {lbl_bytes / 1024:.1f} KB).
- `organs_lumbar_mri.glb`: Mallas 3D suavizadas de las 15 estructuras lumbares + silueta anatómica de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_lumbar_mri_case(subject_id: str, case_id: str, assets_dir: Path) -> dict:
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"spider_{subject_id}"

    img_path = download_if_needed(
        f"{SPIDER_BASE_URL}/images/images/{subject_id}.mha",
        cache_dir / f"{subject_id}_img.mha",
    )
    lbl_path = download_if_needed(
        f"{SPIDER_BASE_URL}/masks/masks/{subject_id}.mha",
        cache_dir / f"{subject_id}_msk.mha",
    )

    img_kji, sp_ijk, img_hdr = load_mha(img_path)
    lbl_kji, _, _ = load_mha(lbl_path)
    if img_kji.shape != lbl_kji.shape:
        raise RuntimeError(f"[{case_id}:lumbar_mri] Formas distintas: img={img_kji.shape} vs lbl={lbl_kji.shape}")

    img_zyx, lbl_zyx, sp_xyz = reorient_mha_to_zyx(img_kji, lbl_kji, sp_ijk, img_hdr)

    for spec in LUMBAR_MRI_SPECS:
        if not np.any(lbl_zyx == spec["raw"]):
            raise RuntimeError(f"[{case_id}:lumbar_mri] Falta etiqueta bruta {spec['raw']} ({spec['id']})")

    # Recorte alrededor de la columna lumbar conservando contexto retroperitoneal y posterior
    zs, ys, xs = np.where(lbl_zyx > 0)
    pad_z, pad_y, pad_x = 14, 75, 18
    z_lo = max(0, int(zs.min()) - pad_z)
    z_hi = min(img_zyx.shape[0], int(zs.max()) + pad_z + 1)
    y_lo = max(0, int(ys.min()) - pad_y)
    y_hi = min(img_zyx.shape[1], int(ys.max()) + pad_y + 1)
    x_lo = max(0, int(xs.min()) - pad_x)
    x_hi = min(img_zyx.shape[2], int(xs.max()) + pad_x + 1)

    img_crop = img_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi].astype(np.float32)
    lbl_crop = lbl_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]

    # Normalización robusta de señal RM T2 a [0..1200] en int16 + compresión sin pérdida visual
    pos_vals = img_crop[img_crop > 0]
    p995 = float(np.percentile(pos_vals, 99.5)) if pos_vals.size > 0 else 1.0
    scale_t2 = 1000.0 / max(p995, 1e-4)
    vol_i16 = np.clip(np.rint(img_crop * scale_t2), 0, 1200).astype(np.int32)
    vol_i16[vol_i16 <= 16] = 0
    vol_i16 = np.clip(((vol_i16 + 2) // 4) * 4, 0, 1200).astype("<i2")

    # Downsampling isotrópico ~0.94mm x 0.94mm x 0.90mm
    ds_z, ds_y, ds_x = 2, 2, 1
    ct_ds = vol_i16[::ds_z, ::ds_y, ::ds_x]
    nz, ny, nx = ct_ds.shape
    spacing_mm = [
        round(sp_xyz[0] * ds_x, 3),
        round(sp_xyz[1] * ds_y, 3),
        round(sp_xyz[2] * ds_z, 3),
    ]
    print(
        f"[{case_id}:lumbar_mri] Crop=({x_hi-x_lo},{y_hi-y_lo},{z_hi-z_lo}) "
        f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm} p99.5={p995:.1f}"
    )

    spec_by_id = {s["id"]: s for s in LUMBAR_MRI_SPECS}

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
    for spec in LUMBAR_MRI_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:lumbar_mri] Etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    assert (
        organ_slices["vertebra_t11"]["axial"]
        > organ_slices["vertebra_l1"]["axial"]
        > organ_slices["vertebra_l3"]["axial"]
        > organ_slices["vertebra_l5"]["axial"]
        > organ_slices["disco_l5_s1"]["axial"]
    ), f"[{case_id}:lumbar_mri] Orientación Z inválida en columna lumbar"
    assert organ_slices["canal_espinal"]["coronal"] > organ_slices["vertebra_l3"]["coronal"], (
        f"[{case_id}:lumbar_mri] Orientación Y inválida: canal={organ_slices['canal_espinal']['coronal']} vs L3={organ_slices['vertebra_l3']['coronal']}"
    )

    target_height = 1.02
    y_base = 0.12
    sx_mm, sy_mm, sz_mm = spacing_mm
    phys_height_mm = max((nz - 1) * sz_mm, 1e-6)
    scale_m_per_mm = target_height / phys_height_mm
    half_wx = ((nx - 1) * 0.5) * sx_mm * scale_m_per_mm
    half_wz = ((ny - 1) * 0.5) * sy_mm * scale_m_per_mm
    world_bounds = {
        "min": [round(-half_wx, 5), round(y_base, 5), round(-half_wz, 5)],
        "max": [round(half_wx, 5), round(y_base + target_height, 5), round(half_wz, 5)],
    }

    thin_ids = {s["id"] for s in LUMBAR_MRI_SPECS if s["id"].startswith("disco_")}
    glb_path = assets_dir / "organs_lumbar_mri.glb"
    glb_bytes = 0
    for boost in (0, 1, 2):
        nodes_data = []
        for spec in LUMBAR_MRI_SPECS:
            base_s = spec["step"]
            eff_zy = base_s * 2 + (boost if base_s >= 2 else boost // 2)
            eff_x = max(1, (base_s + boost) // 2 if base_s == 1 else (base_s + boost) // 2)
            m_strides = (eff_zy, eff_zy, max(1, eff_x))
            m = build_mask(spec, m_strides)
            if spec["id"] in thin_ids:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:lumbar_mri] Malla vacía para {spec['id']}")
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

        # Silueta anatómica de referencia (tejido lumbar y estructuras extra no catalogadas)
        ref_zy = 6 + boost * 2
        ref_x = 2 + boost
        ref_strides = (ref_zy, ref_zy, ref_x)
        ref_thresh = max(12.0, 0.08 * p995)
        ref_sub = (img_crop[::ref_zy, ::ref_zy, ::ref_x] > ref_thresh) | (
            lbl_crop[::ref_zy, ::ref_zy, ::ref_x] > 0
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
        print(f"[{case_id}:lumbar_mri] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.9 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:lumbar_mri] GLB supera 3 MB: {glb_bytes}")

    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"
    with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
        f.write(ct_ds.tobytes(order="C"))
    with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
        f.write(label_ds.tobytes(order="C"))

    vol_bytes = ct_gz_path.stat().st_size
    lbl_bytes = lbl_gz_path.stat().st_size
    print(f"[{case_id}:lumbar_mri] Volumen RM:  {ct_gz_path} ({vol_bytes / (1024 * 1024):.3f} MB)")
    print(f"[{case_id}:lumbar_mri] Etiquetas:   {lbl_gz_path} ({lbl_bytes / 1024:.1f} KB)")

    meta = {
        "caseId": case_id,
        "subjectId": subject_id,
        "region": "lumbar_mri",
        "modality": "MRI-T2-SPACE",
        "source": "SPIDER Dataset (CC-BY-4.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_lumbar_attribution(assets_dir / "ATTRIBUTION.md", subject_id, case_id, meta, glb_bytes, vol_bytes, lbl_bytes)
    print(f"[{case_id}:lumbar_mri] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Construir activos RM lumbar T2-SPACE desde MedOtter/SPIDER")
    parser.add_argument("--subject", default="5_t2_SPACE", help="Serie en MedOtter/SPIDER (5_t2_SPACE, 22_t2_SPACE, ...)")
    parser.add_argument("--case-id", default="", help="ID de caso en la app (por defecto spider_<num>)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/lumbar_mri/<case-id>)")
    args = parser.parse_args()

    case_id = args.case_id or f"spider_{args.subject.split('_')[0]}"
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "lumbar_mri" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_lumbar_mri_case(args.subject, case_id, out_dir)


if __name__ == "__main__":
    main()
