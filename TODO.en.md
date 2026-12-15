# TODO

## Done: Make the original 3D voxel island playable
- [x] Implement it as the original-design "Blockhaven: Wildcraft" rather than a full recreation of Minecraft.
- [x] Explore a small procedurally generated island from a first-person view.
- [x] Display grass, dirt, stone, wood, leaf, and water blocks in an original design.
- [x] Implement WASD movement, mouse look, jumping, and day/night color changes.

## Done: Implement block gathering and placement
- [x] Break the block in front of you with a left click and collect it as material.
- [x] Place the selected held block in the adjacent position in front of you with a right click.
- [x] Select blocks with the number keys and hotbar, and display how many are held.
- [x] Blocks cannot be placed in a position overlapping the player.

## Done: Implement the Japanese UI and reset
- [x] Provide the title screen, control guide, HUD, crosshair, and pause screen in Japanese.
- [x] Return the world to its initial state with the R key and the reset button.
- [x] Show feedback for collecting, placing, and resetting as short toasts.

## Done: Complete build, sharing, and release preparation
- [x] `pnpm build` succeeds.
- [x] All 78 tests pass with `pnpm test`, and `pnpm smoke` confirms controls on desktop and mobile.
- [x] Add a game-specific favicon and sharing metadata.
- [x] Push to a private GitHub repository and publish it as a static site on Render.
