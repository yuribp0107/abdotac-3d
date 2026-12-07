# Atribución de Datos Anatómicos y TAC Musculoesquelético

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/totalsegmentator-organs](https://huggingface.co/datasets/MedOtter/totalsegmentator-organs) (caso `s0004`, derivado de **TotalSegmentator**).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · MSK
- `ct_volume.i16.gz`: Volumen TAC tóraco-abdomino-pélvico real en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [215, 177, 255]`, 7537.2 KB).
- `label_volume.u8.gz`: Máscara anatómica multi-estructura (`uint8`, etiquetas `0..31`, 127.8 KB).
- `organs_msk.glb`: Mallas 3D suavizadas de 31 estructuras óseas y musculares de tórax, abdomen y pelvis + esqueleto de referencia (2.68 MB).
