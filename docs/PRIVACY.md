# Privacy

Media is uploaded to the instance the user chooses. The server keeps source and generated files temporarily and expires them after inactivity. Saving a project stores its source files and editor settings in IndexedDB. Exported projects include media and edit settings. Browser project files may therefore contain personal media. They contain no WhatsApp session data.

WhatsApp pairing codes, keys and sender phone are held in memory for the session lifecycle. Credentials do not enter IndexedDB, browser storage, rendered projects or server logs. The server uses a signed HttpOnly cookie for anonymous ownership. Remote metadata requests are optional and sent to the requested provider only when enabled.
