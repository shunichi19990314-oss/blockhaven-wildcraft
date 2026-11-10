import './styles/main.css'
import { Audio } from './engine/audio'
import { Input } from './engine/input'
import { GameLoop } from './engine/loop'
import { Renderer } from './engine/renderer'
import { Game, type BlockType, type GameSnapshot } from './game/game'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const ui = document.querySelector<HTMLDivElement>('#ui')!
ui.innerHTML = `
  <section class="screen boot-screen is-active" id="boot"><div class="brand-mark">B</div><h1>Blockhaven</h1><p>小さな島を、手で編む。</p><div class="loader"><i></i></div></section>
  <section class="screen title-screen" id="title"><div class="title-copy"><div class="eyebrow">WILDCRAFT / SINGLE PLAYER</div><h2>Blockhaven</h2><p>木漏れ日と鉱石のあいだで、あなただけの島をつくろう。</p><button class="primary" id="start">島へ入る <span>→</span></button><div class="title-note">完全オリジナルのボクセル・サンドボックス</div></div><div class="title-card"><b>今日の島</b><span>手続き生成の小さな野原</span><span>昼夜の移ろい</span><span>採取とクラフト</span></div></section>
  <section class="screen hud-screen" id="hud"><div class="topbar"><div><span class="eyebrow">BLOCKHAVEN / WILDCRAFT</span><strong id="clock">06:00</strong></div><div class="status-pill"><span class="status-dot"></span><span id="targetText">照準を合わせて探索</span></div></div><div class="crosshair"></div><div class="help-chip"><kbd>WASD</kbd> 移動 <kbd>左クリック</kbd> 壊す <kbd>右クリック</kbd> 置く <kbd>R</kbd> リセット <kbd>Esc</kbd> 一時停止</div><div class="hotbar" id="hotbar"></div><div class="toast" id="toast"></div></section>
  <section class="screen pause-screen" id="pause"><div class="modal"><div class="eyebrow">PAUSED / 島は静止中</div><h2>ひと休み</h2><p>今いる場所はそのままです。</p><div class="modal-actions"><button class="primary" id="resume">探索を続ける</button><button class="secondary" id="reset">島をリセット</button><button class="ghost" id="quit">タイトルへ</button></div></div></section>
`

const show = (id: 'boot' | 'title' | 'hud' | 'pause') => document.querySelectorAll<HTMLElement>('.screen').forEach(el => el.classList.toggle('is-active', el.id === id))
const input = new Input(canvas)
const audio = new Audio()
const renderer = new Renderer(canvas, 'medium')
let toastTimer = 0

const toast = (text: string, tone: 'good' | 'warn' = 'good') => {
  const el = document.querySelector<HTMLElement>('#toast')!
  el.textContent = text
  el.dataset.tone = tone
  el.classList.remove('show')
  void el.offsetWidth
  el.classList.add('show')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800)
}

const renderHotbar = (snapshot: GameSnapshot, game: Game) => {
  const bar = document.querySelector<HTMLElement>('#hotbar')!
  bar.innerHTML = game.blockTypes.slice(0, 6).map((type: BlockType, index) => `<button class="slot ${snapshot.selected === type ? 'selected' : ''}" data-index="${index}"><span class="swatch" style="--swatch:${game.colors[type]}"></span><b>${index + 1}</b><small>${game.labels[type]}</small><em>${snapshot.inventory[type]}</em></button>`).join('')
  bar.querySelectorAll<HTMLButtonElement>('.slot').forEach(button => button.addEventListener('click', () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${button.dataset.index ? Number(button.dataset.index) + 1 : 1}` })) }))
}

const game = new Game(renderer, input, audio, {
  snapshot: snapshot => {
    document.querySelector('#clock')!.textContent = snapshot.dayLabel
    const target = document.querySelector('#targetText')!
    target.textContent = snapshot.target ? `${game.labels[snapshot.target]}を照準中` : '照準を合わせて探索'
    renderHotbar(snapshot, game)
  },
  toast,
})

const start = () => {
  audio.unlock()
  audio.startMusic()
  game.start()
  show('hud')
  input.lockPointer()
}

document.querySelector('#start')!.addEventListener('click', start)
document.querySelector('#resume')!.addEventListener('click', () => { game.resume(); show('hud'); input.lockPointer() })
document.querySelector('#reset')!.addEventListener('click', () => { game.resetWorld(); show('hud'); input.lockPointer() })
document.querySelector('#quit')!.addEventListener('click', () => { game.toTitle(); show('title'); input.unlockPointer() })
canvas.addEventListener('click', () => { if (game.mode === 'playing') input.lockPointer() })

game.start()
game.toTitle()
const loop = new GameLoop({
  beforeFrame: seconds => input.update(seconds),
  step: seconds => {
    if (input.consume('pause')) {
      if (game.mode === 'playing') { game.pause(); show('pause'); input.unlockPointer() }
      else if (game.mode === 'paused') { game.resume(); show('hud'); input.lockPointer() }
    }
    game.step(seconds)
  },
  render: (alpha, seconds) => game.render(alpha, seconds),
})
loop.start()
window.setTimeout(() => show('title'), 360)
window.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.mode === 'playing') { game.pause(); show('pause') } })
;(window as unknown as { __game: unknown }).__game = { game, input }
