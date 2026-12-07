# AbdoTAC 3D

Juego educativo 3D y visor TAC multiplanar sincronizado para enseñar y aprender **18 órganos y grandes vasos del abdomen y la pelvis** sobre **3 casos TAC humanos reales** en Unidades Hounsfield (UH).

- **Sitio publicado (GitHub Pages):** https://yuribp0107.github.io/abdotac-3d/
- **Modo ligero (PCs sin GPU dedicada):** https://yuribp0107.github.io/abdotac-3d/?lite=1

## Características principales

- **3 casos TAC reales (`s0004`, `s0010`, `s0015`):** selector superior de pacientes y botón **Sig. caso (`K`)** para estudiar distintas anatomías abdominales reales con carga bajo demanda.
- **Correlación PACS 2D ↔ 3D en tiempo real:** visor Canvas 2D multiplanar (`Axial`, `Coronal`, `Sagital`) con marcas radiológicas (`D / I / A / P / S / Inf`), ventanas TAC (`Abdomen`, `Hígado`, `Hueso`, `Bases pulmonares`), máscara de segmentación (`Sin máscara`, `Contorno`, `Relleno`), lectura de UH bajo el cursor y plano de corte sincronizado en la escena 3D.
- **3 modos educativos (`1` / `2` / `3`):**
  1. **Explorar (`1`):** inspecciona cada órgano en TAC 2D y 3D con ficha radiológica, referencias en TAC y perlas clínicas.
  2. **Desafío TAC (`2`):** localiza estructuras sobre los cortes reales (sin máscara por defecto) con puntuación, rachas, pistas (`H`), botón **Saltar (`N`)** y modo contrarreloj de 60 s.
  3. **Correlación 3D (`3`):** reconstruye los 18 órganos sobre siluetas fantasma translúcidas guiándote por el corte TAC objetivo.
- **Sin bundler:** Three.js v0.170.0 vía CDN `importmap`, volúmenes gzip (`.i16.gz` / `.u8.gz`) descomprimidos con `DecompressionStream` y mallas `.glb`.

## Atajos de teclado

- `1` / `2` / `3`: cambiar entre Explorar, Desafío TAC y Correlación 3D
- `R`: vista despiece 3D
- `B`: mostrar/ocultar esqueleto de referencia
- `P`: mostrar/ocultar plano de corte TAC en 3D
- `T`: cambiar preset visual (`Estudio Clínico`, `Modo Rayos X / Angio`, `Laboratorio Oscuro`)
- `C`: cambiar vista (`Frontal`, `Posterior`, `Superior`)
- `H`: pedir pista
- `N`: saltar estructura actual en Desafío TAC / Correlación 3D
- `K`: cambiar al siguiente caso TAC
- `M`: silenciar/activar audio
- `L`: activar/desactivar Modo ligero (desactiva sombras, antialiasing, blur y renderiza bajo demanda)
- `F`: activar/desactivar pantalla completa
- `W A S D` / Flechas / `Q` / `E`: mover la cámara 3D

## Ejecución local y pruebas

```powershell
# Servidor estático local
python -m http.server 4174

# Pruebas unitarias y validación de activos binarios
node --test tests/abdomen_game.test.mjs
```

## Atribución y licencia de datos anatómicos

Los cortes TAC y las segmentaciones de órganos y vasos provienen de los casos `s0004`, `s0010` y `s0015` del conjunto abierto **TotalSegmentator** (`MedOtter/totalsegmentator-organs`, basado en *Wasserthal et al., Radiology: Artificial Intelligence 2023*), bajo licencia **CC-BY-4.0**. Consulta [assets/ATTRIBUTION.md](assets/ATTRIBUTION.md) para los detalles completos de atribución.
