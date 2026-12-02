# WhatsApp integration

Linking and sending start disabled. On a trusted installation, enable `WHATSAPP_ENABLED=true` and separately set `WHATSAPP_SEND_ENABLED=true` to enable individual sends. In the editor, acknowledge device access, enter your sender number, and generate a pairing code. On the phone, open WhatsApp and go to **Linked Devices → Link a Device → Link with phone number**. Availability and wording can vary by client version.

The recipient can be entered separately or set to the sender. Each send requires an explicit confirmation and recipient permission. A sound sticker uses the Baileys 7.0.0-rc14 adapter from [PoC 01](POC-01-SOUND-STICKERS.md). The experimental message has independent encrypted WebP and Ogg Opus media references. An acknowledgement, a delivery event and audible playback are separate results.

The editor integration is unofficial and can break after a WhatsApp update. A web-editor live account test requires explicit approval. Native audio-pack import has separate compatibility gates. [Native pack research](POC-03-NATIVE-SOUND-PACKS.md) · [WhatsApp terms](https://www.whatsapp.com/legal/terms-of-service)
