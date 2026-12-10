# chat-core test

A small React app that tests `@octovoz/chat-core` directly (no chat-react).

## Run
    npm install
    npm run dev

Open http://localhost:5173, enter your chat host and site key, and press the steps in order.

## Before you start
- Host and site key: portal, Channels, your website channel, Setup, For developers.
- Add `localhost` under Allowed domains (and your real domain when deployed).
- The host name must resolve in DNS. If step 1 fails with NETWORK, the host is the problem.

## What each step proves
1. Read channel config: the host is reachable and the site key is valid.
2. Start visitor session: anonymous visitor handshake works.
3. List conversations: earlier conversations are found and resumed.
4. Send a message: a conversation is created. Look for it in the portal under Messages.
5. Open live connection: the live stream opens. Reply from the portal and the reply should appear here without a refresh.
6. End session: the visitor is forgotten on this device.
Optional: Send a file after step 4.
