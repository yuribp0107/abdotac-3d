# Atribución de Datos Anatómicos y TAC Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `s0015`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D
- `ct_volume.i16.gz`: Volumen TAC real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [163, 254, 293]`, 8841.3 KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..18`, 96.2 KB).
- `organs_abdomen.glb`: Mallas 3D suavizadas de los 18 órganos abdominales/pélvicos + esqueleto óseo de referencia (`1.63 MB`).
