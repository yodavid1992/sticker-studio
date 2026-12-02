# PoC 03 · Paquetes nativos de Sound Stickers

Investigación iniciada el 28 de noviembre de 2026. La PoC 01 verificó la reproducción, el guardado y el reenvío de un Sound Sticker individual. La PoC 02 verificó importaciones visuales parciales en iPhone, sin reproducción de audio para los paquetes 02 y 03 y sin icono de audio para 04.

- **Resultado A**. Generar y compartir un paquete nativo con audio mediante el protocolo del chat. Pendiente de una muestra real que conserve el sonido después de añadir el paquete a la bandeja.
- **Resultado B**. Importar un archivo descargable con audio sin una sesión vinculada. No se encontró un mecanismo público documentado y sigue sin demostrarse en las pruebas.

## Esquema local verificado

Se inspeccionó `WAProto/WAProto.proto` del paquete instalado `baileys@7.0.0-rc14`. Los números siguientes se refieren al mensaje de su fila. [WAProto en la publicación de Baileys](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/WAProto/WAProto.proto)

| Estructura | Campos numerados y tipos principales |
| --- | --- |
| `Message` | `26 stickerMessage` (`StickerMessage`), `31 deviceSentMessage` (`DeviceSentMessage`), `47 stickerSyncRmrMessage` (`StickerSyncRMRMessage`), `74 lottieStickerMessage` (`FutureProofMessage`), `86 stickerPackMessage` (`StickerPackMessage`). |
| `FutureProofMessage` | `1 message` (`Message`). |
| `StickerMessage` | `1 url`, `5 mimetype`, `8 directPath` y `22 accessibilityLabel` (`string`), `2 fileSha256`, `3 fileEncSha256`, `4 mediaKey`, `12 firstFrameSidecar`, `16 pngThumbnail` (`bytes`), `6 height`, `7 width`, `11 firstFrameLength` (`uint32`), `9 fileLength` (`uint64`), `10 mediaKeyTimestamp` y `18 stickerSentTs` (`int64`), `13 isAnimated`, `19 isAvatar`, `20 isAiSticker`, `21 isLottie` (`bool`), `17 contextInfo` (`ContextInfo`), `23 mediaKeyDomain` (enum). |
| `StickerPackMessage` | `1 stickerPackId`, `2 name`, `3 publisher`, `9 directPath`, `10 caption`, `12 packDescription`, `14 trayIconFileName`, `15 thumbnailDirectPath`, `20 imageDataHash` (`string`), `4 stickers` (`Sticker` repetido), `5 fileLength`, `21 stickerPackSize` (`uint64`), `6 fileSha256`, `7 fileEncSha256`, `8 mediaKey`, `16 thumbnailSha256`, `17 thumbnailEncSha256` (`bytes`), `11 contextInfo` (`ContextInfo`), `13 mediaKeyTimestamp` (`int64`), `18 thumbnailHeight`, `19 thumbnailWidth` (`uint32`), `22 stickerPackOrigin` (enum `FIRST_PARTY=0`, `THIRD_PARTY=1`, `USER_CREATED=2`). |
| `StickerPackMessage.Sticker` | `1 fileName`, `4 accessibilityLabel`, `6 mimetype` (`string`), `2 isAnimated`, `5 isLottie` (`bool`), `3 emojis` (`string` repetido). |
| `AudioMessage` | `1 url`, `2 mimetype`, `9 directPath`, `22 accessibilityLabel` (`string`), `3 fileSha256`, `7 mediaKey`, `8 fileEncSha256`, `18 streamingSidecar`, `19 waveform` (`bytes`), `4 fileLength` (`uint64`), `5 seconds` (`uint32`), `20 backgroundArgb` (`fixed32`), `6 ptt`, `21 viewOnce` (`bool`), `10 mediaKeyTimestamp` (`int64`), `17 contextInfo` (`ContextInfo`), `23 mediaKeyDomain` (enum). |
| `StickerSyncRMRMessage` | `1 filehash` (`string` repetido), `2 rmrSource` (`string`), `3 requestTimestamp` (`int64`). Su presencia en el esquema no acredita su uso en clientes actuales. |
| `HistorySync` y `StickerMetadata` | `HistorySync.11 recentStickers` es `StickerMetadata` repetido. Cada entrada incluye URL y ruta (`1`, `8`), hashes y clave (`2`–`4`), MIME (`5`), alto y ancho (`6`, `7`), longitud (`9`), peso (`10`), último envío (`11`), Lottie (`12`), hash de imagen (`13`) y marca de avatar (`14`). Es metadato de historial. |
| Acciones de sincronización | `SyncActionValue.33 stickerAction` (`StickerAction`) tiene URL (`1`), hash del cifrado (`2`), clave (`3`), MIME (`4`), dimensiones (`5`, `6`), ruta (`7`) y longitud (`8`). `SyncActionValue.56 favoritesAction` (`FavoritesAction`) es una acción genérica de favoritos. Su nombre no identifica favoritos de stickers. |
| Otros términos buscados | No aparecen como tipos independientes `StickerPack`, `StickerPackMetadata`, `AudioStickerMessage` ni `FavoriteStickers` en esta versión. El esquema también enumera opciones para consultar paquetes o recuperar stickers recientes. |

La estructura del **Sound Sticker individual** sí se observó en el tráfico documentado y en el envío de la PoC 01. `Message.134` es un contenedor del tipo `FutureProofMessage`. `134 → 1 → 26` llega a `StickerMessage`, que lleva `26` como `AudioMessage` además de la referencia WebP. El informe de Baileys también identifica `StickerMessage.24` de tipo varint y `25` como bytes opcionales con un emoji observado. Esta versión de WAProto omite esos campos nuevos cuando decodifica. El PR de whatsapp-rust cambia la clasificación de **mensajes individuales** y el hilo de Baileys sigue preguntando por paquetes con sonido. [Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932) · [whatsapp-rust #2110](https://github.com/oxidezap/whatsapp-rust/pull/2110)

## Qué contiene un paquete compartido

| Muestra | Contenido esperado según la fuente indicada |
| --- | --- |
| Sticker convencional individual | `Message.26` y metadatos que apuntan al WebP subido. Esquema local. |
| Sound Sticker individual | `134 → 1 → 26 → 26` y dos referencias multimedia. Comprobado en la PoC 01 y descrito en Baileys #2932. |
| Paquete convencional | `Message.86` describe el paquete, lista entradas en `4` y lleva una referencia multimedia de nivel de paquete en `5–9` y `13`. Hay una referencia independiente para la miniatura. El análisis publicado de Android identifica el recurso de nivel de paquete como ZIP de medios. Queda por contrastar con la muestra entrante de esta cuenta. |
| Paquete con Sound Stickers | El esquema no declara `AudioMessage` por entrada. Aún no hay una muestra real en esta PoC para saber si el cliente bloquea añadir el sticker, lo transforma en sticker visual o escribe otro campo o recurso. |

El análisis publicado de Android 2.26.41.6 identifica un ZIP de medios asociado a `StickerPackMessage`, separado del `.was` para Lottie. Las rutas, hashes y claves son referencias del mensaje. Su presencia en el informe no revela los bytes del archivo ni su inventario. El inspector observa el sobre Protobuf sin descargar archivos multimedia. [Análisis técnico de Android](https://github.com/7ucg/whatsapp-docs/blob/main/WA_STICKERS.md#5-messagestickerpackmessage-field-86)

## Uso del inspector y prueba manual

Usa la sesión emisora dedicada que ya está vinculada y configura en la terminal las mismas variables `STICKER_STUDIO_TEST_SENDER` y `STICKER_STUDIO_TEST_RECIPIENT` de la PoC 01. La primera identifica la sesión que escucha y la segunda el único contacto de prueba admitido. El inspector se ejecuta durante 600 segundos por defecto. Puedes ajustar el intervalo o terminar con **Ctrl+C**.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run studio -- inspect-incoming --seconds 600
```

1. Espera **Inspector listo**. Desde el teléfono del contacto autorizado, envía un sticker convencional y reenvía un Sound Sticker de la PoC 01. Comprueba que el segundo aún suena.
2. Crea un paquete convencional con tres stickers y compártelo desde la bandeja con la cuenta que escucha. Puedes usar **Sticker Studio** como nombre para que el inspector muestre ese texto fijo. Anota plataforma, versión, si el receptor ve el paquete y si puede añadirlo.
3. Intenta agregar un Sound Sticker animado de la PoC 01 a un paquete animado. WhatsApp documenta que todos los stickers de un paquete animado deben tener esa modalidad. Si la opción aparece, comparte el paquete y prueba el sticker instalado desde la bandeja del receptor. Eso distingue la reproducción desde el paquete de la reproducción del mensaje original reenviado. Si WhatsApp ofrece una opción distinta o rechaza el sticker, registra lo que muestra.

[Instrucciones oficiales para crear y compartir un paquete](https://faq.whatsapp.com/1056840314992666/)

La CLI se limita a notificaciones entrantes posteriores al inicio desde el chat directo autorizado. Acepta el identificador de número telefónico y las asociaciones LID verificadas. Obtiene el resumen de los bytes tras el descifrado de Baileys y verifica la identidad al publicar el reporte. Identifica los informes como `wire previo a WAProto` o `WAProto reconstruido`. Solo el primero preserva los campos desconocidos. Las salidas contienen números y tipos de campo, recuentos, metadatos estructurales y presencia de referencias. Omite valores de claves, hashes, URLs, rutas, identificadores, números telefónicos y textos arbitrarios. Una posible referencia de audio sin esquema está etiquetada como candidata a partir de su forma. La sesión sigue gestionando los acuses de recepción de WhatsApp.

## Importación local y decisión

| Canal | Estado para paquetes con audio |
| --- | --- |
| Archivo descargable / MIME | Sin contrato público comprobado. La PoC 02 ensayó la convención de terceros `.wastickers`. `StickerPackMessage` es un tipo del chat, sin asociación pública a un archivo local. |
| Deep link | Los enlaces documentados abren un chat o el mecanismo visual de integración. Falta un enlace público que instale un paquete externo con audio. |
| Android | El intent `com.whatsapp.intent.action.ENABLE_STICKER_PACK` indica el paquete y su `ContentProvider`. La API de ejemplo expone el manifiesto visual, el WebP y la portada. Carece de un campo publicado para la pista sonora. |
| iOS | El ejemplo oficial pasa JSON visual mediante `UIPasteboard` y `whatsapp://stickerPack`. La hoja Compartir puede entregar un archivo a un importador, y este necesita un contrato para transmitir el audio a WhatsApp. |
| API oficial | La petición oficial #1163 señala que la API de terceros con audio está en la hoja de ruta. Meta enumera los sticker packs como no soportados por Cloud API. La app oficial WhatsApp Stickers instala desde su catálogo. Falta un contrato público para archivos locales con audio. |

[Integración Android](https://github.com/WhatsApp/stickers/blob/main/Android/README.md) · [Integración iOS](https://github.com/WhatsApp/stickers/blob/main/iOS/README.md) · [Solicitud de audio #1163](https://github.com/WhatsApp/stickers/issues/1163) · [Comparación oficial de Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-vs-onprem/) · [App oficial WhatsApp Stickers](https://faq.whatsapp.com/1889341082809248/)

La implementación del generador nativo queda condicionada a una muestra compartida que conserve el sonido y permita identificar cómo se asocia cada pista. La PoC 01 sigue siendo la ruta validada para la entrega individual. El frontend sigue en pausa.
