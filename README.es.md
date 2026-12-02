# Sticker Studio

Convierte imágenes, GIF y videos en stickers estáticos, animados o con audio. Recorta el medio, ajusta la imagen, añade texto y símbolos, guarda proyectos en el navegador y descarga archivos.

```powershell
npm.cmd ci
npm.cmd run dev
```

Abre [la aplicación local](http://127.0.0.1:5173). Necesitas Node.js 22.12 o posterior y FFmpeg/FFprobe 9.x con `libwebp`, `libopus`, `libx264` y `drawtext`. La versión 24 de Node y FFmpeg 9.1 sirven como referencia de las pruebas.

La vinculación temporal usa tu propia cuenta y requiere habilitarla en la configuración. Las credenciales web viven en memoria. La importación de paquetes con sonido sigue sin demostrarse. Los enlaces de YouTube y TikTok pueden comprobarse y ofrecer metadatos cuando se habilita el proveedor. La carga manual admite archivos que tienes permiso de usar.

[Instalación](docs/INSTALLATION.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Licencias](docs/LICENSE-AUDIT.md) · [README](README.md)
