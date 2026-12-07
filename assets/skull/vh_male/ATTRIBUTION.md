# Atribución de Datos Anatómicos y TAC Craneocervical

## Fuente de Imagen CT y Segmentaciones Base
- **Dataset CT:** [BoneHub/visible-human-3d-models](https://huggingface.co/datasets/BoneHub/visible-human-3d-models) (sujeto `01_Male` -> caso `vh_male`, derivado del **Visible Human Project** / University of Denver).
- **Licencia CT / Mandíbula / C1–C7:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
- **Atlas osteológico de suturas craneales (parcelación 1..14):** [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html) (DBCLS, **CC BY-SA 2.1 Japan**), registrado de forma no rígida y enmascarado estrictamente dentro del hueso craneofacial real del TAC.

## Activos Generados para AbdoTAC 3D · Cráneo
- `ct_volume.i16.gz`: Volumen TAC real de cabeza y cuello en Unidades Hounsfield (`int16` little-endian, `[Z, Y, X] = [148, 283, 211]`, espaciado `[0.938, 0.938, 2.0]` mm, 6.52 MB).
- `label_volume.u8.gz`: Máscara osteológica craneocervical (`uint8`, etiquetas `0..22`: 14 huesos del cráneo + mandíbula + C1–C7, 85.9 KB).
- `organs_skull.glb`: Mallas 3D suavizadas de los 22 huesos de cráneo y columna cervical + contorno óseo de referencia (2.86 MB).
