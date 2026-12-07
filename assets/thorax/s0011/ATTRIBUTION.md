# Atribución de Datos Anatómicos y TAC Torácico

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `s0011`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · Tórax
- `ct_volume.i16.gz`: Volumen TAC torácico real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [108, 260, 311]`, 6178.7 KB).
- `label_volume.u8.gz`: Máscara anatómica multi-estructura (`uint8`, etiquetas `0..15`, 68.6 KB).
- `organs_thorax.glb`: Mallas 3D suavizadas de 15 estructuras torácicas y cardíacas + esqueleto torácico de referencia (2.14 MB).
