import { spawnSync } from 'node:child_process'

const run = (args) => {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

const onRender = process.env.RENDER === 'true' || Boolean(process.env.RENDER_SERVICE_ID)
if (!onRender) run(['scripts/manus-game-assets/restore.mjs'])
run(['scripts/manus-game-sharing/build.mjs'])
