# Last Drop · Kora Island

A third-person browser game on a compact, continuous island roughly 200 metres across. Play on a desktop or in landscape on a phone.

- **Free Roam** starts at Hill Fort. Explore all six map markers without a countdown or opponents. Stand still and drag or move the camera to orbit your character. The discovery count resets each visit.
- **Play Solo** drops you against 19 bots. Jump from the transport, gather equipment and stay in the safe circle.
- **Squad** supports 2–4 people with bots filling the remaining slots. Create a room and share its seven-character code privately. Keep the host tab active. Stay within three metres of a downed teammate and hold your position for three seconds after starting a revive.

## Run locally

Use Node.js 24 and Bash. The client bundle is included. Run `npm run dev` and open [localhost](http://127.0.0.1:5173). Restart the command after source edits. The local room database is in memory. For multiple devices, serve the Worker under one HTTPS origin with a D1 binding named `DB` and apply the SQL migration in `drizzle/`. Static hosting alone supports local modes only.

Use `npm test` for artifact validation, exploration, camera and collision checks, multi-touch input, solo simulations, and two-client room and network tests. The squad tests simulate the realtime link and exercise the local relay. They do not contact the production database.

Run `npm run build` to produce `dist/server/index.js` with embedded assets. The optional Firebase realtime transport uses the existing game's public client configuration. For independent deployments, configure your own project in `scripts/firebase-source.js` and run `npm ci` and `npm run bundle:firebase`. The same-origin room service provides the fallback connection.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move and sprint | WASD and Shift | Left stick, full tilt to sprint |
| Look | Mouse or arrows | Drag the view |
| Jump and crouch | Space and C | Right-side buttons |
| Aim and fire | Right and left mouse buttons | Tap aim and hold either fire button |
| Loot or revive | E | Context button |
| Reload or switch | R and 1–4 | Ammo counter and weapon slots |
| Heal or deploy barrier | H and Q | Kit and barrier buttons |
| Pause or mute | P and M | Top-right controls |

Graphics and sensitivity are saved per device. Auto adjusts rendering resolution. Smooth saves work on smaller devices. High keeps full detail. WebGL provides moving sky, water, vegetation and changing light. The CPU renderer retains terrain texture and static shadows with simpler skies and water.

## Source map

- `client/island.js` defines the terrain and shared collision geometry.
- `client/scene.js`, `operator.js`, `renderer.js` and `atmosphere.js` generate and render the meshes, movement, lighting and materials.
- `client/sim.js` handles player movement, bots, exploration and matches.
- `client/network.js`, `frames.js` and `worker/index.js` manage room membership, host simulation and client updates.
- `client/font-licenses.txt` contains the licenses for the included fonts.
