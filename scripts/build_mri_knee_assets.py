#!/usr/bin/env python3
"""
Construye los activos reales de RM 3D articular de rodilla y mallas 3D para
AbdoTAC 3D (región `knee_mri` / pestaña `RM -> Rodilla`) a partir del repositorio abierto
Open Knee(s) (Cleveland Clinic / NIH, CC-BY-4.0: doi:10.18735/b0zv-n395).

Uso:
  /usr/bin/python3 scripts/build_mri_knee_assets.py --specimen oks003 --case-id oks003 --out-dir assets/knee_mri/oks003
  /usr/bin/python3 scripts/build_mri_knee_assets.py --specimen oks008 --case-id oks008 --out-dir assets/knee_mri/oks008

Usa únicamente la biblioteca estándar de Python + numpy + scipy.
"""

from __future__ import annotations

import argparse
import gzip
import http.cookiejar
import json
import os
import re
import shutil
import struct
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from scipy.ndimage import (
    affine_transform,
    binary_closing,
    binary_dilation,
    binary_fill_holes,
    label as cc_label,
    zoom,
)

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

OPENKNEE_SPECIMENS = {
    "oks003": {
        "side": "left",
        "demographics": "Mujer, 25 años, rodilla izquierda",
        "mrg_url": "http://archive.simtk.org/oks/MRI/oks003/1.3.12.2.1107.5.2.19.45406.2014120210113013368841431.0.0.0.nii",
    },
    "oks008": {
        "side": "right",
        "demographics": "Hombre, 40 años, rodilla derecha",
        "mrg_url": "http://archive.simtk.org/oks/MRI/oks008/1.3.12.2.1107.5.2.19.45406.2015060311163837990581829.0.0.0.nii",
    },
}

# 16 estructuras anatómicas articulares de la rodilla en Open Knee(s)
KNEE_MRI_SPECS = [
    {"label": 1, "id": "femur_distal", "code": "FMB", "step": 2, "iso": 0.42, "sigma": 0.78},
    {"label": 2, "id": "tibia_proximal", "code": "TBB", "step": 2, "iso": 0.42, "sigma": 0.78},
    {"label": 3, "id": "rotula", "code": "PTB", "step": 2, "iso": 0.42, "sigma": 0.75},
    {"label": 4, "id": "perone_proximal", "code": "FBB", "step": 2, "iso": 0.42, "sigma": 0.75},
    {"label": 5, "id": "cartilago_femoral", "code": "FMC", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 6, "id": "cartilago_tibial_medial", "code": "TBC-M", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 7, "id": "cartilago_tibial_lateral", "code": "TBC-L", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 8, "id": "cartilago_rotuliano", "code": "PTC", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 9, "id": "menisco_medial", "code": "MNS-M", "step": 1, "iso": 0.35, "sigma": 0.70},
    {"label": 10, "id": "menisco_lateral", "code": "MNS-L", "step": 1, "iso": 0.35, "sigma": 0.70},
    {"label": 11, "id": "ligamento_cruzado_anterior", "code": "ACL", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 12, "id": "ligamento_cruzado_posterior", "code": "PCL", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 13, "id": "ligamento_colateral_medial", "code": "MCL", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 14, "id": "ligamento_colateral_lateral", "code": "LCL", "step": 1, "iso": 0.34, "sigma": 0.68},
    {"label": 15, "id": "tendon_rotuliano", "code": "PTL", "step": 1, "iso": 0.36, "sigma": 0.70},
    {"label": 16, "id": "tendon_cuadriceps", "code": "QAT", "step": 1, "iso": 0.36, "sigma": 0.70},
]

# Orden de composición: huesos primero -> tendones -> colaterales -> cartílagos -> meniscos -> cruzados
COMPOSITING_ORDER = (
    "femur_distal",
    "tibia_proximal",
    "rotula",
    "perone_proximal",
    "tendon_rotuliano",
    "tendon_cuadriceps",
    "ligamento_colateral_medial",
    "ligamento_colateral_lateral",
    "cartilago_femoral",
    "cartilago_tibial_medial",
    "cartilago_tibial_lateral",
    "cartilago_rotuliano",
    "menisco_medial",
    "menisco_lateral",
    "ligamento_cruzado_anterior",
    "ligamento_cruzado_posterior",
)

THIN_OR_SOFT_IDS = {
    s["id"] for s in KNEE_MRI_SPECS if s["label"] >= 5
}


class SimTKDatashareClient:
    """Cliente público para descargar máscaras NIfTI de Open Knee(s) (studyid=32, CC-BY-4.0)."""

    def __init__(self) -> None:
        self.cj = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
        self.opener.addheaders = [("User-Agent", "Mozilla/5.0 (compatible; AbdoTAC3D/1.0)")]
        self.qs = self._init_session()

    def _fetch(self, url: str, data: bytes | None = None) -> bytes:
        with self.opener.open(url, data=data, timeout=60) as resp:
            return resp.read()

    def _init_session(self) -> str:
        post_data = urllib.parse.urlencode({"id": "485", "pluginname": "datashare", "studyid": "32"}).encode()
        view_html = self._fetch("https://simtk.org/plugins/datashare/view.php", data=post_data).decode(
            "utf-8", errors="ignore"
        )
        m = re.search(r"https://datashare\.simtk\.org[^\"' ]+", view_html)
        if not m:
            raise RuntimeError("No se pudo obtener la URL del visor SimTK Datashare para Open Knee(s).")
        self._fetch(m.group(0))
        browse_url = (
            "https://datashare.simtk.org/apps/browse/"
            "?studyid=32&groupid=485&perm=1&download=1&templateid=1&userid=&email=&pathSelected="
        )
        browse_html = self._fetch(browse_url).decode("utf-8", errors="ignore")
        m2 = re.search(r"url:\s*'\.\./import/php/connector\.mobilizeds\.readonly\.php\?'(.*?),\s*\n", browse_html, re.S)
        if not m2:
            raise RuntimeError("No se encontró el endpoint elFinder de SimTK Datashare.")
        return "".join(re.findall(r"'([^']+)'", m2.group(1)))

    def elf_open(self, target: str | None = None) -> dict:
        u = f"https://datashare.simtk.org/apps/import/php/connector.mobilizeds.readonly.php?{self.qs}&cmd=open"
        u += f"&target={urllib.parse.quote(target)}" if target else "&init=1&tree=1"
        return json.loads(self._fetch(u).decode("utf-8", errors="ignore"))

    def download_file(self, target: str, dest: Path) -> Path:
        if dest.exists() and dest.stat().st_size > 0:
            return dest
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + ".part")
        u = (
            f"https://datashare.simtk.org/apps/import/php/connector.mobilizeds.readonly.php"
            f"?{self.qs}&cmd=file&target={urllib.parse.quote(target)}&download=1"
        )
        with self.opener.open(u, timeout=180) as resp, open(tmp, "wb") as f:
            shutil.copyfileobj(resp, f, length=1024 * 1024)
        tmp.replace(dest)
        return dest


def parse_version_suffix(filename: str) -> int:
    stem = filename[:-7] if filename.endswith(".nii.gz") else Path(filename).stem
    last = stem.split("_")[-1]
    return int(last) if last.isdigit() else 0


def resolve_specimen_files(specimen: str, cache_dir: Path) -> tuple[Path, dict[str, Path]]:
    spec_cfg = OPENKNEE_SPECIMENS[specimen]
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Reutiliza la descarga previa de /tmp/oks_probe si ya existe
    mrg_dest = cache_dir / f"{specimen}_MRG.nii"
    probe_mrg = Path("/tmp/oks_probe") / f"{specimen}_MRG.nii"
    if not mrg_dest.exists() and probe_mrg.exists() and probe_mrg.stat().st_size > 10_000_000:
        shutil.copy2(probe_mrg, mrg_dest)
    download_if_needed(spec_cfg["mrg_url"], mrg_dest)

    # Si ya están todas las 16 máscaras en caché local, evita reconsultar SimTK
    codes = {s["code"] for s in KNEE_MRI_SPECS}
    existing = {}
    for code in codes:
        p = cache_dir / f"{specimen}_{code}.nii"
        if p.exists() and p.stat().st_size > 0:
            existing[code] = p
    if len(existing) == len(codes):
        return mrg_dest, existing

    client = SimTKDatashareClient()
    root_items = client.elf_open().get("files", [])
    sp_item = next((f for f in root_items if f.get("name") == specimen), None)
    if not sp_item:
        raise RuntimeError(f"Espécimen {specimen} no encontrado en SimTK OKS_models.")
    sp_children = client.elf_open(sp_item["hash"]).get("files", [])
    seg_dir = next((c for c in sp_children if c.get("name", "").lower() == "segmentation"), None)
    if not seg_dir:
        raise RuntimeError(f"Carpeta segmentation no encontrada para {specimen}.")
    seg_files = client.elf_open(seg_dir["hash"]).get("files", [])

    candidates: dict[str, tuple[int, dict]] = {}
    for item in seg_files:
        name = item.get("name", "")
        if not name.endswith((".nii", ".nii.gz")):
            continue
        stem = name[:-7] if name.endswith(".nii.gz") else name[:-4]
        tokens = stem.split("_")
        # Excluir marcadores de registro (FMR-*, PTR-*, TBR-*) y quedarse con el código exacto
        if any(t.startswith(("FMR-", "PTR-", "TBR-")) for t in tokens):
            continue
        matched_code = next((c for c in codes if c in tokens), None)
        if not matched_code:
            continue
        ver = parse_version_suffix(name)
        prev = candidates.get(matched_code)
        if prev is None or ver > prev[0]:
            candidates[matched_code] = (ver, item)

    missing = sorted(codes - set(candidates.keys()))
    if missing:
        raise RuntimeError(f"[{specimen}:knee_mri] Faltan máscaras en Open Knee(s): {missing}")

    resolved: dict[str, Path] = {}
    for code, (_, item) in sorted(candidates.items()):
        dest = cache_dir / f"{specimen}_{code}.nii"
        print(f"[{specimen}:knee_mri] Descargando máscara {code} ({item['name']})...")
        client.download_file(item["hash"], dest)
        resolved[code] = dest
    return mrg_dest, resolved


def load_nifti(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """
    Carga un archivo NIfTI-1 (.nii o .nii.gz) devolviendo (array_ijk, A_vox_to_ras_4x4).
    """
    if path.suffix == ".gz":
        with gzip.open(path, "rb") as f:
            raw = f.read()
    else:
        raw = path.read_bytes()

    sizeof_hdr = struct.unpack_from("<i", raw, 0)[0]
    if sizeof_hdr != 348:
        raise RuntimeError(f"Cabecera NIfTI inválida en {path}: sizeof_hdr={sizeof_hdr}")

    dims = struct.unpack_from("<8h", raw, 40)
    nx, ny, nz = int(dims[1]), int(dims[2]), int(dims[3])
    datatype = struct.unpack_from("<h", raw, 70)[0]
    pixdim = struct.unpack_from("<8f", raw, 76)
    vox_offset = int(struct.unpack_from("<f", raw, 108)[0])
    scl_slope, scl_inter = struct.unpack_from("<2f", raw, 112)
    qform_code, sform_code = struct.unpack_from("<2h", raw, 252)
    qb, qc, qd, qx, qy, qz = struct.unpack_from("<6f", raw, 256)
    srow = [struct.unpack_from("<4f", raw, 280 + 16 * r) for r in range(3)]

    dtype_map = {
        2: np.dtype("<u1"),
        4: np.dtype("<i2"),
        8: np.dtype("<i4"),
        16: np.dtype("<f4"),
        64: np.dtype("<f8"),
        256: np.dtype("<i1"),
        512: np.dtype("<u2"),
    }
    if datatype not in dtype_map:
        raise RuntimeError(f"Datatype NIfTI no soportado en {path}: {datatype}")
    np_dt = dtype_map[datatype]
    n_vox = nx * ny * nz
    arr = np.frombuffer(raw, dtype=np_dt, count=n_vox, offset=vox_offset).reshape((nx, ny, nz), order="F")
    arr = arr.copy()

    if np.isfinite(scl_slope) and scl_slope not in (0.0, 1.0):
        arr = arr.astype(np.float32) * float(scl_slope) + (float(scl_inter) if np.isfinite(scl_inter) else 0.0)
    elif np.isfinite(scl_inter) and scl_inter != 0.0:
        arr = arr.astype(np.float32) + float(scl_inter)

    if sform_code > 0 and any(abs(v) > 1e-6 for r in srow for v in r[:3]):
        A = np.eye(4, dtype=np.float64)
        A[:3, :] = np.array(srow, dtype=np.float64)
    elif qform_code > 0:
        qfac = -1.0 if pixdim[0] < 0 else 1.0
        a = float(np.sqrt(max(0.0, 1.0 - (qb * qb + qc * qc + qd * qd))))
        R = np.array(
            [
                [a * a + qb * qb - qc * qc - qd * qd, 2 * (qb * qc - qd * a), 2 * (qb * qd + qc * a)],
                [2 * (qb * qc + qd * a), a * a + qc * qc - qb * qb - qd * qd, 2 * (qc * qd - qb * a)],
                [2 * (qb * qd - qc * a), 2 * (qc * qd + qb * a), a * a + qd * qd - qb * qb - qc * qc],
            ],
            dtype=np.float64,
        )
        scales = np.array([abs(pixdim[1]), abs(pixdim[2]), abs(pixdim[3]) * qfac], dtype=np.float64)
        A = np.eye(4, dtype=np.float64)
        A[:3, :3] = R * scales[None, :]
        A[:3, 3] = [qx, qy, qz]
    else:
        raise RuntimeError(f"Sin qform ni sform válido en {path}")

    return arr, A


def reorient_master_to_zyx(arr_ijk: np.ndarray, A_m: np.ndarray) -> tuple[np.ndarray, np.ndarray, tuple[float, float, float]]:
    """
    Reorienta el volumen maestro (i, j, k) hacia espacio canónico (Z=S, Y=P, X=L)
    y construye la transformación exacta A_zyx_to_ras (4x4).
    """
    R_lps = np.diag([-1.0, -1.0, 1.0]) @ A_m[:3, :3]
    lps_map: dict[int, tuple[int, bool]] = {}
    for lps_ax in range(3):
        src_ax = int(np.argmax(np.abs(R_lps[lps_ax])))
        flip = bool(R_lps[lps_ax, src_ax] < 0)
        lps_map[lps_ax] = (src_ax, flip)

    if len({v[0] for v in lps_map.values()}) != 3:
        raise RuntimeError(f"Matriz afín degenerada en MRG maestro: {A_m[:3, :3]}")

    # Orden canónico: eje 0 = Z (+S = lps 2), eje 1 = Y (+P = lps 1), eje 2 = X (+L = lps 0)
    z_src, z_flip = lps_map[2]
    y_src, y_flip = lps_map[1]
    x_src, x_flip = lps_map[0]

    dims = arr_ijk.shape
    arr_zyx = np.transpose(arr_ijk, (z_src, y_src, x_src)).copy()
    if z_flip:
        arr_zyx = arr_zyx[::-1, :, :]
    if y_flip:
        arr_zyx = arr_zyx[:, ::-1, :]
    if x_flip:
        arr_zyx = arr_zyx[:, :, ::-1]

    T = np.zeros((4, 4), dtype=np.float64)
    T[3, 3] = 1.0
    for out_ax, (src_ax, flip) in enumerate(((z_src, z_flip), (y_src, y_flip), (x_src, x_flip))):
        if flip:
            T[src_ax, out_ax] = -1.0
            T[src_ax, 3] = float(dims[src_ax] - 1)
        else:
            T[src_ax, out_ax] = 1.0

    A_zyx = A_m @ T
    sp_zyx = (
        float(np.linalg.norm(A_zyx[:3, 2])),
        float(np.linalg.norm(A_zyx[:3, 1])),
        float(np.linalg.norm(A_zyx[:3, 0])),
    )  # (sx, sy, sz)

    # Verificar dirección canónica en RAS: Z (+S), Y (-A = +P), X (-R = +L)
    assert A_zyx[2, 0] > 0, f"Eje Z no apunta a Superior (+S): {A_zyx[:3, 0]}"
    assert A_zyx[1, 1] < 0, f"Eje Y no apunta a Posterior (-A): {A_zyx[:3, 1]}"
    assert A_zyx[0, 2] < 0, f"Eje X no apunta a Izquierda (-R): {A_zyx[:3, 2]}"
    return arr_zyx, A_zyx, sp_zyx


def resample_mask_to_master_zyx(
    mask_path: Path,
    master_shape_zyx: tuple[int, int, int],
    A_master_zyx: np.ndarray,
    A_master_inv: np.ndarray,
) -> tuple[tuple[int, int, int, int, int, int], np.ndarray]:
    """
    Mapea la máscara NIfTI al sub-bloque exacto de master_zyx usando sus afines RAS.
    """
    mask_ijk, A_mask = load_nifti(mask_path)
    nz_m, ny_m, nx_m = master_shape_zyx

    # Recortar primero los índices no nulos dentro de mask_ijk para acotar aún más el sub-bloque
    nz_pts = np.argwhere(mask_ijk > 0)
    if nz_pts.size == 0:
        raise RuntimeError(f"Máscara vacía en {mask_path}")
    i_mn, j_mn, k_mn = nz_pts.min(axis=0)
    i_mx, j_mx, k_mx = nz_pts.max(axis=0)
    corners = np.array(
        [
            [i, j, k, 1.0]
            for i in (max(0, i_mn - 1), min(mask_ijk.shape[0] - 1, i_mx + 1))
            for j in (max(0, j_mn - 1), min(mask_ijk.shape[1] - 1, j_mx + 1))
            for k in (max(0, k_mn - 1), min(mask_ijk.shape[2] - 1, k_mx + 1))
        ],
        dtype=np.float64,
    )
    pts_zyx = (A_master_inv @ A_mask @ corners.T)[:3, :].T
    z0 = max(0, int(np.floor(pts_zyx[:, 0].min())) - 2)
    z1 = min(nz_m, int(np.ceil(pts_zyx[:, 0].max())) + 3)
    y0 = max(0, int(np.floor(pts_zyx[:, 1].min())) - 2)
    y1 = min(ny_m, int(np.ceil(pts_zyx[:, 1].max())) + 3)
    x0 = max(0, int(np.floor(pts_zyx[:, 2].min())) - 2)
    x1 = min(nx_m, int(np.ceil(pts_zyx[:, 2].max())) + 3)
    if z1 <= z0 or y1 <= y0 or x1 <= x0:
        raise RuntimeError(f"Sin solapamiento en espacio RAS para {mask_path}")

    M = np.linalg.inv(A_mask) @ A_master_zyx
    mat = M[:3, :3]
    offset = mat @ np.array([z0, y0, x0], dtype=np.float64) + M[:3, 3]
    sub = (
        affine_transform(
            (mask_ijk > 0).astype(np.float32),
            mat,
            offset=offset,
            output_shape=(z1 - z0, y1 - y0, x1 - x0),
            order=1,
            mode="constant",
            cval=0.0,
        )
        >= 0.5
    )
    return (z0, z1, y0, y1, x0, x1), sub


def build_body_envelope(mri_raw_ds: np.ndarray, label_ds: np.ndarray) -> np.ndarray:
    """
    Construye una envolvente morfológica del contorno de la rodilla para limpiar aire exterior
    manteniendo intactos corticales óseas, meniscos y ligamentos oscuros intraarticulares.
    """
    nz, ny, nx = mri_raw_ds.shape
    pos = mri_raw_ds[mri_raw_ds > 0]
    thresh = max(18.0, float(np.percentile(pos, 55.0)) * 0.45) if pos.size > 0 else 20.0
    raw_fg = (mri_raw_ds > thresh) | (label_ds > 0)
    closed = binary_closing(raw_fg, iterations=2)
    comp_map, n_comp = cc_label(closed)
    if n_comp > 0:
        counts = np.bincount(comp_map.ravel())
        counts[0] = 0
        main_label = int(np.argmax(counts))
        body = comp_map == main_label
    else:
        body = closed

    for z in range(nz):
        if np.any(body[z]):
            body[z] = binary_fill_holes(body[z])
    for x in range(nx):
        if np.any(body[:, :, x]):
            body[:, :, x] = binary_fill_holes(body[:, :, x])
    body = binary_dilation(body, iterations=3)
    return body | (label_ds > 0)


def write_knee_attribution(
    dest: Path,
    specimen: str,
    side: str,
    demographics: str,
    case_id: str,
    meta: dict,
    glb_bytes: int,
    vol_bytes: int,
    lbl_bytes: int,
) -> None:
    side_es = "izquierda" if side == "left" else "derecha"
    content = f"""# Atribución de Datos de RM 3D Articular de Rodilla

## Fuente de Imagen y Segmentación
- **Dataset:** [Open Knee(s)](https://simtk.org/projects/openknee) (espécimen `{specimen}`, rodilla {side_es}, {demographics} -> caso `{case_id}`).
- **Publicaciones de referencia:** Chokhandre S et al., *Data Brief* 2021 (`10.1016/j.dib.2021.106824`) y *Ann Biomed Eng* 2023 (`10.1007/s10439-022-03074-0`), DOIs `10.18735/b0zv-n395` / `10.18735/4e78-1311`.
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Rodilla
- `ct_volume.i16.gz`: Volumen RM 3D isotrópico (`int16` little-endian `0..1200`, `[Z, Y, X] = [{meta['dims'][2]}, {meta['dims'][1]}, {meta['dims'][0]}]`, {vol_bytes / (1024 * 1024):.2f} MB).
- `label_volume.u8.gz`: Máscara articular multiparte (`uint8`, etiquetas `0..16`: huesos, cartílagos articulares, meniscos, ligamentos cruzados/colaterales y tendones, {lbl_bytes / 1024:.1f} KB).
- `organs_knee_mri.glb`: Mallas 3D suavizadas de las 16 estructuras articulares + envolvente anatómica de referencia ({glb_bytes / (1024 * 1024):.2f} MB).
"""
    dest.write_text(content, encoding="utf-8")


def build_knee_mri_case(specimen: str, case_id: str, assets_dir: Path) -> dict:
    if specimen not in OPENKNEE_SPECIMENS:
        raise RuntimeError(f"Espécimen no configurado: {specimen}")

    spec_cfg = OPENKNEE_SPECIMENS[specimen]
    side = spec_cfg["side"]
    assets_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(tempfile.gettempdir()) / f"openknee_cache_{specimen}"

    mrg_path, mask_paths = resolve_specimen_files(specimen, cache_dir)
    mrg_ijk, A_m = load_nifti(mrg_path)
    img_zyx, A_zyx, sp_xyz = reorient_master_to_zyx(mrg_ijk, A_m)
    A_zyx_inv = np.linalg.inv(A_zyx)

    label_full = np.zeros(img_zyx.shape, dtype=np.uint8)
    spec_by_id = {s["id"]: s for s in KNEE_MRI_SPECS}
    for oid in COMPOSITING_ORDER:
        spec = spec_by_id[oid]
        (z0, z1, y0, y1, x0, x1), sub_mask = resample_mask_to_master_zyx(
            mask_paths[spec["code"]], img_zyx.shape, A_zyx, A_zyx_inv
        )
        voxels_hr = int(sub_mask.sum())
        if voxels_hr <= 0:
            raise RuntimeError(f"[{case_id}:knee_mri] Máscara vacía tras remuestreo RAS: {oid}")
        label_full[z0:z1, y0:y1, x0:x1][sub_mask] = spec["label"]

    # Recorte anatómico ajustado alrededor de todas las estructuras segmentadas
    zs, ys, xs = np.where(label_full > 0)
    pad_z, pad_y, pad_x = 24, 28, 28
    z_lo = max(0, int(zs.min()) - pad_z)
    z_hi = min(img_zyx.shape[0], int(zs.max()) + pad_z + 1)
    y_lo = max(0, int(ys.min()) - pad_y)
    y_hi = min(img_zyx.shape[1], int(ys.max()) + pad_y + 1)
    x_lo = max(0, int(xs.min()) - pad_x)
    x_hi = min(img_zyx.shape[2], int(xs.max()) + pad_x + 1)

    img_crop = img_zyx[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi].astype(np.float32)
    lbl_crop = label_full[z_lo:z_hi, y_lo:y_hi, x_lo:x_hi]

    # Remuestreo isotrópico a 0.80 mm (o 0.85 mm si i16.gz superara 7 MB)
    ct_ds = None
    label_ds = None
    body_mask = None
    spacing_mm = [0.8, 0.8, 0.8]
    p995 = 1.0
    vol_bytes = 0
    lbl_bytes = 0
    ct_gz_path = assets_dir / "ct_volume.i16.gz"
    lbl_gz_path = assets_dir / "label_volume.u8.gz"

    for target_sp in (0.80, 0.85):
        factors = (sp_xyz[2] / target_sp, sp_xyz[1] / target_sp, sp_xyz[0] / target_sp)
        img_ds = zoom(img_crop, factors, order=1, mode="nearest")
        lbl_ds_cand = zoom(lbl_crop, factors, order=0, mode="nearest").astype(np.uint8)
        nz, ny, nx = img_ds.shape
        spacing_mm = [
            round((img_crop.shape[2] * sp_xyz[0]) / nx, 3),
            round((img_crop.shape[1] * sp_xyz[1]) / ny, 3),
            round((img_crop.shape[0] * sp_xyz[2]) / nz, 3),
        ]

        body = build_body_envelope(img_ds, lbl_ds_cand)
        fg_vals = img_ds[body & (img_ds > 0)]
        p995 = float(np.percentile(fg_vals, 99.5)) if fg_vals.size > 0 else 1.0
        scale_t1 = 1050.0 / max(p995, 1e-4)
        vol_i16 = np.clip(np.rint(img_ds * scale_t1), 0, 1200).astype(np.int32)
        vol_i16[~body] = 0
        vol_i16[vol_i16 <= 12] = 0
        vol_i16 = np.clip(((vol_i16 + 2) // 4) * 4, 0, 1200).astype("<i2")

        with gzip.open(ct_gz_path, "wb", compresslevel=9) as f:
            f.write(vol_i16.tobytes(order="C"))
        with gzip.open(lbl_gz_path, "wb", compresslevel=9) as f:
            f.write(lbl_ds_cand.tobytes(order="C"))

        vol_bytes = ct_gz_path.stat().st_size
        lbl_bytes = lbl_gz_path.stat().st_size
        ct_ds = vol_i16
        label_ds = lbl_ds_cand
        body_mask = body
        print(
            f"[{case_id}:knee_mri] target={target_sp:.2f}mm Crop=({x_hi-x_lo},{y_hi-y_lo},{z_hi-z_lo}) "
            f"dims=[{nx}, {ny}, {nz}] spacing={spacing_mm} p99.5={p995:.1f} i16.gz={vol_bytes/(1024*1024):.2f}MB"
        )
        if vol_bytes <= int(6.8 * 1024 * 1024):
            break

    assert ct_ds is not None and label_ds is not None and body_mask is not None
    nz, ny, nx = ct_ds.shape
    if ct_ds.min() != 0 or ct_ds.max() < 1000:
        raise RuntimeError(f"[{case_id}:knee_mri] Rango inesperado tras normalización: [{ct_ds.min()}, {ct_ds.max()}]")

    organ_slices = {}
    label_to_id = {}
    for spec in KNEE_MRI_SPECS:
        lbl_idx = spec["label"]
        oid = spec["id"]
        m = label_ds == lbl_idx
        voxels = int(m.sum())
        if voxels <= 0:
            raise RuntimeError(f"[{case_id}:knee_mri] Etiqueta {lbl_idx} ({oid}) quedó con 0 vóxeles.")
        zs_o = np.where(m.any(axis=(1, 2)))[0]
        organ_slices[oid] = {
            "axial": best_slice_index(m, 0),
            "coronal": best_slice_index(m, 1),
            "sagittal": best_slice_index(m, 2),
            "axialRange": [int(zs_o.min()), int(zs_o.max())],
            "voxels": voxels,
        }
        label_to_id[str(lbl_idx)] = oid

    # Verificación anatómica estricta en Z (Superior > Inferior) y Y (Posterior > Anterior)
    assert (
        organ_slices["tendon_cuadriceps"]["axial"]
        > organ_slices["femur_distal"]["axial"]
        > organ_slices["menisco_medial"]["axial"]
        > organ_slices["tibia_proximal"]["axial"]
        > organ_slices["perone_proximal"]["axial"]
    ), f"[{case_id}:knee_mri] Orientación Z inválida en eje femoral/tibial"
    assert (
        organ_slices["tendon_cuadriceps"]["axial"]
        > organ_slices["rotula"]["axial"]
        > organ_slices["tendon_rotuliano"]["axial"]
    ), f"[{case_id}:knee_mri] Orientación Z inválida en aparato extensor"
    assert (
        organ_slices["femur_distal"]["axial"]
        > organ_slices["cartilago_femoral"]["axial"]
        > organ_slices["cartilago_tibial_medial"]["axial"]
        > organ_slices["tibia_proximal"]["axial"]
    ), f"[{case_id}:knee_mri] Orientación Z inválida en cartílagos articulares"
    assert (
        organ_slices["rotula"]["coronal"]
        < organ_slices["cartilago_rotuliano"]["coronal"]
        < organ_slices["femur_distal"]["coronal"]
    ), f"[{case_id}:knee_mri] Orientación Y inválida rótula -> fémur"
    assert (
        organ_slices["tendon_rotuliano"]["coronal"]
        < organ_slices["ligamento_cruzado_anterior"]["coronal"]
        and organ_slices["tendon_rotuliano"]["coronal"]
        < organ_slices["ligamento_cruzado_posterior"]["coronal"]
    ), f"[{case_id}:knee_mri] Orientación Y inválida aparato extensor -> ligamentos cruzados"
    mean_y_lca = float(np.where(label_ds == 11)[1].mean())
    mean_y_lcp = float(np.where(label_ds == 12)[1].mean())
    assert mean_y_lca < mean_y_lcp, f"[{case_id}:knee_mri] Centroide Y inválido: LCA={mean_y_lca:.1f} vs LCP={mean_y_lcp:.1f}"

    # Verificación lateralidad anatómica X (+L = mayor índice sagital en nuestro sistema LPS)
    if side == "left":
        assert (
            organ_slices["menisco_medial"]["sagittal"] < organ_slices["menisco_lateral"]["sagittal"]
            and organ_slices["ligamento_colateral_medial"]["sagittal"]
            < organ_slices["ligamento_colateral_lateral"]["sagittal"]
            and organ_slices["tibia_proximal"]["sagittal"] < organ_slices["perone_proximal"]["sagittal"]
        ), f"[{case_id}:knee_mri] Lateralidad X inválida para rodilla izquierda"
    else:
        assert (
            organ_slices["menisco_lateral"]["sagittal"] < organ_slices["menisco_medial"]["sagittal"]
            and organ_slices["ligamento_colateral_lateral"]["sagittal"]
            < organ_slices["ligamento_colateral_medial"]["sagittal"]
            and organ_slices["perone_proximal"]["sagittal"] < organ_slices["tibia_proximal"]["sagittal"]
        ), f"[{case_id}:knee_mri] Lateralidad X inválida para rodilla derecha"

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

    glb_path = assets_dir / "organs_knee_mri.glb"
    glb_bytes = 0
    for boost in (0, 1, 2):
        nodes_data = []
        for spec in KNEE_MRI_SPECS:
            base_step = spec["step"]
            eff_step = base_step + boost if base_step >= 2 else (1 if boost == 0 else 2)
            m_strides = (eff_step, eff_step, eff_step)
            m = label_ds[::eff_step, ::eff_step, ::eff_step] == spec["label"]
            if spec["id"] in THIN_OR_SOFT_IDS:
                m = binary_closing(m, iterations=1)
            verts_zyx, faces = surface_nets(m, sigma=spec["sigma"], iso=spec["iso"])
            if len(verts_zyx) == 0 or len(faces) == 0:
                m = label_ds == spec["label"]
                m_strides = (1, 1, 1)
                verts_zyx, faces = surface_nets(binary_closing(m, iterations=1), sigma=0.55, iso=0.25)
            if len(verts_zyx) == 0 or len(faces) == 0:
                raise RuntimeError(f"[{case_id}:knee_mri] Malla vacía para {spec['id']}")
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

        ref_step = 3 + boost
        ref_strides = (ref_step, ref_step, ref_step)
        ref_mask = binary_fill_holes(binary_closing(body_mask[::ref_step, ::ref_step, ::ref_step], iterations=1))
        verts_zyx, faces = surface_nets(ref_mask, sigma=0.90, iso=0.42)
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
        print(f"[{case_id}:knee_mri] GLB (boost={boost}): {glb_bytes / (1024 * 1024):.3f} MB")
        if glb_bytes < int(2.8 * 1024 * 1024):
            break

    if glb_bytes >= 3 * 1024 * 1024:
        raise RuntimeError(f"[{case_id}:knee_mri] GLB supera 3 MB: {glb_bytes}")

    meta = {
        "caseId": case_id,
        "specimenId": specimen,
        "side": side,
        "region": "knee_mri",
        "modality": "MRI-3D-T1",
        "source": "Open Knee(s) (CC-BY-4.0)",
        "dims": [int(nx), int(ny), int(nz)],
        "spacingMm": spacing_mm,
        "worldBounds": world_bounds,
        "huRange": [int(ct_ds.min()), int(ct_ds.max())],
        "labelToId": label_to_id,
        "organSlices": organ_slices,
    }
    meta_path = assets_dir / "volume_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    write_knee_attribution(
        assets_dir / "ATTRIBUTION.md",
        specimen,
        side,
        spec_cfg["demographics"],
        case_id,
        meta,
        glb_bytes,
        vol_bytes,
        lbl_bytes,
    )
    print(f"[{case_id}:knee_mri] Listo en {assets_dir}")
    return meta


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Construir activos RM 3D de rodilla desde Open Knee(s)")
    parser.add_argument("--specimen", default="oks003", choices=sorted(OPENKNEE_SPECIMENS.keys()))
    parser.add_argument("--case-id", default="", help="ID de caso en la app (por defecto igual a --specimen)")
    parser.add_argument("--out-dir", default="", help="Directorio de salida (por defecto assets/knee_mri/<case-id>)")
    args = parser.parse_args()

    case_id = args.case_id or args.specimen
    out_dir = Path(args.out_dir) if args.out_dir else (root / "assets" / "knee_mri" / case_id)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    build_knee_mri_case(args.specimen, case_id, out_dir)


if __name__ == "__main__":
    main()
