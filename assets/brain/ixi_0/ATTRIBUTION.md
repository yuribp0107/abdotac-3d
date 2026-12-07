# Atribución de Datos Neuroanatómicos y RM Cerebral T1

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/ixi-brain](https://huggingface.co/datasets/MedOtter/ixi-brain) (sujeto `subject_0` -> caso `ixi_0`, derivado de **IXI Dataset**).
- **Licencia:** Creative Commons Attribution-ShareAlike 3.0 Unported (**CC BY-SA 3.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by-sa/3.0/deed.es

## Activos Generados para AbdoTAC 3D · Cerebro
- `ct_volume.i16.gz`: Volumen RM T1 cerebral reescalado (`int16` little-endian `0..1200`, `[Z, Y, X] = [173, 194, 154]`, 1764.6 KB).
- `label_volume.u8.gz`: Máscara neuroanatómica multi-estructura (`uint8`, etiquetas `0..16`, 102.7 KB).
- `organs_brain.glb`: Mallas 3D suavizadas de 16 estructuras cerebrales, ventriculares y de fosa posterior + contorno encefálico de referencia (2.44 MB).
