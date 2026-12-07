# Atribución de Datos de RM Abdominal

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/amos22-mri-dataset](https://huggingface.co/datasets/MedOtter/amos22-mri-dataset) (caso `amos_0554`, derivado de **AMOS22**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Abdomen
- `ct_volume.i16.gz`: Volumen RM abdominal T1 normalizado (`int16` little-endian `0..1200`, `[Z, Y, X] = [214, 168, 256]`, 6134.3 KB).
- `label_volume.u8.gz`: Máscara anatómica multi-órgano (`uint8`, etiquetas `0..13`, 76.5 KB).
- `organs_abdomen_mri.glb`: Mallas 3D suavizadas de 13 órganos y grandes vasos abdominales + silueta corporal de referencia (2.33 MB).
