# Atribución de Datos — RM 3D del Hombro (`shoulder_mri`)

## Fuentes Abiertas Combinadas
1. **Volúmenes RM 3D y Segmentaciones Óseas/Torácicas de Referencia:**
   - **Dataset:** [TotalSegmentator MRI Dataset v3.0.0](https://zenodo.org/records/22688334) (`doi:10.5281/zenodo.22688334`), casos clínicos `s1185` (hombro derecho, hombre 63 años, RM 3.0T GRE T1) y `s0948` (hombro izquierdo, mujer 39 años, RM 1.5T Dixon).
   - **Publicación:** D'Antonoli TA et al., *TotalSegmentator MRI: Robust Sequence-independent Segmentation of Multiple Anatomic Structures in MRI*, *Radiology: Artificial Intelligence* (2025).
   - **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0** — https://creativecommons.org/licenses/by/4.0/).

2. **Segmentación Muscular del Manguito Rotador y Cintura Escapular:**
   - **Herramienta / Modelo:** [MuscleMap Toolbox](https://github.com/MuscleMap/MuscleMap) modelo contrast-agnostic cuerpo completo v1.4 ([Zenodo 21929873](https://zenodo.org/records/21929873), `doi:10.5281/zenodo.21929873`).
   - **Publicación:** Wesselink EO, Weber KA II et al., MuscleMap Consortium.
   - **Licencia:** **MIT License** (https://opensource.org/license/mit).

## Estructuras Incluidas (14 etiquetas)
- **Complejo Óseo y Cintura Escapular (GT TotalSegmentator MRI):** `humero_proximal` (1), `escapula` (2), `clavicula` (3)
- **Manguito Rotador (MuscleMap v1.4):** `supraespinoso` (4), `infraespinoso` (5), `subescapular` (6)
- **Musculatura Deltoidea y Periescapular (MuscleMap v1.4):** `deltoides` (7), `trapecio` (8), `elevador_escapula` (9), `romboides` (10), `dorsal_ancho` (11)
- **Relaciones Cervicotorácicas (GT TotalSegmentator MRI):** `vertice_pulmonar` (12), `columna_cervicotoracica` (13), `musculatura_paravertebral` (14)
