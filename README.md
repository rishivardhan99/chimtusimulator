# chimtusimulator

**CHINTU — King of the Streets** is an original open-world, browser-based 3D Indian street-dog comedy sandbox built with Three.js, React, TypeScript, Vite, Rapier WASM physics, and Web Audio.

## Features
- **Open Neighbourhood (Chintupuram):** Seamless world linking Shanti Residential Colony, Raju Bhai Chai Bandi, Babu Broiler Chicken Centre, Sabzi & Fruit Market, MG Bazaar Main Road, and Gully Park.
- **10-Chapter Story + Epilogue + 18 Playable Activities:** Complete *The Great Chicken Heist*, *Colony Chappal Syndicate*, *The Chai Shop Deal*, *Billi Rani's Challenge*, *The Missing Ball*, *Operation Watchman Distraction*, *The Great Gully Race*, *The Lost Tiffin*, *The Cow Has Opinions*, and *King of Chintupuram*, plus local personal-best challenges and multi-category progression.
- **Dynamic Comedy & Rich NPC Personalities:** 8 emergent comedy chains via `ComedyDirector`, contextual Telugu/English dialogue, stateful NPC memory, calm cow blockades, rolling tomato physics, Mud/Splash/Shake coat states, and friendly dog-pack exploration.
- **Redesigned Mood-Adaptive CC0 Audio:** Smoothly crossfading 5-mood soundtrack (`Neighbourhood`, `Mischief`, `Chase`, `Peaceful`, `Celebration`), area-sensitive street & park ambience, natural low-cooldown horns, and separate Music/Ambience/SFX/Reaction Cue sliders.
- **Desktop & Mobile Horizontal Controls:** Dual virtual joystick + touch swipe camera look + Free Fire-style Emote Wheel + GTA-style circular minimap.
- Zero runtime cloud/API requirements; all 3D models, textures, and audio tracks are bundled locally under CC0 1.0 / permissive licenses (see [ASSET_LICENSES.md](./ASSET_LICENSES.md)).

## Controls
- **Desktop:** `W/A/S/D` Move • `Shift` Sprint • `Space` Jump • `Mouse` 3D Look + Wheel Zoom • `F` / `Left-Click` Bark • `V` / `Right-Click` Play Bow • `E` Interact / Pickup / Stash / Eat / Befriend • `X` Drop • `U` Pack Follow / Stay • `Q` Sniff • `C` Sneak • `T` Mark • `R` Howl • `1–8` Emotes (`Beg`, `Nap`, `Roll`, `Scratch`, `Shake`, `Dig`, `Sit`, `Play`) • `Esc` Pause
- **Mobile (Horizontal):** Left virtual joystick (outer edge sprints), right screen swipe camera, `PLAY` / `BARK` / contextual `ACT` / `JUMP` thumb buttons, plus Top-Right `EMOTES` drawer.

## Local Development
```bash
npm install
npm run dev
```

## Production Build & Deploy on Vercel
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Install Command:** `npm install`

```bash
npm run typecheck
npm run build
npm run preview
```
