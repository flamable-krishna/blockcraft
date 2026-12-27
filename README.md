# BLOCKCRAFT

A limited-world 3D voxel sandbox inspired by Minecraft, with original procedural pixel textures, sounds, and creature designs. Play **offline** or **online with up to 20 players per world**.

## Requirements
- Windows PC (8 GB RAM friendly) and a modern browser with WebGL.
- Offline mode needs **no Node.js**.
- Online multiplayer needs **Node.js 18+** to run the included WebSocket server.

## Run Offline (VS Code)
1. Open the `block craft` folder in VS Code.
2. In the VS Code terminal run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\serve.ps1
   ```
3. Open **http://localhost:8081** in your browser.
4. Alternatively, use the **Live Server** extension on `index.html`, or install Node.js and run:
   ```powershell
   npm install
   npm run dev
   ```
   (Vite opens http://localhost:5173 automatically.)

> Do not open `index.html` directly with `file://` — ES modules require a local HTTP server.

## Run Online Multiplayer (up to 20 players)
1. Install Node.js 18+.
2. In the project root run `npm install` then `npm run server`.
   The server listens on port `8080` (override with `$env:PORT = 8080`).
3. Open the game in each browser, click **Play**, enter the same **World Name**, tick **Online Multiplayer**, and set the server address:
   - Same computer: `ws://localhost:8080`
   - Same Wi-Fi/LAN: `ws://<server-IP>:8080` (e.g. `ws://192.168.1.10:8080`)
   - Public host: `wss://your-domain`
4. Up to **20 players** can join each world; block edits, positions, chat, and world seed are shared and saved to `server/worlds/<world>.json`.

### Getting a shareable public link
The game is local files on your PC, so there is no public link until you host it. Easiest free options:
- **GitHub Pages** (client only, offline play): push this folder to a GitHub repo → Settings → Pages → deploy from branch → share `https://<username>.github.io/<repo>/`.
- **Render / Railway / Fly.io** (client + WebSocket server): deploy with `npm install && npm run dev -- --host` (web) and `npm run server` (WebSocket), then share the HTTPS URL and use `wss://<your-host>` as the server address.
- For friends on the same Wi-Fi, share `http://<your-IP>:8081` and `ws://<your-IP>:8080`.

## Controls
| Key | Action |
|---|---|
| WASD | Move |
| Mouse | Look |
| Left click | Break block / attack creature |
| Right click | Place block / eat food |
| Space | Jump / swim up / fly up (double-tap in Creative) |
| Shift | Sprint / fly down |
| 1–9 | Hotbar slot |
| E | Inventory & crafting |
| F | Toggle fly (Creative) |
| T | Multiplayer chat |
| Esc | Pause / release mouse |

## Features
- **Limited 64×64×64 world** with chunk-based merged geometry, biomes (Plains, Forest, Desert, Mountains, Snowy), hills, caves, rivers, a lake, trees, cacti, ores, and water.
- **Day/night cycle**, sun, moon, stars, moving clouds, dynamic lighting and fog.
- **Survival**: health, hunger, exhaustion, fall/drown/starve damage, food, monsters at night, animals, respawn.
- **Creative**: unlimited blocks, instant mining, flying, no hunger/health.
- **Inventory & crafting**: 36 slots, 9-slot hotbar, stacking, drag-and-drop / click-to-move, 2×2 crafting grid, 14 quick recipes, wood/stone/iron tools.
- **Menus**: main menu, world creation, saved worlds list, settings, pause, save/load via localStorage, death screen.
- **Multiplayer**: WebSocket rooms, 20-player cap, live avatars with name tags, block sync, chat, server-side world edit persistence.
- **Audio**: original procedural WebAudio sound effects and ambient music with volume sliders.

## Project Structure
```
index.html, style.css, package.json, vite.config.js, serve.ps1
src/
  main.js, game.js, world.js, chunk.js, constants.js, noise.js, textures.js
  player.js, controls.js, physics.js, inventory.js, crafting.js, survival.js
  animals.js, audio.js, save.js, interface.js, network.js
server/server.js        # WebSocket multiplayer server (20 players/world)
assets/textures, assets/sounds
DEVELOPMENT.md
```
