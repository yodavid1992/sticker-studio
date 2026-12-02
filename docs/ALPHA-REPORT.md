# Sticker Studio 0.1.0 · Informe técnico

Evaluación local del 1 de diciembre de 2026. El editor web genera, previsualiza, guarda y exporta stickers. Las tres pruebas de concepto anteriores siguen disponibles desde la CLI. La alpha queda pendiente de la prueba real de WhatsApp desde el editor y de resolver los requisitos de distribución.

## Arquitectura

| Ruta | Responsabilidad |
| --- | --- |
| `apps/web` | React, TypeScript, Vite y Tailwind. Interfaz EN/ES, edición, WaveSurfer, biblioteca IndexedDB y panel de WhatsApp. |
| `apps/api` | Express, control de propiedad y CSRF, archivos temporales, cola limitada, REST y SSE. |
| `packages/shared` | Contratos de editor, medios, tareas, entrega y sesión con Zod. |
| `packages/media-engine` | Inspección de contenedor y codecs, FFprobe, filtros y generación con FFmpeg. |
| `packages/media-providers` | Enlaces permitidos de YouTube y TikTok, oEmbed opcional y alternativa local. |
| `packages/whatsapp-engine` | Sesiones independientes en memoria, vinculación con Baileys 7.0.0-rc14, reuso del protocolo de la CLI y seguimiento de entrega. |
| `src`, `test` | CLI y pruebas de las PoC, inspección y formatos experimentales. |
| `tests`, `infrastructure`, `.github` | Verificación de API y navegador, contenedor, proxy opcional y automatización de CI. |

Se incorporaron i18next, Zustand, Lucide, Radix UI, Manrope, WaveSurfer, libphonenumber-js, ipaddr.js, Express, Multer, Zod, Vitest, Supertest y Playwright. El WebP y el audio conservan su cifrado independiente al construir el mensaje nativo. La identidad visual, el icono y el sonido sintético forman parte de la aplicación.

## Estado por función

| Función | Estado | Evidencia y alcance |
| --- | --- | --- |
| Carga local y editor de imagen | Implementada y probada | Carga, inspección, texto, símbolos, vista generada y exportación. |
| Carga y recorte de GIF y MP4 | Implementada y probada | Fuentes sintéticas de tres segundos. La API produce WebP con múltiples fotogramas y EXIF. |
| Audio independiente y exportación | Implementada y probada | WAV sintético con recorte y filtro, Ogg Opus mono 48 kHz, MP3, GIF y MP4. |
| Herramientas de edición visual y sonora | Implementada con pruebas parciales | Ajustes interactivos y render final. Equivalencia visual y sonora de todos los efectos y captura con cámaras y micrófonos físicos pendiente. |
| Biblioteca y formato de proyecto | Implementada con pruebas parciales | Persistencia y navegación probadas en navegador. Hace falta ampliar la cobertura de duplicado y reimportación de archivos grandes. |
| Paquetes convencionales | Implementada y probada | API genera y descarga el ZIP. Matriz de instalación de paquetes en apps de terceros pendiente. |
| YouTube y TikTok | Implementada con pruebas parciales | Validación de URL, bloqueo de destinos privados y alternativa local probados. oEmbed real depende de configuración y disponibilidad externa. |
| Descarga remota de medios y yt-dlp | Pendiente | Los proveedores exponen metadatos autorizados. La opción de yt-dlp detecta versión de un binario local. |
| Envío CLI de un Sound Sticker | Implementada y probada | El receptor confirmó el icono, favoritos, reproducción y sonido tras reenviar en la PoC 01. |
| Panel web de WhatsApp | Implementada sin validación funcional | Código real mediante Baileys al habilitar el módulo, confirmación por envío y estados. La prueba con teléfono requiere autorización separada. |
| Aislamiento y expiración de WhatsApp | Implementada con pruebas parciales | Aislamiento y expiración probados sin red. Revocación en Dispositivos vinculados, reconexión y recibos requieren prueba real. |
| Paquete nativo o `.wastickers` con audio utilizable en WhatsApp | Experimental | PoC 02 y PoC 03 documentan las pruebas y los límites observados. |
| Licencia del código original | Implementada | GPL-3.0-only adoptada después de las pruebas de la alpha. |
| Distribución de artefactos | Bloqueada | Pendiente el cumplimiento documentado para imágenes y binarios. En la evaluación inicial aún no había historial Git local verificable. |

## Rendimiento local

Node.js 24.14.0 y FFmpeg/FFprobe 9.1 en Windows. Insumos sintéticos, texto sobre la ilustración de demostración y tono de 440 Hz cuando corresponde. Los tiempos pertenecen a una sola corrida por formato y corresponden a la métrica de tarea de la API.

| Resultado | Duración solicitada | Tiempo | WebP | Ogg |
| --- | ---: | ---: | ---: | ---: |
| Estático | Un fotograma | 1 560 ms | 55 784 B | — |
| Animado | 2 s | 2 002 ms | 54 012 B | — |
| Con audio | 2 s | 2 469 ms | 54 012 B | 8 399 B |

El componente multimedia limita concurrencia y entradas y aplica degradación de calidad y FPS dentro del presupuesto WhatsApp. La fuente visual fija de esta medición no representa una animación de alta complejidad. El caso automatizado con GIF y MP4 sí incluye movimiento.

## Pruebas y auditoría

- Ocho pruebas de las PoC y siete pruebas de integración con archivos reales sintéticos aprobadas. Se verificaron las compilaciones web y API, lint y TypeScript.
- El flujo de carga, texto, símbolo, exportación WebP y biblioteca pasó en los cuatro perfiles Playwright de producción, Chromium, Chromium móvil emulado, Firefox y WebKit. Se corrigió el almacenamiento de archivos en IndexedDB usando bytes y metadatos. Los proyectos existentes conservan compatibilidad de lectura.
- Docker Compose arrancó la imagen local y alcanzó el estado saludable. Se comprobaron la página inicial, la configuración predeterminada de capacidades, FFprobe 9.1 y los codificadores `libwebp_anim` y `libopus`. Contra la instancia del contenedor pasaron cinco escenarios de navegador. La prueba de reproducción tuvo alcance Chromium y se omitió deliberadamente en los otros tres perfiles.
- En modo desarrollo con PowerShell pasaron los dos escenarios de Chromium. Se ajustó la espera de Playwright para comprobar que Vite pudiera alcanzar la API antes de iniciar el navegador.
- Chromium dibujó la forma de onda y reprodujo el resultado sonoro de la demo. Se corrigió la lectura del archivo por WaveSurfer bajo la política de seguridad de producción. La captura adicional tras consumir cinco generaciones en el contenedor agotó la espera de la vista previa. Las capturas finales con forma de onda y audio se verificaron con la compilación de Windows en una ejecución separada.
- Se comprobó el ancho de la vista móvil emulada. La validación del sonido en teléfonos se registró únicamente para la CLI de la PoC 01.
- La compilación conserva avisos de Rollup sobre anotaciones de Zod y un fragmento principal de 525 kB sin comprimir. Docker informa sobre el mantenimiento de ESLint 9 y scripts de instalación de dependencias. Ningún aviso detuvo la compilación.
- La auditoría npm reportó cero vulnerabilidades conocidas en el lock de la aplicación. Se actualizó i18next al corregir la alerta detectada durante el desarrollo.
- Gitleaks 8.30.1 no encontró secretos en el árbol escaneado. La carpeta carece de `.git`, por lo que la revisión de historial se aplaza.
- El workflow CI incluye verificaciones de aplicación, construcción de Docker, navegadores, auditoría y escaneo. CodeQL queda preparado para activación manual en un repositorio elegible. [Requisitos de CodeQL](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configuring-advanced-setup-for-code-scanning)
- Baileys es una integración no oficial y puede cambiar o dejar de funcionar. Para el despliegue, las sesiones son efímeras. Un reinicio invalida la sesión local y puede requerir revocar el dispositivo desde el teléfono.

[Auditoría de licencias y dependencias de distribución](LICENSE-AUDIT.md) · [Modelo de seguridad](SECURITY-ARCHITECTURE.md) · [Compatibilidad de las PoC](COMPATIBILITY-MATRIX.md)

## Instalación y capturas

```powershell
npm.cmd ci
npm.cmd run dev
```

El editor de desarrollo escucha en `http://127.0.0.1:5173`. Ejecuta `npm.cmd run build` y `npm.cmd run start` para servir la aplicación compilada desde la API. Para validar usa `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test`, `npm.cmd run test:api` y `npm.cmd run test:e2e`. Los medios de prueba requieren FFmpeg/FFprobe en el PATH o las variables descritas en instalación.

[Instalación](INSTALLATION.md) · [Despliegue](DEPLOYMENT.md) · [Inicio](screenshots/landing.png) · [Editor](screenshots/editor.png) · [Móvil](screenshots/mobile.png)

La [ilustración de demostración](../apps/web/public/sound-mascot.webp) se generó con ImageGen integrado a partir de una mascota original de color violeta con audífonos, una guitarra y un contorno de sticker. Las capturas se tomaron de la compilación ejecutada en loopback con archivos sintéticos.

## Validación necesaria para la publicación

Realizar una prueba web con números autorizados y verificar vinculación, icono, reproducción, favoritos, reenvío con audio y revocación en el teléfono. Completar los avisos y la entrega del código fuente correspondiente para los artefactos que se quieran distribuir. Revisar el historial del repositorio antes de la publicación correspondiente.
