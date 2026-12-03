# Sticker Studio

[![Licencia GPL-3.0-only](https://img.shields.io/badge/licencia-GPL--3.0--only-blue)](LICENSE)

Convierte imágenes, GIF y videos en stickers estáticos, animados o con audio. Recorta el medio, ajusta la imagen, añade texto y símbolos, guarda proyectos en el navegador y descarga archivos.

Sticker Studio es un proyecto experimental abierto a contribuciones de la comunidad. Con esta alpha termina la participación activa del autor. El mantenimiento, el soporte y las futuras versiones quedan sin garantía. [Issues de la comunidad](https://github.com/yodavid1992/sticker-studio/issues)

```powershell
npm.cmd ci
npm.cmd run dev
```

Abre [la aplicación local](http://127.0.0.1:5173). Necesitas Node.js 22.12 o posterior y FFmpeg/FFprobe 9.x con `libwebp`, `libopus`, `libx264` y `drawtext`. La versión 24 de Node y FFmpeg 9.1 sirven como referencia de las pruebas.

La vinculación temporal usa tu propia cuenta y requiere habilitarla en la configuración. Las credenciales web viven en memoria. La importación de paquetes con sonido sigue sin demostrarse. Los enlaces de YouTube y TikTok pueden comprobarse y ofrecer metadatos cuando se habilita el proveedor. La carga manual admite archivos que tienes permiso de usar.

[Instalación](docs/INSTALLATION.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Licencias](docs/LICENSE-AUDIT.md) · [README](README.md)

## Licencia

El código original de Sticker Studio se licencia bajo la Licencia Pública General de GNU, únicamente en su versión 3 (`GPL-3.0-only`). Los componentes de terceros conservan sus licencias y avisos originales. La distribución de imágenes Docker, binarios y otros artefactos compilados queda pendiente del cumplimiento documentado para cada artefacto.

[Texto completo de GPLv3](LICENSE) · [Avisos de terceros](THIRD_PARTY_NOTICES.md) · [Auditoría y obligaciones de distribución](docs/LICENSE-AUDIT.md)
