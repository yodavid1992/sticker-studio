# PoC 02 · Exportación de paquetes con audio

La prueba busca importar tres Sound Stickers a WhatsApp desde un archivo descargable y verificar que se puedan reproducir, enviar y reenviar sin una sesión vinculada. La generación y la inspección funcionan en local. Los paquetes 02 y 03 permitieron importar y enviar al menos un sticker de cada paquete en iPhone, sin reproducción de audio. La variante 04 (RIFF) no mostró el icono de audio. Falta probar el control en iPhone, completar la prueba de RIFF y probar las cuatro variantes en Android.

## Reproducción local

Usa Node.js 22.12 o posterior y FFmpeg/FFprobe con `libwebp_anim`, el demultiplexor `webp_anim` y `libopus`. La generación de esta prueba usa FFmpeg 9.1. Puedes indicar las rutas de los ejecutables mediante `FFMPEG_PATH` y `FFPROBE_PATH`.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run studio -- pack .\video.mp4 --seconds 5 --variant all
npm.cmd run studio -- inspect-pack .\out\poc02\01-standard.wastickers
npm.cmd run studio -- compare-packs .\out\poc02\01-standard.wastickers .\out\poc02\02-audio-sidecar.wastickers
npm.cmd run studio -- compare-packs .\reference.wastickers .\out\poc02\02-audio-sidecar.wastickers
```

Usa `--out <directorio>` si quieres repetir la prueba sin sobrescribir los archivos ya generados. También puedes generar una variante seleccionando `--variant standard`, `sidecar`, `manifest` o `riff`. Los archivos de salida contienen exclusivamente los recursos locales y sus metadatos.

El video se recorta en tres tramos desde 0, 12,7 y 25,4 s. Cada tramo dura aproximadamente cinco segundos y usa el motor de conversión de la PoC 01. Como los tramos del video se ven casi iguales, cada sticker lleva una marca de distinto ancho y color (roja, verde y azul). El nombre del paquete es **Sticker Studio Sound Pack** y el autor es **Sticker Studio**. Se comparten las mismas imágenes, la misma portada PNG de 96 × 96 y los mismos metadatos entre variantes. El Ogg se codifica como Opus mono a 48 kHz y 32 kbps CBR.

| Archivo | Tamaño en bytes | Función |
| --- | ---: | --- |
| `01-standard.wastickers` | 47 439 | Control visual con tres WebP y los metadatos convencionales. |
| `02-audio-sidecar.wastickers` | 109 611 | Experimento A. Cada `001.webp`–`003.webp` tiene un `.ogg` con el mismo nombre base. |
| `03-audio-manifest.wastickers` | 110 312 | Experimento B. Añade `manifest.json` con esquema experimental versionado, id, nombre y autor del pack, id de cada sticker y nombre, MIME, duración, tamaño y SHA-256 por recurso. Todos los campos de este manifiesto forman parte del esquema experimental de Sticker Studio. |
| `04-audio-riff.wastickers` | 109 353 | Experimento C. Añade los bytes del Ogg en un FourCC privado `STAU` al final de cada WebP. Se actualiza el tamaño RIFF y se verifica la alineación. `VP8X`, `ANIM`, `ANMF` y `EXIF` se conservan y los fotogramas decodificados se comparan con el control. La lectura por FFmpeg prueba que la imagen sigue siendo decodificable. |

Los WebP de control contienen 7, 6 y 9 fotogramas, respectivamente, con 4 999 ms de animación por sticker. FFprobe confirmó las características de cada uno de los tres Ogg de 20 630 bytes. Una lectura independiente con `zipfile` verificó el CRC de los cuatro ZIP y la igualdad de los audios entre los archivos independientes y los bloques `STAU`. `npm run check` y las cinco pruebas automatizadas pasaron.

En el chat, el margen transparente puede hacer que la primera marca se vea como un punto rojo flotante encima de la imagen. Es parte del WebP de prueba, en las cuatro variantes.

El inspector comprueba el ZIP y el CRC de las entradas. Reporta métodos de compresión, hashes y firmas por miembro, metadatos JSON y EXIF, dimensiones, bloques RIFF, pistas Ogg y relaciones por nombre, JSON o bloque. También señala archivos que parecen contener la estructura Protobuf 134 → 1 → 26 → 26, como indicio. El comparador identifica cambios por nombre y archivos iguales por hash aunque se hayan renombrado. Ambos trabajan en memoria con límites de 32 MiB por ZIP, 8 MiB por entrada y 300 entradas.

## Prueba manual Android

1. Copia los cuatro archivos desde `out/poc02` a **Descargas** mediante USB, Quick Share o un medio privado. Conserva la extensión `.wastickers`.
2. Abre el control `01-standard.wastickers` desde **Archivos**. Registra si aparece WhatsApp como app de apertura directa y qué ocurre al seleccionarla. Si no se ofrece, elige **Sticker Maker** de Viko & Co mediante **Abrir con** o **Compartir**. Si la versión instalada ofrece importación desde dentro de la aplicación, prueba esa ruta también.
3. Cuando se muestre el paquete, pulsa **Añadir a WhatsApp**. Abre la bandeja de stickers en un chat de pruebas. Confirma que aparecen los tres, que se pueden distinguir y que se animan. El control carece de audio.
4. Retira únicamente el paquete de prueba de la bandeja y del importador antes de probar cada variante si las aplicaciones deduplican por título o id. Repite con 02, 03 y 04. Registra por separado si se abrió el archivo, si se añadieron los tres stickers y si se animan. Si Sticker Maker falla con el control, prueba el importador alternativo Android que documenta `.wastickers`. [Sticker Maker](https://play.google.com/store/apps/details?id=com.marsvard.stickermakerforwhatsapp) · [lolocomotive/stickers](https://github.com/lolocomotive/stickers)
5. Por cada variante importada, envía un sticker desde la bandeja hacia un chat autorizado. Comprueba el icono y escucha el original y el reenviado. Registra versión de Android, versión de WhatsApp, versión del importador, recuento de stickers, icono, reproducción, envío y reenvío.
6. Si el importador ofrece **Exportar** el resultado, guarda su archivo para compararlo. Un silencio en WhatsApp indica que falló la reproducción. Para distinguir descarte de Ogg, pérdida de manifiesto o reescritura del WebP, se necesita el paquete reexportado, una muestra que exponga el importador o una comprobación en su código. El comparador puede comprobar la permanencia de archivos y bloques por hash.

Si encuentras una aplicación que afirma exportar paquetes con Sound Stickers, crea un paquete con material propio, anota versión y plataforma, y conserva el archivo tal como lo entregue. Si puedes exportar desde Sticker Maker el paquete visual importado, también sirve como referencia para estudiar nombres y portada. Evita compartir historiales, referencias audiovisuales de chats o datos de sesión.

## iOS y alternativa nativa

En iOS, guarda los archivos en **Archivos** y prueba el control desde la hoja **Compartir** con Sticker Maker Studio. Después añade el paquete desde el importador a WhatsApp y repite las mismas verificaciones. La plantilla oficial usa el portapapeles y `whatsapp://stickerPack`. El operador confirmó que 02 y 03 se importaron, que pudo enviar al menos un sticker de cada paquete desde un iPhone y que no se reprodujo sonido. La captura muestra los visuales y no deja ver un icono de audio. Quedan pendientes el recuento, la animación, el reenvío y una muestra reexportada para determinar qué recursos conservó el importador. [Plantilla iOS](https://github.com/WhatsApp/stickers/blob/main/iOS/README.md) · [Sticker Maker Studio](https://apps.apple.com/us/app/sticker-maker-studio/id1443326857)

En Android, un APK auxiliar podría leer el ZIP local y ofrecer los visuales mediante el `ContentProvider` y el intent oficiales. Compartir los audios con el proveedor requiere un contrato que WhatsApp acepte. La respuesta del proyecto oficial sitúa esa API para terceros en la hoja de ruta. No se construyó un APK en esta fase. [Contrato Android](https://github.com/WhatsApp/stickers/blob/main/Android/README.md) · [Solicitud de la API de audio](https://github.com/WhatsApp/stickers/issues/1163)

El envío nativo de la PoC 01 sigue validado. La viabilidad de la exportación con sonido depende del resultado de la importación en el teléfono. [Matriz de verificación](COMPATIBILITY-MATRIX.md) · [Investigación del formato](WASTICKERS-FORMAT.md)
