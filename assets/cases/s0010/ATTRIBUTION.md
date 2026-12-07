# Atribución de Datos Anatómicos y TAC Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `s0010`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D
- `ct_volume.i16.gz`: Volumen TAC real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [135, 231, 259]`, 6291.9 KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..18`, 68.9 KB).
- `organs_abdomen.glb`: Mallas 3D suavizadas de los 18 órganos abdominales/pélvicos + esqueleto óseo de referencia (`2.44 MB`).
