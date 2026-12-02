# Formatos de paquetes de stickers de WhatsApp

Investigación del 28 de noviembre de 2026. La extensión `.wastickers` describe una convención usada por exportadores e importadores de terceros. No se encontró una especificación de WhatsApp para importar ese ZIP directamente. El nombre singular `.wasticker` se usa también de forma informal, incluido el título del repositorio `wastickers_creater`, cuyo código escribe `.wastickers`. Para una muestra desconocida, se inspecciona la firma del archivo y se registra qué aplicación y versión la produjo. [wastickers_creater](https://github.com/laggykiller/wastickers_creater) · [Código del exportador](https://github.com/laggykiller/wastickers_creater/blob/main/wastickers-create.py)

## Control convencional

| Elemento | Convención y elección en Sticker Studio |
| --- | --- |
| Contenedor | ZIP con entradas planas en la raíz, sin carpeta envolvente. Firma `50 4b 03 04`; las entradas admiten métodos ZIP convencionales. |
| Texto | `author.txt` y `title.txt` en UTF-8 sin BOM. El paquete incluye `Sticker Studio` y `Sticker Studio Sound Pack`. |
| Portada | PNG de 96 × 96 y hasta 50 000 bytes. El exportador de referencia utiliza `cover.png` si se le entrega una portada; si la genera, puede usar un nombre numérico. |
| Stickers | Tres WebP animados de 512 × 512. El ejemplo oficial establece entre 3 y 30 por paquete, hasta 100 KB por estático y 500 KB por animado. |
| Nombres | El control y la variante RIFF usan nombres numéricos del estilo Unix de la referencia. Las dos variantes con Ogg independiente usan los nombres solicitados `001`–`003`. |
| Compresión | ZIP Store para PNG, WebP y Ogg. Deflate para texto y JSON. Cada miembro se vuelve a leer con comprobación CRC. |
| EXIF | JSON en la etiqueta TIFF privada `0x5741` dentro del WebP. Incluye id, nombre, autor y emoji. Se conservan la alineación RIFF y los indicadores `VP8X`. |

Fuentes de las convenciones visuales y su alcance de importación. [Exportador de referencia](https://github.com/laggykiller/wastickers_creater/blob/main/wastickers-create.py) · [Sticker-convert](https://github.com/laggykiller/sticker-convert) · [Requisitos oficiales Android](https://github.com/WhatsApp/stickers/blob/main/Android/README.md) · [Especificación RIFF/WebP](https://developers.google.com/speed/webp/docs/riff_container)

## Mecanismos publicados

### Android

La plantilla oficial empaqueta imágenes y `contents.json` dentro de la aplicación. El esquema describe `identifier`, `name`, `publisher`, `tray_image_file`, `image_data_version` y una lista de stickers con `image_file`, emojis y etiquetas según la versión. El `ContentProvider` expone metadatos, listas y los WebP o la portada por URI. La aplicación solicita la importación con `com.whatsapp.intent.action.ENABLE_STICKER_PACK` y los extras `sticker_pack_id`, `sticker_pack_authority` y `sticker_pack_name`. El proveedor de ejemplo no publica una columna ni una ruta para pistas de audio. Un APK mínimo con este contrato podría importar los WebP visuales. No hay evidencia de que añadir `.ogg` al proveedor entregue un Sound Sticker. [Plantilla Android](https://github.com/WhatsApp/stickers/blob/main/Android/README.md) · [contents.json](https://github.com/WhatsApp/stickers/blob/main/Android/app/src/main/assets/contents.json) · [StickerContentProvider.java](https://github.com/WhatsApp/stickers/blob/main/Android/app/src/main/java/com/example/samplestickerapp/StickerContentProvider.java)

### iOS

La plantilla oficial entrega a WhatsApp un JSON mediante `UIPasteboard` y abre `whatsapp://stickerPack`. El payload lleva `tray_image` PNG y `stickers[].image_data` WebP en Base64, además de metadatos. No documenta un campo de audio. La colaboración entre apps mediante la hoja Compartir o Archivos requiere una aplicación que reconozca el archivo y ejecute esa transferencia. Falta probar las variantes de esta PoC en un dispositivo real. [Plantilla oficial iOS](https://github.com/WhatsApp/stickers/blob/main/iOS/README.md)

### Aplicaciones y variantes observadas

| Aplicación o flujo | Evidencia |
| --- | --- |
| **Sticker Maker** de Viko & Co · Android | La ficha documenta que publica paquetes en WhatsApp. `wastickers_creater` y `sticker-convert` lo indican como importador del ZIP convencional. Es el primer candidato para el control. La versión instalada se registrará en la prueba. |
| **Sticker Maker Studio** de Tamara Vardanyan · iOS | La ficha consultada muestra 1.9.8. Se propone como candidato para la importación convencional en Archivos. Falta verificar la versión en un dispositivo y el flujo real para cada variante. |
| **Sticker.ly** · Android / iOS | Sus fichas describen creación, publicación e importación a WhatsApp desde su aplicación. No se encontró un contrato para abrir `.wastickers` arbitrarios con audio o exportar uno como referencia. |
| **Sticker Maker de WhatsApp** · Android / iOS | WhatsApp documenta el editor y la creación o compartición de paquetes dentro de la app. Ese flujo no especifica un archivo `.wastickers` descargable. |
| **WhatsApp Stickers** · Android / iOS | La app oficial independiente se está desplegando gradualmente. Permite explorar e instalar paquetes en la bandeja de WhatsApp. Su ayuda pública no documenta importar `.wastickers` ni instalar paquetes con audio desde archivos externos. |
| **lolocomotive/stickers** · Android | El proyecto declara importación de `.wastickers`, de su propio ZIP y de `.stickify`. Sirve como importador alternativo para aislar el comportamiento de aplicaciones. |
| **StikSound** · web, escritorio y extensión | Documenta un proyecto `.stiksound.zip` con `manifest.json`, `sticker.webp` del primer fotograma y `sound.ogg`. Es una muestra útil de asociación entre recursos. Su perfil nativo está deshabilitado y el ZIP se describe como proyecto portable. |

[Viko & Co en Google Play](https://play.google.com/store/apps/details?id=com.marsvard.stickermakerforwhatsapp) · [Sticker Maker Studio](https://apps.apple.com/us/app/sticker-maker-studio/id1443326857) · [Sticker.ly Android](https://play.google.com/store/apps/details?id=com.snowcorp.stickerly.android) · [Sticker.ly iOS](https://apps.apple.com/app/sticker-ly-sticker-maker/id1458740001) · [Editor de WhatsApp](https://faq.whatsapp.com/1056840314992666/) · [App oficial WhatsApp Stickers](https://faq.whatsapp.com/1889341082809248/) · [Instalación de paquetes desde esa app](https://faq.whatsapp.com/1657694715952505/) · [Importador alternativo](https://github.com/lolocomotive/stickers) · [Formatos de StikSound](https://github.com/SilverFeit/StikSound)

## Audio, mensajes y formatos de noviembre de 2026

El issue oficial #1163 incluye una respuesta de un colaborador que sitúa la API de audio para terceros en la hoja de ruta. El issue #1167 solicita otro canal para teclados Android. Los informes de uso del editor, y el reparto de paquetes desde la aplicación, carecen de un contrato de archivo externo para un paquete con audio. No se encontró un exportador con evidencia verificable de que produzca un paquete externo importable como Sound Stickers. [WhatsApp #1163](https://github.com/WhatsApp/stickers/issues/1163) · [WhatsApp #1167](https://github.com/WhatsApp/stickers/issues/1167) · [Ayuda sobre paquetes compartidos](https://faq.whatsapp.com/1056840314992666/)

La evidencia sobre Protobuf corresponde a mensajes. `Message.audioStickerMessage` (134) contiene `FutureProofMessage.message` (1), con `Message.stickerMessage` (26) y un `StickerMessage.audioMessage` (26). Este último apunta a un recurso cifrado de envío. `open-wa` documenta la operación de envío `sendSticker`, y raditted usa cargas separadas en Baileys. La estructura por sí sola no ofrece un importador de archivos ni convierte el audio en un flujo de WebP. Esta PoC omite la variante D. El inspector puede reconocer por heurística los niveles de esa estructura sin mostrar el contenido. [Evidencia en Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932) · [Baileys](https://github.com/WhiskeySockets/Baileys) · [raditted](https://github.com/raditted/whatsapp-sound-sticker) · [open-wa](https://openwa.dev/docs/guides/media)

## Licencias de las referencias

Se implementó el flujo de forma independiente. La dependencia nueva para ZIP es zip.js 2.25.1, BSD-3-Clause. WhatsApp Stickers publica su plantilla con licencia BSD. `wastickers_creater` publica GPL-3.0, `sticker-convert` GPL-2.0, y StikSound ofrece MIT y Apache-2.0. La sección de licencias del README documenta las dependencias de la PoC de envío. [zip.js](https://github.com/gildas-lormeau/zip.js) · [WhatsApp Stickers](https://github.com/WhatsApp/stickers/blob/main/LICENSE) · [wastickers_creater](https://github.com/laggykiller/wastickers_creater/blob/main/LICENSE) · [sticker-convert](https://github.com/laggykiller/sticker-convert) · [StikSound](https://github.com/SilverFeit/StikSound)
