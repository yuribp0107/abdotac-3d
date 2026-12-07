# Atribución de Datos Anatómicos y TAC de Extremidad Superior

## Fuente de Imagen CT y Segmentaciones Anatómicas
- **Dataset:** [BoneHub/visible-human-3d-models](https://huggingface.co/datasets/BoneHub/visible-human-3d-models) (sujeto `02_Female` -> caso `vh_female`, derivado del **Visible Human Project** / University of Denver).
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · Ext. Sup.
- `ct_volume.i16.gz`: Volumen TAC real de extremidad superior izquierda en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [299, 199, 175]`, espaciado `[1.445, 1.445, 2.0]` mm, 8.30 MB).
- `label_volume.u8.gz`: Máscara osteológica directa de 23 huesos (`uint8`, etiquetas `0..23`: clavícula, escápula, húmero, radio, cúbito, 8 huesos del carpo, 5 metacarpianos y 5 grupos de falanges de la mano izquierda, 31.9 KB).
- `organs_upper_limb.glb`: Mallas 3D suavizadas de los 23 huesos de extremidad superior izquierda + esqueleto de referencia (2.40 MB).
