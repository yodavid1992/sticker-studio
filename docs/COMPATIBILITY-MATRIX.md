# Matriz de compatibilidad · PoC 02

**Local** significa que el artefacto se verificó en el equipo de desarrollo. **Pendiente** requiere una prueba en un teléfono. **No aplica** identifica las comprobaciones de audio del control visual.

| Criterio | 01 Control | 02 Sidecar | 03 Manifiesto | 04 RIFF |
| --- | --- | --- | --- | --- |
| Generación correcta | Local | Local | Local | Local |
| ZIP válido, CRC de miembros | Local | Local | Local | Local |
| Tres stickers de 512 × 512 y portada de 96 × 96 | Local | Local | Local | Local |
| Reconocimiento por el importador | Pendiente | Confirmado en iPhone | Confirmado en iPhone | Pendiente |
| Tres visuales importados a WhatsApp | Pendiente | Pendiente | Pendiente | Pendiente |
| Animación del archivo decodificable con FFmpeg | Local | Local | Local | Local, mismos fotogramas que el control |
| Animación conservada tras importar | Pendiente | Pendiente | Pendiente | Pendiente |
| Audio presente en el archivo generado | No aplica | Local, Ogg independiente | Local, Ogg y manifiesto | Local, Ogg dentro de `STAU` |
| Importador conserva Ogg, manifiesto o `STAU` | No aplica | Pendiente | Pendiente | Pendiente |
| Icono de audio en WhatsApp | No aplica | No visible en la captura de iPhone | No visible en la captura de iPhone | Ausente según el operador en iPhone |
| Reproducción del audio de origen | No aplica | Sin sonido en la prueba iOS | Sin sonido en la prueba iOS | Pendiente |
| Envío desde la bandeja | Pendiente | Confirmado en iPhone para al menos un sticker | Confirmado en iPhone para al menos un sticker | Pendiente |
| Reenvío | Pendiente | Pendiente | Pendiente | Pendiente |
| Audio conservado al reenviar | No aplica | Pendiente | Pendiente | Pendiente |
| Dependencia de Baileys para generar e inspeccionar | Ninguna | Ninguna | Ninguna | Ninguna |
| Importación sin bot ni cuenta emisora dedicada | Pendiente | Pendiente | Pendiente | Pendiente |
| Dependencia de aplicación externa | Se probará apertura directa y con importador | Se probará apertura directa y con importador | Se probará apertura directa y con importador | Se probará apertura directa y con importador |
| Compatibilidad Android | Pendiente | Pendiente | Pendiente | Pendiente |
| Compatibilidad iOS | Pendiente | Importación visual parcial confirmada, sin reproducción de audio | Importación visual parcial confirmada, sin reproducción de audio | Prueba parcial, sin icono de audio |

La variante D queda sin artefacto. La evidencia Protobuf disponible describe mensajes enviados. Falta un importador que reconozca una representación Protobuf desde un paquete local. [Estructura de mensajes 134 y 26](https://github.com/WhiskeySockets/Baileys/issues/2932) · [Estado de la API para terceros](https://github.com/WhatsApp/stickers/issues/1163)

El control y RIFF comparten nombres de archivo y se distinguen por `STAU`. Sidecar y manifiesto comparten nombres y audios, por lo que una diferencia entre ambos puede aislar el efecto del manifiesto. La numeración de esos dos paquetes difiere de la del control. Si ambos se rechazan, la prueba por sí sola no aísla la causa.

## Observación en iPhone

Para la variante 04 (audio dentro del WebP), el operador informó que WhatsApp no mostró el icono de audio. Quedan por confirmar la importación visual y la reproducción de esa variante.

El operador identificó los paquetes probados como 02 (Ogg por nombre) y 03 (manifiesto JSON). La captura muestra en el chat dos apariciones del sticker identificado por la marca roja, al menos una por variante según la confirmación del operador. La marca queda separada de la imagen principal por el margen transparente del WebP. En la captura no se aprecia un icono de audio de WhatsApp. El operador confirmó que no se reprodujo sonido. El resultado no determina si el importador descartó los Ogg o el manifiesto. Quedan pendientes el recuento, la animación y el reenvío. La captura no se incorpora a la documentación.

## PoC 03 · Paquetes compartidos en el chat

| Ruta | Evidencia | Estado |
| --- | --- | --- |
| Sound Sticker individual | PoC 01, `Message.134 → 1 → 26 → 26` | Envío, reproducción, favoritos y reenvío con audio confirmados |
| Paquete convencional compartido | Ayuda de WhatsApp y `Message.86` en WAProto | Captura real de la PoC 03 pendiente |
| Paquete nativo que conserva sonido | Esquema de paquete sin campo de audio por entrada | Prueba desde la bandeja después de compartir pendiente |
| Archivo descargable con audio | Sin contrato público comprobado | Resultado B pendiente |

[Protocolo y pruebas de la PoC 03](POC-03-NATIVE-SOUND-PACKS.md)
