# Sticker Studio

[![Licencia GPL-3.0-only](https://img.shields.io/badge/licencia-GPL--3.0--only-blue)](LICENSE)

<img src="apps/web/public/mark.svg" width="64" height="64" alt="Logotipo de Sticker Studio">

Editor web autoalojado de stickers estáticos, animados y con audio. Recorta archivos locales, añade texto y símbolos, exporta resultados y guarda proyectos en el navegador. La integración experimental con WhatsApp usa una sesión temporal de la cuenta que el usuario vincula. Está deshabilitada por defecto.

Sticker Studio es un proyecto experimental abierto a contribuciones de la comunidad. Con esta alpha termina la participación activa del autor. El mantenimiento, el soporte y las futuras versiones quedan sin garantía. [Issues de la comunidad](https://github.com/yodavid1992/sticker-studio/issues)

[English README](README.en.md) · [Instalación](docs/INSTALLATION.md) · [API](docs/API.md) · [Informe de validación](docs/ALPHA-REPORT.md)

## Ejecutar la aplicación web

Con Node.js 22.12 o posterior, FFmpeg y FFprobe, instala las dependencias y arranca el editor. Para leer WebP animado usa FFmpeg 9.1 o una compilación compatible.

```powershell
npm.cmd ci
npm.cmd run dev
```

Abre [el editor local](http://127.0.0.1:5173). En Linux y macOS usa `npm`. También puedes ejecutar `docker compose up --build` y abrir [el servicio local](http://127.0.0.1:3000).

![Captura de la página de inicio de Sticker Studio](docs/screenshots/landing.png)

[Editor](docs/screenshots/editor.png) · [Vista móvil](docs/screenshots/mobile.png)

## Funciones y formatos

- Importa PNG, JPEG, GIF, WebP, videos MP4, MOV y WebM, y archivos de audio compatibles.
- Recorta video y audio, ajusta la imagen y añade texto, símbolos y efectos.
- Descarga WebP, PNG, GIF, MP4, MP3 u Ogg según el tipo de sticker.
- Organiza proyectos locales en el navegador, exporta archivos editables `.stickerstudio` y crea paquetes visuales `.wastickers`.
- Consulta enlaces compatibles de YouTube o TikTok cuando habilites sus proveedores de metadatos. La carga local está disponible si cuentas con una copia autorizada.

[Arquitectura](docs/ARCHITECTURE.md) · [Motor multimedia](docs/MEDIA-ENGINE.md) · [Proveedores](docs/MEDIA-PROVIDERS.md)

## Configuración y seguridad

Usa [.env.example](.env.example) como referencia. La interfaz y la API de producción comparten origen. Los archivos que procesa el servidor tienen caducidad. La biblioteca vive en IndexedDB y las credenciales temporales de WhatsApp viven en memoria.

[Despliegue](docs/DEPLOYMENT.md) · [Integración con WhatsApp](docs/WHATSAPP-INTEGRATION.md) · [Privacidad](docs/PRIVACY.md) · [Seguridad](SECURITY.md)

### Estado de la integración

El envío nativo y el reenvío con sonido se confirmaron en la CLI de la PoC 01. La validación con una cuenta real desde el editor web sigue pendiente. Los paquetes convencionales `.wastickers` incluyen los recursos visuales. Para conservar el audio y los ajustes en el editor, exporta un proyecto `.stickerstudio`.

[Hoja de ruta](ROADMAP.md) · [Contribuciones](CONTRIBUTING.md) · [Licencias](docs/LICENSE-AUDIT.md) · [Preparación de la publicación](docs/RELEASE.md)

## PoC 03 · Paquetes nativos en el chat

`inspect-incoming` escucha temporalmente el chat de pruebas autorizado con la sesión existente. Compara stickers y paquetes entrantes mediante reportes estructurales sin imprimir valores privados. El esquema de Baileys distingue el paquete de stickers del mensaje con audio individual. La prueba de un paquete nativo que conserve el audio sigue pendiente. [Investigación y procedimiento](docs/POC-03-NATIVE-SOUND-PACKS.md)

## PoC 02 · Paquetes descargables

Sticker Studio puede generar un `.wastickers` de control y tres paquetes experimentales con audio a partir de un video local. Los comandos `pack`, `inspect-pack` y `compare-packs` funcionan sin iniciar una sesión de WhatsApp. En el iPhone probado, las variantes por nombre y por manifiesto permitieron enviar stickers importados, sin reproducción de sonido. La variante RIFF no mostró el icono de audio. La importación con audio sigue sin demostrarse.

```powershell
npm.cmd run studio -- pack .\video.mp4 --seconds 5 --variant all
npm.cmd run studio -- inspect-pack .\out\poc02\01-standard.wastickers
npm.cmd run studio -- compare-packs .\reference.wastickers .\out\poc02\02-audio-sidecar.wastickers
```

[Procedimiento de importación y resultados](docs/POC-02-SOUND-STICKER-PACK.md) · [Formatos investigados](docs/WASTICKERS-FORMAT.md) · [Matriz de compatibilidad](docs/COMPATIBILITY-MATRIX.md)

## PoC 01 · Envío nativo

Prueba de concepto de un sticker nativo de WhatsApp con audio. Se verificaron en local la conversión de video, GIF e imagen, el cifrado de los dos recursos y su serialización como un único mensaje. La primera prueba en WhatsApp confirmó la viabilidad del envío para las cuentas y los clientes utilizados. El sticker mostró el icono de audio, se reprodujo, se pudo guardar en favoritos y conservó el sonido al reenviarlo.

## Instalación y prueba local

Instala Node.js 22.12 o posterior y una versión de FFmpeg con los codificadores `libwebp_anim` y `libopus`. Ten `ffmpeg` y `ffprobe` en `PATH`, o configura `FFMPEG_PATH` y `FFPROBE_PATH` con las rutas a los ejecutables. La prueba local se ejecutó en Windows con Node.js 24.14.0 y FFmpeg/FFprobe 9.1. Los ejemplos usan `npm.cmd` en PowerShell. En macOS o Linux usa `npm`.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run studio -- prepare .\clip.mp4
npm.cmd run studio -- prepare .\animacion.gif --audio .\sonido.wav
npm.cmd run studio -- prepare .\foto.png --audio .\sonido.wav --seconds 3
```

`prepare` escribe `sticker.webp` y `audio.ogg` bajo `out/` o en el directorio nuevo indicado por `--out`. El video aporta su primera pista de audio por defecto. `--audio` permite usar una pista independiente con video, GIF o imagen. FFmpeg centra el contenido en 512 × 512 con relleno transparente. Si la fuente visual es más corta que el audio externo, se mantiene el último fotograma. Un GIF se lee una sola vez en la conversión y el WebP resultante tiene reproducción en bucle.

El recorte admite `--seconds` de 1 a 10, con 5 s por defecto. FFmpeg genera mono Ogg Opus a 32 kbps CBR y 48 kHz. El bitrate del archivo reportado por FFprobe incluye la sobrecarga Ogg. Si el WebP supera 500 000 bytes con metadatos, se reducen FPS y calidad. Si sigue por encima, se solicita un recorte menor. El audio se limita a 1 000 000 bytes. Son límites conservadores de esta prueba, adoptados a partir de la guía de open-wa y de las observaciones de la comunidad. [Guía de medios de open-wa](https://openwa.dev/docs/guides/media) · [Informe de interoperabilidad en Baileys](https://github.com/WhiskeySockets/Baileys/issues/2932)

## Envío y validación en WhatsApp

En una terminal local privada, sustituye los dos valores por números internacionales con solo dígitos. Usa una cuenta emisora dedicada y un destinatario de pruebas que haya autorizado el envío. Conviene que ambos tengan WhatsApp actualizado y un chat de pruebas ya establecido.

```powershell
$env:STICKER_STUDIO_TEST_SENDER = '<numero-de-la-cuenta-dedicada>'
$env:STICKER_STUDIO_TEST_RECIPIENT = '<numero-del-destinatario-autorizado>'
npm.cmd run studio -- link
npm.cmd run studio -- send .\clip.mp4 --seconds 3
# Para probar la segunda ruta de entrada
npm.cmd run studio -- send .\foto.png --audio .\sonido.wav --seconds 3
```

Durante `link`, introduce el código efímero en **Dispositivos vinculados → Vincular con el número de teléfono** desde el teléfono de la cuenta dedicada. Mantén el código y los archivos de sesión en tu equipo. `send` verifica la cuenta y el destinatario, carga el WebP y el Opus por separado y hace un solo `relayMessage` por invocación. El ID y el recibo que muestra la CLI permiten correlacionar el intento con el chat. Si se agota la espera, revisa el chat antes de repetir el comando para evitar duplicados.

| Comprobación | Criterio de aprobación | Resultado |
| --- | --- | --- |
| Conversión local | 512 × 512, RIFF animado con EXIF, Ogg Opus mono | Probada con MP4, GIF + WAV y PNG + WAV sintéticos |
| Carga y Protobuf local | Dos recursos cifrados, un solo mensaje con campos 134 y 26 | Probada con una función de carga simulada y el cifrado real de Baileys |
| Transporte real | El servidor confirma un solo mensaje y hay recibo de entrega | Confirmado |
| Renderizado | El receptor ve el sticker y el icono de audio | Confirmado por el operador |
| Animación | La animación se reproduce en el teléfono receptor | Confirmado por el operador |
| Reproducción original | Al tocar el icono del sticker recibido se escucha el clip esperado | Confirmado por el operador |
| Favoritos | El receptor puede guardar el sticker en favoritos | Confirmado por el operador |
| Reenvío | El receptor puede reenviar el sticker | Confirmado por el operador |
| Audio tras el reenvío | Al tocar el icono del reenviado se escucha el clip esperado | Confirmado por el operador |

La prueba funcional de la CLI quedó completada para los clientes utilizados.

### Primera prueba con el video de la cuenta de pruebas

El video duraba 30,465 s y contenía H.264 de 1920 × 1080 a 25 FPS y una pista AAC estéreo de 44,1 kHz. La ejecución de `prepare` para cinco segundos tomó 7,725 s de pared, incluido el arranque de la CLI.

| Recurso | Resultado verificado |
| --- | --- |
| WebP | 11 508 bytes. Lienzo de 512 × 512, siete fotogramas VP8, 4,999 s de animación y bucle continuo. EXIF con **Sticker Studio** como paquete y autor. |
| Audio | 20 630 bytes. Ogg Opus mono de 48 kHz y 5,0065 s de duración de contenedor. Paquetes de 80 bytes por cada 20 ms de audio completo, equivalentes a 32 kbps CBR. |

La CLI registra el procesamiento, la conexión autenticada, el tiempo de cada carga y el tiempo de `relayMessage`. Reporta por separado el acuse del servidor y el recibo de entrega. El icono, la reproducción, los favoritos y la conservación del audio al reenviar requieren comprobación en el teléfono.

El primer intento de vinculación generó un código temporal y terminó con una desconexión 408 antes de completar la firma de la sesión. La CLI se ajustó para limpiar la identidad provisional después de una vinculación incompleta y descartar el código al cerrar la conexión. El segundo intento produjo una sesión firmada. WhatsApp devolvió el identificador telefónico mexicano con el prefijo heredado `521`, por lo que se añadió una comparación que conserva los diez dígitos nacionales y verifica el dominio telefónico. La reconexión se autenticó en 1,930 s en la comprobación con `link --hold`, y el operador confirmó que el teléfono emisor mostraba el dispositivo activo.

La CLI también filtra los mensajes de diagnóstico de `libsignal` que incluyen objetos con datos de sesión. El seguimiento del envío conserva solo métricas y estados de transporte.

| Fase del primer envío real | Tiempo medido | Resultado |
| --- | ---: | --- |
| Procesamiento multimedia | 2 470 ms | Se regeneró el par verificado de WebP y Opus |
| Conexión | 1 073 ms | Sesión autenticada |
| Carga independiente del WebP | 351 ms | Completada |
| Carga independiente del Ogg Opus | 94 ms | Completada |
| `relayMessage` | 613 ms | Un solo envío, con acuse del servidor y confirmación de entrega |

Pasaron `npm run check` y las dos pruebas automatizadas. El operador confirmó que el sticker se recibió, mostró el icono de audio, se reprodujo, se pudo guardar y conservó el audio tras el reenvío.

## Protocolo y compatibilidad

```text
Message.audioStickerMessage                         campo 134
└── FutureProofMessage.message                      campo   1
    └── Message.stickerMessage                      campo  26
        ├── metadatos y referencia del WebP          campos estándar
        ├── entero observado con valor 0             campo  24
        └── StickerMessage.audioMessage             campo  26
            └── referencia del Ogg Opus              AudioMessage
```

- El esquema de `baileys@7.0.0-rc14` contiene `FutureProofMessage`, `StickerMessage` y `AudioMessage`. Su codificador y decodificador generados omiten las dos extensiones de Sound Sticker. El adaptador mantiene `stickerMessage` visible a `relayMessage` para clasificar la stanza como `mediatype="sticker"` y lo sustituye por el contenedor 134 al codificar. La prueba recorre la ruta `encodeWAMessage` de Baileys, también para `deviceSentMessage`, y deserializa el resultado leyendo las extensiones y delegando el resto a WAProto. La CLI se limita al envío y a la comprobación del payload generado. [Esquema rc14](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/WAProto/WAProto.proto) · [Clasificación y relay](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/src/Socket/messages-send.ts) · [Capturas y experimento de envío](https://github.com/WhiskeySockets/Baileys/issues/2932)
- Cada llamada a `prepareWAMessageMedia` deriva sus claves a partir de una clave multimedia aleatoria independiente. Baileys carga los bytes cifrados mediante `waUploadToServer` y devuelve la URL, `directPath`, hashes y longitud de cada recurso. El audio usa `audio/ogg; codecs=opus` con `ptt` ausente. El campo 25 se omite, igual que `streamingSidecar` y `waveform`. Su compatibilidad exacta queda sujeta a la prueba en los teléfonos. [Preparación de medios en Baileys](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/src/Utils/messages.ts) · [Cifrado de medios](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/src/Utils/messages-media.ts) · [Referencia de raditted](https://github.com/raditted/whatsapp-sound-sticker/blob/main/src/sticker.js)
- El audio se referencia desde Protobuf. El archivo WebP usa RIFF con `VP8X`, `ANIM` y `ANMF`. El bloque `EXIF` lleva JSON UTF-8 en la etiqueta TIFF `0x5741`, con **Sticker Studio** como paquete y autor. El adaptador actualiza el indicador EXIF de `VP8X`, la longitud RIFF y el relleno de los bloques impares. Una imagen fija se representa como una animación de un fotograma cuando `libwebp_anim` la colapsa. [Especificación RIFF/WebP](https://developers.google.com/speed/webp/docs/riff_container) · [Convención EXIF observada](https://github.com/raditted/whatsapp-sound-sticker/blob/main/src/exif.js)
- El lockfile fija el paquete npm `baileys` en `7.0.0-rc14`. La referencia de raditted usa la publicación `@whiskeysockets/baileys` del mismo RC con un parche sobre WAProto en `postinstall`. Esta CLI aplica el adaptador en memoria y solo marca los stickers que construye. La línea 6.x, otros RC y futuras versiones con soporte nativo requieren verificación propia del esquema, la clasificación y los clientes. open-wa aporta otra referencia funcional de `sendSticker` con audio y documenta que clientes sin la función pueden mostrar únicamente la animación. [Versiones de Baileys](https://github.com/WhiskeySockets/Baileys/releases) · [Paquete de referencia](https://github.com/raditted/whatsapp-sound-sticker/blob/main/package.json) · [Guía de open-wa](https://openwa.dev/docs/guides/media)

## Sesión y riesgos

- En Windows la sesión se guarda en `%LOCALAPPDATA%\Sticker Studio\whatsapp-session`. En otros sistemas se guarda en `~/.sticker-studio/whatsapp-session`. La CLI comprueba que la sesión quede fuera del proyecto. Baileys guarda credenciales y claves en archivos JSON sin cifrado de aplicación. Mantén los permisos del perfil de usuario, excluye la carpeta de sincronizaciones y copias compartidas y revoca el dispositivo vinculado al terminar la prueba. `active.lock` impide que dos ejecuciones usen el mismo estado. Si una ejecución se interrumpe por la fuerza, elimina solo ese archivo después de confirmar que el proceso terminó.
- Baileys usa una integración no oficial de WhatsApp Web. Los términos de WhatsApp restringen ciertos accesos y usos automatizados. Hay riesgo de restricción de cuenta, cambios de protocolo, caducidad de referencias multimedia o diferencias ligadas al despliegue de la función. Este experimento se limita a pruebas consentidas con una cuenta dedicada y el contenido de prueba previsto. [Términos de WhatsApp](https://www.whatsapp.com/legal/terms-of-service) · [Proyecto Baileys](https://github.com/WhiskeySockets/Baileys)

## Licencias

El código original de Sticker Studio se distribuye bajo la **Licencia Pública General de GNU, únicamente en su versión 3** (`GPL-3.0-only`). Cada componente de terceros conserva su licencia y sus avisos originales. La distribución de imágenes Docker, binarios y otros artefactos compilados queda pendiente del cumplimiento documentado para cada artefacto.

[Texto completo de GPLv3](LICENSE) · [Avisos de terceros](THIRD_PARTY_NOTICES.md) · [Auditoría y obligaciones de distribución](docs/LICENSE-AUDIT.md)

| Componente | Licencia declarada y alcance |
| --- | --- |
| Baileys `7.0.0-rc14` | MIT. [Licencia](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/LICENSE) |
| `libsignal` `6.0.0`, transitiva de Baileys | GPLv3, declarada como `GPL-3.0` en el paquete instalado. Compatible con la versión adoptada para Sticker Studio. Su redistribución requiere conservar sus avisos y ofrecer el código fuente correspondiente. [Repositorio de WhiskeySockets](https://github.com/WhiskeySockets/libsignal-node) |
| Pino, Protobuf.js, TypeScript y `@types/node` | MIT, BSD-3-Clause, Apache-2.0 y MIT, respectivamente. `package-lock.json` registra versiones y declaraciones de licencia de las dependencias resueltas. El lockfile también incluye binarios opcionales de Sharp con obligaciones propias según la plataforma. |
| FFmpeg y FFprobe | LGPL-2.1 o posterior en la configuración base, con GPL según las opciones de compilación. La CLI invoca los ejecutables instalados. Para redistribuirlos, revisa la compilación exacta y sus avisos. [Licencia y configuración](https://ffmpeg.org/legal.html) |
| `raditted/whatsapp-sound-sticker` | El repositorio y su manifiesto no muestran una licencia explícita. Se consultó como referencia de interoperabilidad y la implementación de esta CLI es propia. [Repositorio](https://github.com/raditted/whatsapp-sound-sticker) |
| open-wa | Referencia documental. El manifiesto del monorepo indica Apache-2.0 y el `LICENSE.md` raíz contiene H-DNH 1.1. La documentación describe además licencias de funciones. Verifica el paquete y la versión si lo incorporas. [Manifiesto](https://github.com/open-wa/wa-automate-nodejs/blob/master/package.json) · [LICENSE.md](https://github.com/open-wa/wa-automate-nodejs/blob/master/LICENSE.md) · [Licencias de funciones](https://openwa.dev/docs/licensing/licensed-features) |
