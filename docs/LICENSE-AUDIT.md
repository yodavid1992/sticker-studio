# Auditoría de licencias

Revisión del árbol de trabajo al 1 de diciembre de 2026. La propuesta para el código original es **MIT**, sujeta a aprobación del titular. Mientras se resuelve, el proyecto declara `UNLICENSED` y el paquete se mantiene privado.

## Dependencias y archivos distribuidos

| Elemento | Licencia registrada | Atención antes de publicar |
| --- | --- | --- |
| React, Express, Zod, Vite, Tailwind CSS, Baileys 7.0.0-rc14 | MIT | Conservar avisos de los componentes distribuidos. Baileys es una integración no oficial. |
| `libsignal` 6.0.0, dependencia de Baileys | GPL-3.0 | Revisar su inclusión en la imagen y la distribución del conjunto. Deshabilitar WhatsApp en la configuración sigue dejando la dependencia en la imagen. |
| zip.js, WaveSurfer.js | BSD-3-Clause | Conservar avisos de derechos y condiciones, también para la compilación web. |
| Lucide | ISC y avisos MIT de terceros | Conservar ambos avisos según los elementos incluidos. |
| Manrope | OFL-1.1 | Conservar el texto de la licencia al distribuir las fuentes. |
| FFmpeg en Docker | GPL por la configuración con `--enable-gpl` y `libx264` | Revisar avisos y oferta o acceso al código fuente correspondiente antes de publicar la imagen. |
| `yt-dlp` | Unlicense para el código del proyecto. Algunos binarios incorporan componentes con otros términos | La imagen actual no incluye su ejecutable. Revisar la variante concreta si se añade. |
| Marca, ilustración y sonido de demostración | Trabajo del proyecto. Ilustración generada con ImageGen, sonido sintetizado localmente | Confirmar los derechos sobre la marca y el alcance de la licencia de los activos. |

El lock contiene etiquetas SPDX y entradas sin etiqueta. Seis entradas sin etiqueta son enlaces internos de workspaces. Los archivos de licencia de Busboy y Streamsearch declaran MIT. El lock también enumera variantes de arquitectura de bibliotecas opcionales. La revisión de etiquetas sirve de inventario y la distribución requiere comprobar su contenido efectivo.

Fuentes: [Baileys](https://github.com/WhiskeySockets/Baileys/blob/master/LICENSE) · [Libsignal](https://github.com/WhiskeySockets/libsignal-node) · [FFmpeg](https://ffmpeg.org/legal.html) · [Manrope](https://github.com/sharanda/manrope/blob/master/OFL.txt) · [Lucide](https://lucide.dev/license) · [yt-dlp](https://github.com/yt-dlp/yt-dlp#license)

## Estado

Pendientes la decisión sobre la licencia del código original y la revisión de los avisos y obligaciones de cada artefacto de distribución. El código y los contenedores se prepararon para uso y verificación locales.
