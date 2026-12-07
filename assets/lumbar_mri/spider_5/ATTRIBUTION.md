# Atribución de Datos de RM Lumbar T2-SPACE

## Fuente de Imagen y Segmentación
- **Dataset:** [MedOtter/SPIDER](https://huggingface.co/datasets/MedOtter/SPIDER) (serie `5_t2_SPACE` -> caso `spider_5`, derivado de **SPIDER**, *van der Graaf et al., Scientific Data 2024*).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Lumbar
- `ct_volume.i16.gz`: Volumen RM T2-SPACE lumbar normalizado (`int16` little-endian `0..1200`, `[Z, Y, X] = [268, 184, 120]`, 5076.1 KB).
- `label_volume.u8.gz`: Máscara anatómica de columna lumbar (`uint8`, etiquetas `0..15`: vértebras T11–L5, discos T11–S1 y canal espinal, 48.5 KB).
- `organs_lumbar_mri.glb`: Mallas 3D suavizadas de las 15 estructuras lumbares + silueta anatómica de referencia (1.79 MB).
