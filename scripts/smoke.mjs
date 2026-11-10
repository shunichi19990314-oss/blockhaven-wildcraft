// End-to-end smoke test for Blockhaven: boots the title, enters the voxel island, moves,
// pauses, resets the world and checks the mobile layout. Builds must already exist in dist/.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
let browser
const guard = setTimeout(() => fail('timed out'), 120_000)
function cleanup() { clearTimeout(guard); try { server.kill('SIGTERM') } catch {} }
async function fail(msg) { console.error(`smoke: FAIL — ${msg}`); await browser?.close().catch(() => {}); cleanup(); process.exit(1) }
async function waitForServer() { for (let i = 0; i < 60; i += 1) { try { if ((await fetch(url)).ok) return } catch {} await new Promise(r => setTimeout(r, 250)) } throw new Error('preview server did not start') }
async function openGame(context, errors) {
  const page = await context.newPage()
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', r => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`))
  await page.goto(url)
  await page.waitForSelector('#title.is-active', { timeout: 30_000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    const family = getComputedStyle(document.querySelector('.title-copy h2')).fontFamily
    if (!family.includes('Manus')) throw new Error(`Unexpected game font: ${family}`)
    if (![...document.fonts].some(face => face.family.includes('Manus') && face.status === 'loaded')) throw new Error('Bundled font did not load')
  })
  return page
}
const state = page => page.evaluate(() => {
  const { game } = window.__game
  const p = game['player']
  return { mode: game.mode, pos: { x: p.x, y: p.y, z: p.z }, selected: game['selected'] }
})

try {
  await waitForServer()
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist'] })
  const errors = []
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await openGame(desktop, errors)
  await page.screenshot({ path: `${out}/01-title.png` })
  await page.click('#start')
  await page.waitForSelector('#hud.is-active')
  const before = await state(page)
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(900)
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: `${out}/02-gameplay.png` })
  const after = await state(page)
  const moved = Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z)
  if (after.mode !== 'playing') throw new Error(`expected playing, got ${after.mode}`)
  if (moved < 1) throw new Error(`player barely moved (${moved.toFixed(2)} m)`)
  console.log(`smoke: moved ${moved.toFixed(1)} m`)

  await page.keyboard.press('Escape')
  await page.waitForSelector('#pause.is-active')
  await page.screenshot({ path: `${out}/03-pause.png` })
  if ((await state(page)).mode !== 'paused') throw new Error('escape did not pause')
  await page.click('#reset')
  await page.waitForSelector('#hud.is-active')
  if ((await state(page)).mode !== 'playing') throw new Error('reset did not resume the game')
  await page.screenshot({ path: `${out}/04-reset.png` })
  await desktop.close()

  const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const phonePage = await openGame(phone, errors)
  await phonePage.tap('#start')
  await phonePage.waitForSelector('#hud.is-active')
  await phonePage.screenshot({ path: `${out}/05-phone-hud.png` })
  await phone.close()

  if (errors.length) throw new Error(`console errors:\n  ${errors.join('\n  ')}`)
  await browser.close(); cleanup(); console.log(`smoke: OK — screenshots in ${out}/`)
} catch (err) { await fail(err?.message ?? String(err)) }
