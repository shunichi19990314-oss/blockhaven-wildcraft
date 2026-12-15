# Blockhaven: Wildcraft Implementation Plan

## Direction
Rather than a full recreation of Minecraft, this is implemented as an original-design, Japanese-language browser 3D voxel sandbox. It uses the Three.js/Vite starter's rendering, input, and build foundation, replacing only the game layer with a procedurally generated voxel island. The game itself is offline and single-player; no server, database, or external API is used.

## Game Experience
- Walk a small island from a first-person view.
- Generate grass, dirt, stone, wood, leaves, and water as blocks in an original color palette.
- Break the block in front of you with a left click, and place the selected block in the adjacent position with a right click.
- Select blocks with the number keys / hotbar, and display how many have been collected.
- Day/night colors and light levels change slowly.
- Reset the world with the R key.
- Provide a Japanese title screen, control guide, hotbar, and target display.

## Design
Candidates:
1. **Sunlit Cartography** (0.06): soft sky blue and terracotta, like a travel map.
2. **Moss & Ember** (0.04): moss green, charcoal ink, and campfire orange.
3. **Tidal Workshop** (0.08): seaside teal, sand, and coral.

Adopted: **Moss & Ember**.
- Design Movement: warm craft fantasy mixing a handmade field notebook with a low-poly toy model.
- Core Principles: large, readable shapes; clear colors per material; warm accents on dark backgrounds; immediate feedback on actions.
- Color Philosophy: deep ink as the foundation for night and the UI, with moss green, clay orange, and pale water blue expressing gathering and discovery.
- Layout Paradigm: push information to the edges of the screen and keep the central view open. Title at the bottom left, hotbar at the bottom center, status at the top right.
- Signature Elements: angular cards, slightly beveled blocks, and a white target ring in the center.
- Interaction Philosophy: return the 3 actions — break, place, select — clearly through color, short toasts, and changes in the collected count.
- Animation: a short pop when a block is placed, a pulsing selection frame, and gradual day/night color transitions. Avoid excessive shaking.
- Typography System: ManusCC0 Bold for headings, ManusCC0 Regular for descriptions. Headings are large; control keys are small monospace-style cards.
- Brand Essence: quiet craft exploration for people who edit a small wild island with their own hands. Rustic, discovery-driven, tactile.
- Brand Voice: short, concrete, and slightly poetic. "Weave the island"; "Start with the materials in front of you."
- Wordmark & Logo: a mark combining an angular block letter B with a small leaf.
- Signature Brand Color: campfire-like terracotta orange #E88752.

## Structure
- `src/game/game.ts`: voxel world, player, gaze target, breaking/placing, day/night, game state.
- `src/main.ts`: Three.js initialization, fixed loop, title/HUD/pause HTML UI, control wiring.
- `src/styles/main.css`: full-screen Moss & Ember UI, hotbar, control guide, responsive adjustments.
- `public/favicon.png`, `game-sharing.json`: game-specific sharing metadata and icon.
- `public/manus-routes.json`: route declarations.

## Technology and Constraints
- Rendering uses the existing Renderer, Three.js BoxGeometry/standard materials, and procedural blocks only. No additional model generation or external assets are needed.
- Run `pnpm build`, `pnpm test`, and `pnpm smoke` to verify TypeScript and the existing foundation.
- Do not break the existing starter's Tweak/Preview helpers.
