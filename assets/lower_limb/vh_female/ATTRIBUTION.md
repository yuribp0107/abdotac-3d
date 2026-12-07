# Atribución de Datos Anatómicos y TAC de Extremidad Inferior

## Fuente de Imagen CT y Segmentaciones Anatómicas
- **Dataset:** [BoneHub/visible-human-3d-models](https://huggingface.co/datasets/BoneHub/visible-human-3d-models) (sujeto `02_Female` -> caso `vh_female`, derivado del **Visible Human Project** / University of Denver).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · Ext. Inf.
- `ct_volume.i16.gz`: Volumen TAC real de extremidad inferior derecha en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [346, 174, 152]`, espaciado `[1.445, 1.445, 3.0]` mm, 5.16 MB).
- `label_volume.u8.gz`: Máscara osteológica directa de 22 huesos (`uint8`, etiquetas `0..22`: coxal, fémur, rótula, tibia, peroné, 7 huesos del tarso, 5 metatarsianos y 5 grupos de falanges, 37.1 KB).
- `organs_lower_limb.glb`: Mallas 3D suavizadas de los 22 huesos de extremidad inferior derecha + esqueleto de referencia (2.55 MB).
