# Atribución de Datos Anatómicos y TAC Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (casos `s0004`, `s0010` y `s0015`, derivados de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D
- **Caso 1 (`s0004`, raíz `assets/`):**
  - `ct_volume.i16.gz`: Volumen TAC real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [154, 89, 128]`, 2170.5 KB).
  - `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..18`, 35.8 KB).
  - `organs_abdomen.glb`: Mallas 3D suavizadas de los 18 órganos abdominales/pélvicos + esqueleto óseo de referencia (`2.71 MB`).
- **Caso 2 (`s0010`, `assets/cases/s0010/`):** `[Z, Y, X] = [135, 130, 130]`, mallas `.glb` (`2.41 MB`), volumen TAC (`2.75 MB`).
- **Caso 3 (`s0015`, `assets/cases/s0015/`):** `[Z, Y, X] = [163, 98, 147]`, mallas `.glb` (`2.61 MB`), volumen TAC (`2.69 MB`).
