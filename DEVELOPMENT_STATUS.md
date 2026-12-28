# CHINTU: King of the Streets — Development Status

**Last Updated:** 2026-12-28  
**Build Status:** Production-ready build (`tsc` + `vite build` with vendor code-splitting)

---

## 1. Implemented Features

### Vehicle Collisions & Upgraded 3D Assets
- **Vehicle Physics Colliders:** Moving Auto-Rickshaws, Delivery Truck (`Truck_Yellow.glb`), Moving Motorcycles (`Motorcycle.glb` + rigged human riders), and parked Colony Motorcycle / Sabzi Mandi Truck (`Truck_Green.glb`) all have solid Rapier physics colliders (`addKinematicBox` / `addStaticBox`) plus knockback impact damage if Chintu runs into fast traffic.
- **Sculpted Auto-Rickshaws:** Upgraded 3D auto-rickshaw model with curved front cowling, front mudguard fender, sloped roof canopy, windshield, rear seat bench, driver figure, chrome handlebars, headlamp, and taillights.
- **Upgraded 3D Shops & Buildings:** Replaced plain concrete boxes with downloaded CC0 Quaternius 3D shop & residential building models (`Shop_1Story.glb`, `Shop_2Story.glb`, `Building_Balcony.glb`, `House_Side.glb`, `Apartment_3Story.glb`, `Colony_House1.glb`, `Colony_House2.glb`).
- **Fixed Human & Dog Bone Rigging:** Mapped exact sanitized Three.js bone names (`UpperArmL/R`, `UpperLegL/R`, `LowerLegL/R`, `HandR`, `Ear1L/R`, `FrontUpperLegL/R`) and vehicle textures (`Textures/colormap.png`) so all 9 human NPCs, motorcycle riders, and trucks render properly posed and textured with zero T-pose artifacts.
- **Stop-and-React AI & Temperaments:** Other dogs stop, face Chintu, and hold distance instead of walking through him; humans stop when blocked and react by temperament (`feeder` pets/tosses biscuits, `grumpy` scolds & shoos without feeding, `kid` cheers, `enforcer` warns or chases).
- **Female Dog Courtship Missions:** Winning over in-heat female dogs `Rani` and `Laila` requires completing 3 courtship tasks (drop food/gift with `X`, beat a gang rival or chase a cat, and perform `Beg (1)` or `Roll (3)`) before mating (`E`) to spawn puppy `Chotu`.
- **Upgraded Music & Crisp Dog Barks:** Replaced music with warm acoustic CC0 `chintu_kalimba_theme.ogg` (`Kalimba` by extenz), auto-sliced multi-bark CC0 recordings (`dog_bark_real.ogg`, `dog_bark_1.wav`–`3.wav`), plus `dog_growl.ogg` / `dog_snarl.mp3` with double-burst urgent barks in combat/chases.
- **DogTA Wanted Escalation & Panic Loot:** 1–3 Wanted Stars with blinking getaway cooldown, **Dog Catcher Vikram** 3-star interception spawn, panicked pedestrian loot drops (`biscuit` / `slipper`), auto/truck horn reactions to barking, and sneak-theft stealth reward.
- **Minimalistic Gully Gang Wars:** Rival packs (`Park Crew` & `Alley Crew`) fight with circle → telegraph ring → lunge phases, allied `friend_follow` pack dogs joining fights to bite rivals, 3-pip overhead rival HP indicators, hit sparks, and dropped Bone trophies.
- **Smooth Cinematic Storytelling & Chapter Beats:** Skippable eased camera story shots (`ThirdPersonCamera.updateStoryShot` / `endStoryShot`) when starting Chapter 1 and advancing through Chapters 2–6 and the Epilogue celebration, paired with a Story Progress tracker in Chintu's Street Log.
- **Humorous Street Comedy Scenes & Grounded Cats:** Dynamic comedy event director triggering *Lakshmi the Cow Roadblock* (walks onto MG Bazaar Road stopping traffic autos), *Spilled Scooter Tandoori Order*, *Parle-G Biscuit Showers*, *Cat Wall Roasts*, *Babu Monologues*, and *Footpath Nap Roasts*. Fixed cat perch heights (`catWall` `y = 1.4`, Park bench seat `y = 0.575`) and upgraded articulated procedural cat meshes.
- **Production Hardening:** Split `three` and `@dimforge/rapier3d-compat` vendor chunks in `vite.config.ts`, added `GameErrorBoundary` recovery UI in `App.tsx`, WebGL context-lost/restored handlers, tab-visibility auto-pause, and social/viewport meta tags.

### Gameplay, Open-World HUD & Audio
- **Mouse 360° 3D Steering & Scroll Zoom:** Smooth hover-orbit and pointer-lock camera control; Left-Click/`F` Bark, Right-Click/`V` Ankle Bite, `T` Mark Territory, `Q` Sniff, `C` Sneak, `E` Steal/Raid Trash/Eat/Connect/Mate.
- **GTA-Style HUD & Minimap:** Health, Belly (Hunger), Stamina bars, 1–3 Wanted Stars, live rotating circular minimap radar, clean objective card, and expandable `Tab` Action Drawer.
- **Chicken Centre Story & Missions:** 15 total missions including multi-chapter Chicken Centre heist (`The Great Chicken Heist`, `Chicken Centre: Alley Raid`, `Escape the Angry Shopkeeper`), `Biker Menace`, `Gully Gang War`, `Gully Romance & Puppy Pack` (in-heat female dogs `Rani` & `Laila` + puppy `Chotu`), `Biscuit Catcher`, and `Trash Can Treasure Hunter`.
- **CC0 Music & SFX:** Subtle low-volume CC0 music (`chintu_kalimba_theme.ogg`), real sliced dog barks/growls/snarls, scooter motor, cat meow, footsteps, metal bucket/trash clangs, rain & street ambience, and Web Audio human shouts, cow moo, and pigeon flutter.

---

## 2. Known Issues & Limitations
- Human NPCs use procedural bone quaternion offsets over static Quaternius modular skeletons rather than baked MOCAP clips.
- Traffic vehicles cruise along MG Bazaar Road lanes and brake/honk or swerve speed for Chintu rather than free-roaming off-road.

---

## 3. High-Impact Next Improvements
1. Add climbable rooftop & wall-jump ledges for chasing alley cats onto Shanti Colony terraces.
2. Retarget CC0 humanoid MOCAP animations (walk, run, idle, wave) onto the NPC rigs.
3. Add slippery chai/banana-peel chaos traps to trip pursuing shopkeepers and watchmen.
