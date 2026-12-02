# Publicación prevista de v0.1.0-alpha

## Notas de versión

Sticker Studio incorpora un editor web bilingüe y autoalojado para crear stickers estáticos, animados y con audio. Incluye recorte, texto, símbolos, controles de audio, proyectos locales y exportación de paquetes visuales convencionales. Las PoC de la CLI siguen disponibles.

La integración de WhatsApp es experimental y está desactivada por defecto. La PoC de CLI verificó el reenvío con audio. El uso de cuentas reales con el editor web y la importación de paquetes con sonido siguen pendientes. YouTube y TikTok admiten consulta opcional de metadatos y carga manual de una copia autorizada.

[Hallazgos y mediciones](ALPHA-REPORT.md) · [Cambios](../CHANGELOG.md) · [Revisión de licencias](LICENSE-AUDIT.md)

## Datos del repositorio

- Nombre `sticker-studio`
- Descripción “Open-source sticker creator with video editing, audio extraction, animated stickers and experimental native WhatsApp Sound Sticker support.”
- Temas `stickers`, `sticker-maker`, `sound-stickers`, `whatsapp`, `webp`, `opus`, `ffmpeg`, `yt-dlp`, `react`, `typescript`, `nodejs`, `open-source`, `video-editor`, `audio-editor`, `self-hosted`, `docker`

Git está disponible localmente y el repositorio tiene historial y un remoto `origin` configurado. GitHub CLI no está disponible en el entorno de evaluación.

## Publicación manual tras las aprobaciones

Usa el repositorio designado por el titular una vez concluida la prueba real y revisados el árbol y su historial. El código original se licencia bajo GPL-3.0-only. Para publicar artefactos, verifica las obligaciones de [distribución](LICENSE-AUDIT.md). Inspecciona el destino, los archivos preparados y la rama antes de publicar.

```sh
git status --short
git remote -v
git diff --cached --name-only
gitleaks git . --redact=100
```

Con GitHub CLI autenticada en la cuenta que debe administrar el repositorio, usa los siguientes comandos para crear el repositorio cuando corresponda, publicar la rama aprobada y crear la prerelease. Si existe un repositorio, conserva su historial y usa el remoto designado.

```sh
gh auth status
gh repo create OWNER/sticker-studio --public --description "Open-source sticker creator with video editing, audio extraction, animated stickers and experimental native WhatsApp Sound Sticker support."
# Configura origin solo en un repositorio local sin remoto.
git remote add origin https://github.com/OWNER/sticker-studio.git
git push origin main
git tag -a v0.1.0-alpha -m "Sticker Studio v0.1.0-alpha"
git push origin v0.1.0-alpha
gh release create v0.1.0-alpha --repo OWNER/sticker-studio --prerelease --verify-tag --notes-file CHANGELOG.md
```

Tras resolver la distribución del contenedor y obtener autorización separada, la imagen local puede etiquetarse para GHCR. El workflow de CI solo construye la imagen.

```sh
docker tag sticker-studio-studio:latest ghcr.io/owner/sticker-studio:0.1.0-alpha
docker push ghcr.io/owner/sticker-studio:0.1.0-alpha
```
