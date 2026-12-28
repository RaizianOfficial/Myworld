# Last Drop · Kora Island

A third-person browser game on a compact, continuous island roughly 200 metres across. Play on a desktop or in landscape on a phone.

- **Free Roam** starts at Hill Fort. Explore all six map markers without a countdown or opponents. Stand still and drag or move the camera to orbit your character. The discovery count resets each visit.
- **Play Solo** drops you against 19 bots. Jump from the transport, gather equipment and stay in the safe circle.
- **Squad** supports 2–4 people with bots filling the remaining slots. Create a room and share its seven-character code privately. Keep the host tab active. Stay within three metres of a downed teammate and hold your position for three seconds after starting a revive.

## Run locally

Use Node.js 24 and Bash. The client bundle is included. Run `npm run dev` and open [localhost](http://127.0.0.1:5173). Restart the command after source edits. The local room database is in memory. For multiple devices, serve the Worker under one HTTPS origin with a D1 binding named `DB` and apply the SQL migration in `drizzle/`. Static hosting alone supports local modes only.

Use `npm test` for artifact validation, HDR decoding, surface maps, camera alignment, graphics tiers, exploration, camera and collision checks, multi-touch input, solo simulations, and two-client room and network tests. The squad tests simulate the realtime link and exercise the local relay. They do not contact the production database.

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

## Graphics

Settings persist on the device. Enable **Show FPS and frame time** to check the active renderer, average FPS and 95th-percentile frame interval over the last sample window. For a 60 Hz display, aim for 16.7 ms per frame. Compare at the same landmark while walking and turning after the first load.

- **Auto** adjusts internal resolution every 45 frames on the GPU and reduces shadows and particles under load. The HUD stays at its own resolution.
- **Smooth** lowers resolution, caches static shadows, retains contact shadows and reduces airborne dust.
- **High** keeps full detail up to an 1800-pixel long edge and updates moving shadows every frame on foot.

**PBR** uses Three.js r180 with WebGL2 and floating-point render targets. The game loads a locally generated 512 × 256 RGBE sky and computes the environment map once. Surface maps are generated on startup. Lighting uses soft PCF shadows, a single directional sun, atmospheric fog, animated normals and ACES tone mapping. **GL** and **CPU** indicate progressively simpler compatibility renderers. Actual frame rates depend on the device.

The Three.js bundle and HDR panorama are checked in. Use `npm ci` and `npm run bundle:graphics` to regenerate both from `scripts/graphics/`. The Three.js license is in `client/three-license.txt`.

## Source map

- `client/island.js` defines the terrain and shared collision geometry.
- `client/scene.js`, `operator.js`, `renderer.js` and `atmosphere.js` generate and render the meshes, movement, lighting and materials.
- `client/lighting.js`, `surfaces.js`, `batches.js` and `exposure.js` implement the Three.js camera, PBR materials, spatial batches and atmospheric effects.
- `client/sim.js` handles player movement, bots, exploration and matches.
- `client/network.js`, `frames.js` and `worker/index.js` manage room membership, host simulation and client updates.
- `client/font-licenses.txt` contains the licenses for the included fonts.
