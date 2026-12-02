# WhatsApp session lifecycle

A temporary session has one browser owner, one sender phone and an isolated socket. The API verifies that the linked account matches the requested sender. Mexican phone aliases are normalized for matching. There is one active session per owner, with a configurable global limit. The defaults are five minutes for pairing, 30 minutes idle, and two hours total.

Stores for keys and credentials are volatile. The pairing code is returned only to its owner and cleared on connection, expiration or closure. An unexpected disconnect can initiate a reconnect. Closing clears the volatile state and attempts revocation when a linked socket is available. The server cannot guarantee remote revocation, so the editor directs the operator to check **Linked Devices** and remove the entry.

A send idempotency key is bound to its session, sticker and recipient. Each session allows one send at a time and up to three starts per minute by default. Uncertain deliveries stay unconfirmed and are not retried automatically.
