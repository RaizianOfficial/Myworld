# My World · Apna Gaon

A small third-person 3D game for two. One player creates a room and privately shares its 12-character code. The other opens the same deployment and selects Join room. Host and guest have separate avatars. Keep both tabs open. Progress is session-only. Solo mode runs without a room.

## Playing
- Move with the left stick or WASD. Drag to rotate the camera, jump with Space, interact with E, and open reactions with R.
- The main house is left of the starting point. Approach its outdoor lift. Both players can ride by standing near the platform. Upstairs the camera faces the two beds. Walk to one and select Sleep.
- Offer a hand away from objects. The other player accepts. The player offering the hand leads. Either can let go.
- The first rider drives with forward, reverse and steering. The second uses Ride along. The car and bike each carry two.
- Try the swings by the mill, befriend the puppy, or plant, water and harvest tomatoes behind the fence.
- WebGL2 is preferred. A slower CPU renderer handles devices without it.

## Local build
Use Node 22.18 or 24. Run `npm ci`, `npm run dev` and `npm run build`. The production directory is `dist`. Use HTTPS outside localhost. The game bundles its fonts and 3D assets.

## Cloudflare Pages with Firebase (default)
1. Enable anonymous sign-in in the Firebase project configured in src/firebase.ts. Set `VITE_FIREBASE_API_KEY` in the hosting build environment or in an ignored `.env.local` for development. Use a Firebase-only web key. Vite embeds it in the browser bundle. Keep server credentials out of Vite variables. Solo play and the relay build do not need this key.
2. In Realtime Database → Rules, merge the village subtree from database.rules.json into existing rules. On a new locked database the file can be used as-is. Check parent permissions before publishing. No public root read/write grants are needed. The web SDK config identifies the project. Never commit admin credentials.
3. Deploy main on Cloudflare Pages with build command `npm run build` and output `dist`. Leave VITE_RELAY unset. Firebase rooms begin with F. Signaling uses Realtime Database, and gameplay switches to WebRTC when possible. If direct ICE fails, state continues over Realtime Database. No TURN service or analytics is configured.

## Optional self-contained room server
To use the alternate relay instead, apply schema.sql to a D1 database, bind it as DB, and build with VITE_RELAY=1. Deploy functions/room.js with the frontend. Rooms that use this server begin with M. The separately hosted game uses this configuration. Both players must use the same URL. On disconnect the host can close the room. Stale rooms are purged on new creation. Maximum session length is 12 hours. The room code is a shared secret. Create a fresh room if it leaks.

The server stores the latest frame and connection offer for each side. Direct peers use a public STUN server and may learn each other's network addresses. If the connection stays on relay, latency and database operation counts can increase. Monitor quotas if sharing beyond a small group.

## Tests
`npm test` runs gameplay and relay tests. For rules tests start a local RTDB emulator on port 9000 with a disposable demo namespace, then run `TEST_RULES=1 npm test`. The test loads rules only into the local demo-myworld namespace.
