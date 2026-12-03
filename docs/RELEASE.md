# Publicaciones de Sticker Studio

`v0.1.2-alpha` corrige la sincronización de Playwright y documenta la entrega del proyecto a la comunidad. Es una prerelease de código fuente. El repositorio queda abierto a contribuciones, sin garantía de mantenimiento activo ni soporte. [Repositorio](https://github.com/yodavid1992/sticker-studio) · [Cambios](../CHANGELOG.md) · [Diagnóstico de CI](CI.md) · [Issues](https://github.com/yodavid1992/sticker-studio/issues)

## Alcance de la alpha

La integración web de WhatsApp sigue siendo experimental y está deshabilitada por defecto. La CLI verificó el reenvío con sonido. Quedan pendientes la validación con teléfonos desde el editor web y la importación de paquetes que conserven el audio. YouTube y TikTok admiten consulta opcional de metadatos y carga manual de una copia autorizada. [Informe de validación](ALPHA-REPORT.md)

La imagen Docker se utiliza en CI para verificar el código. La publicación de imágenes y binarios queda pendiente del inventario, la entrega del código fuente correspondiente y los avisos que exige cada artefacto. El código original usa GPL-3.0-only. [Auditoría de licencias](LICENSE-AUDIT.md)

## Verificación antes de publicar

Comprueba el remoto, revisa los cambios preparados y ejecuta la auditoría de secretos y las pruebas descritas en [Instalación](INSTALLATION.md). Para una prerelease, verifica `Verify Sticker Studio` tanto en `main` como en la etiqueta del mismo commit. Publica la release de código fuente cuando hayan pasado ambas ejecuciones. Conserva las etiquetas y publicaciones anteriores. [Publicaciones en GitHub](https://github.com/yodavid1992/sticker-studio/releases)
