# Atribución de Datos de RM 3D Articular de Rodilla

## Fuente de Imagen y Segmentación
- **Dataset:** [Open Knee(s)](https://simtk.org/projects/openknee) (espécimen `oks003`, rodilla izquierda, Mujer, 25 años, rodilla izquierda -> caso `oks003`).
- **Publicaciones de referencia:** Chokhandre S et al., *Data Brief* 2021 (`10.1016/j.dib.2021.106824`) y *Ann Biomed Eng* 2023 (`10.1007/s10439-022-03074-0`), DOIs `10.18735/b0zv-n395` / `10.18735/4e78-1311`.
- **Licencia:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
  - Texto de la licencia: https://creativecommons.org/licenses/by/4.0/deed.es

## Activos Generados para AbdoTAC 3D · RM Rodilla
- `ct_volume.i16.gz`: Volumen RM 3D isotrópico (`int16` little-endian `0..1200`, `[Z, Y, X] = [254, 151, 152]`, 5.28 MB).
- `label_volume.u8.gz`: Máscara articular multiparte (`uint8`, etiquetas `0..16`: huesos, cartílagos articulares, meniscos, ligamentos cruzados/colaterales y tendones, 49.3 KB).
- `organs_knee_mri.glb`: Mallas 3D suavizadas de las 16 estructuras articulares + envolvente anatómica de referencia (1.34 MB).
