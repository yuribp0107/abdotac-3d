# Atribución de Datos de RM 3D del Hombro y Manguito Rotador

## Fuentes de Imagen y Segmentación
- **Imagen RM 3D y estructuras óseas/torácicas de referencia:** [TotalSegmentator MRI Dataset v3.0.0](https://zenodo.org/records/22688334) (serie `s1185`, hombro derecho, Hombre, 63 años, hombro derecho · RM 3.0T GRE T1 -> caso `s1185`, *D'Antonoli TA et al., Radiology AI 2025*, **CC BY 4.0**).
- **Segmentación muscular contrast-agnostic:** [MuscleMap Toolbox v1.4](https://github.com/MuscleMap/MuscleMap) ([pesos en Zenodo 21929873](https://zenodo.org/records/21929873), **MIT License**), generando los músculos del manguito rotador (`supraespinoso`, `infraespinoso`, `subescapular`) y musculatura deltoidea/periescapular (`deltoides`, `trapecio`, `elevador de la escápula`, `romboides`, `dorsal ancho`).
- **Licencias:**
  - CC BY 4.0: https://creativecommons.org/licenses/by/4.0/deed.es
  - MIT License: https://opensource.org/license/mit

## Activos Generados para AbdoTAC 3D · RM Hombro
- `ct_volume.i16.gz`: Volumen RM 3D isotrópico (`int16` little-endian `0..1200`, `[Z, Y, X] = [210, 165, 240]`, espaciado `[1.152, 1.15, 1.152] mm`, 4.35 MB).
- `label_volume.u8.gz`: Máscara anatómica de 14 estructuras (`uint8`, etiquetas `0..14`: complejo óseo del hombro, manguito rotador, musculatura escapular y relaciones cervicotorácicas, 117.9 KB).
- `organs_shoulder_mri.glb`: Mallas 3D suavizadas de las 14 estructuras + referencia esquelética (2.15 MB).
