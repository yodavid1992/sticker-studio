# Fallo de Playwright en v0.1.1-alpha

El [job de verificación](https://github.com/yodavid1992/sticker-studio/actions/runs/46815598930/job/143236314259) falló en Chromium y Chromium móvil en `studio.spec.ts:12:22`. El log recuperado con `gh run view 46815598930 --log-failed` mostró que ambos navegadores llegaron al tema claro y al idioma inglés, pero la URL seguía en `/` al vencer la espera de 5 segundos. Playwright generó traces en el runner y la ejecución no los publicó como artefactos. El log histórico carece del estado y la duración de esas solicitudes de carga.

## Causa y corrección

`setInputFiles` completa la selección del archivo. Después, la aplicación abre la sesión, envía el archivo y espera que la API lo valide con FFprobe antes de navegar al editor. La prueba empezaba a comprobar la URL antes de que se completara esa operación asíncrona. Ahora comprueba que el encabezado volvió al inglés, registra la espera de `POST /api/media/upload` antes de seleccionar el archivo, verifica el HTTP 201 y solo entonces comprueba `/create`. Un rechazo de la API se reporta en la comprobación de la carga. El presupuesto de la comprobación de navegación permanece en 5 segundos.

La ejecución local del flujo original también detectó un problema con el servidor de desarrollo. Los traces locales mostraron cargas aceptadas (201), trabajos de generación creados (202) y consultas a esos trabajos devueltas con 500 cuando el proxy Vite perdió la conexión con la API. En CI, Playwright pasa a probar el servidor de producción con la compilación que el workflow ya genera. En desarrollo se conserva el servidor habitual. La comprobación de disponibilidad sigue usando `/api/health`.

## Verificación local

Un proxy local retuvo durante 6,5 segundos dos respuestas HTTP 201 reales, una por perfil Chromium. La prueba anterior reprodujo el timeout histórico de 5 segundos en ambos perfiles. Con la espera de la respuesta, ambos completaron el flujo de edición, descarga y biblioteca con la misma demora. Este resultado reproduce el riesgo de sincronización sin depender de la duración exacta del procesamiento en GitHub.

Sobre la compilación de producción, la suite completa terminó en 24,5 segundos con 5 pruebas aprobadas y las 3 omisiones preexistentes del escenario de audio fuera del perfil Chromium. También pasaron las 8 pruebas unitarias, las 7 pruebas de integración, lint, TypeScript, la compilación, la comprobación de configuración de Compose, la auditoría npm y el escaneo local de secretos.

En PowerShell, con FFmpeg y FFprobe configurados como indica [Instalación](INSTALLATION.md), se puede probar el mismo modo de arranque que usa CI.

```powershell
npm.cmd run build
$env:CI = 'true'
npm.cmd run test:e2e
```
