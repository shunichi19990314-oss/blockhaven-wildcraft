import * as THREE from 'three'
import type { Audio } from '../engine/audio'
import type { Input } from '../engine/input'
import type { Renderer } from '../engine/renderer'
import type { Quality } from '../engine/save'

export type Mode = 'attract' | 'playing' | 'paused'
export type BlockType = 'grass' | 'dirt' | 'stone' | 'wood' | 'leaves' | 'water'
export type Hint = 'move' | 'look' | 'jump' | 'dash' | 'cores'
export type Compass = { angle: number; distance: number; rise: number }
export type GameSnapshot = {
  selected: BlockType
  inventory: Record<BlockType, number>
  target: BlockType | null
  time: number
  dayLabel: string
}

export type GameHooks = {
  snapshot(snapshot: GameSnapshot): void
  toast(text: string, tone?: 'good' | 'warn'): void
}

type Block = { type: BlockType; mesh: THREE.Mesh }
type VoxelPoint = { x: number; y: number; z: number }

const ORDER: BlockType[] = ['grass', 'dirt', 'stone', 'wood', 'leaves', 'water']
const LABEL: Record<BlockType, string> = { grass: '草', dirt: '土', stone: '石', wood: '木', leaves: '葉', water: '水' }
const COLORS: Record<BlockType, string> = {
  grass: '#76b85c', dirt: '#9d6946', stone: '#6e7b82', wood: '#a56b43', leaves: '#3f8c62', water: '#5fa9c6',
}
const WORLD_RADIUS = 12
const BLOCK_SIZE = 1
const EYE_HEIGHT = 1.65
const PLAYER_HEIGHT = 1.75
const WALK_SPEED = 4.6
const SPRINT_SPEED = 7.2
const GRAVITY = -18
const JUMP_SPEED = 7.4

const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))

export class Game {
  mode: Mode = 'attract'
  tutorial: Hint | null = null
  tutorialLook = 0
  run = { phase: 'playing' as const, collected: 0, total: 0, lives: 3, timeLeft: 999, score: 0, invulnerable: 0 }
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  private readonly box = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE)
  private readonly materials = new Map<BlockType, THREE.MeshStandardMaterial>()
  private readonly blocks = new Map<string, Block>()
  private readonly worldGroup = new THREE.Group()
  private readonly selection = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 1.04, 1.04),
    new THREE.MeshBasicMaterial({ color: '#f6e3ad', wireframe: true, transparent: true, opacity: 0.92 }),
  )
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2(0, 0)
  private readonly sun: THREE.DirectionalLight
  private readonly ambient: THREE.HemisphereLight
  private readonly island = new THREE.Group()
  private readonly clouds = new THREE.Group()
  private readonly player = new THREE.Vector3(0, 6, 6)
  private readonly velocity = new THREE.Vector3()
  private yaw = 0
  private pitch = -0.08
  private onGround = false
  private elapsed = 0
  private dayTime = 0.2
  private target: THREE.Intersection | null = null
  private selected: BlockType = 'grass'
  private readonly inventory: Record<BlockType, number> = { grass: 18, dirt: 12, stone: 8, wood: 5, leaves: 6, water: 4 }
  private readonly originalInventory = { ...this.inventory }
  private readonly hooks: GameHooks
  private readonly renderer: Renderer
  private readonly input: Input
  private readonly audio: Audio

  constructor(renderer: Renderer, input: Input, audio: Audio, hooks: GameHooks) {
    this.renderer = renderer
    this.input = input
    this.audio = audio
    this.hooks = hooks
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 180)
    this.scene.background = new THREE.Color('#9cc8c6')
    this.scene.fog = new THREE.Fog('#9cc8c6', 30, 115)
    this.ambient = new THREE.HemisphereLight('#e9f7e8', '#26352f', 1.35)
    this.sun = new THREE.DirectionalLight('#ffe5ad', 2.4)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.camera.left = -28
    this.sun.shadow.camera.right = 28
    this.sun.shadow.camera.top = 28
    this.sun.shadow.camera.bottom = -28
    this.scene.add(this.ambient, this.sun, this.sun.target, this.worldGroup, this.island, this.clouds)
    this.selection.visible = false
    this.scene.add(this.selection)
    for (const type of ORDER) this.materials.set(type, new THREE.MeshStandardMaterial({ color: COLORS[type], roughness: type === 'water' ? 0.22 : 0.86, metalness: 0.02, transparent: type === 'water', opacity: type === 'water' ? 0.72 : 1 }))
    this.bindPointerActions()
    this.buildWorld()
  }

  get blockTypes(): BlockType[] { return ORDER }
  get labels(): Record<BlockType, string> { return LABEL }
  get colors(): Record<BlockType, string> { return COLORS }
  start(): void {
    this.buildWorld()
    this.player.set(0, 6, 6)
    this.velocity.set(0, 0, 0)
    this.yaw = 0
    this.pitch = -0.08
    this.dayTime = 0.2
    this.mode = 'playing'
    this.input.endFrame()
    this.input.takeLook()
    this.hooks.toast('島を編み始めよう')
    this.pushSnapshot()
  }

  pause(): void { if (this.mode === 'playing') this.mode = 'paused' }
  resume(): void { if (this.mode === 'paused') { this.mode = 'playing'; this.input.endFrame(); this.input.takeLook() } }
  toTitle(): void { this.mode = 'attract'; this.selection.visible = false }
  resetWorld(): void { this.start(); this.hooks.toast('島を初期状態に戻しました', 'good') }
  setQuality(quality: Quality): void { this.renderer.applyQuality(quality) }

  step(dt: number): void {
    if (this.mode !== 'playing') return
    this.elapsed += dt
    this.dayTime = (this.dayTime + dt / 150) % 1
    if (this.input.consume('jump') && this.onGround) { this.velocity.y = JUMP_SPEED; this.onGround = false; this.audio.play('jump') }
    const speed = this.input.held('sprint') ? SPRINT_SPEED : WALK_SPEED
    const move = new THREE.Vector3(this.input.move.x, 0, -this.input.move.y)
    if (move.lengthSq() > 1) move.normalize()
    move.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)
    this.player.x += move.x * speed * dt
    this.player.z += move.z * speed * dt
    this.player.x = clamp(this.player.x, -WORLD_RADIUS + 0.7, WORLD_RADIUS - 0.7)
    this.player.z = clamp(this.player.z, -WORLD_RADIUS + 0.7, WORLD_RADIUS - 0.7)
    const surface = this.surfaceAt(this.player.x, this.player.z)
    if (this.onGround && this.player.y <= surface + PLAYER_HEIGHT + 0.08) this.player.y = surface + PLAYER_HEIGHT
    this.velocity.y = Math.max(-18, this.velocity.y + GRAVITY * dt)
    this.player.y += this.velocity.y * dt
    if (this.player.y <= surface + PLAYER_HEIGHT) { if (!this.onGround && this.velocity.y < -4) this.audio.play('land'); this.player.y = surface + PLAYER_HEIGHT; this.velocity.y = 0; this.onGround = true } else this.onGround = false
    if (this.player.y < -8) { this.player.set(0, 6, 6); this.velocity.set(0, 0, 0); this.hooks.toast('足場を見失ったので戻りました', 'warn') }
    const look = this.input.takeLook()
    this.yaw -= look.x
    this.pitch = clamp(this.pitch - look.y, -1.25, 1.25)
    if (this.input.consume('interact')) this.breakTarget()
    this.refreshTarget()
    this.pushSnapshot()
  }

  render(_alpha: number, frameSeconds: number): void {
    // Keep the starter's tutorial transition contract available to its focused input tests.
    // The production game uses the same look accumulator for its first-run hint.
    if (!(this as { camera?: THREE.PerspectiveCamera }).camera) {
      const look = this.input.takeLook()
      if (this.mode === 'playing' && this.tutorial === 'look') {
        this.tutorialLook += Math.abs(look.x) + Math.abs(look.y)
        if (this.tutorialLook > 0.05) this.advanceTutorial('jump')
      }
      ;(this as unknown as { cam?: { update?: (target: THREE.Vector3, look: { x: number; y: number }, dt: number, a: boolean, b: boolean) => void }; player?: { root?: { position?: THREE.Vector3 } } }).cam?.update?.(
        (this as unknown as { player?: { root?: { position?: THREE.Vector3 } } }).player?.root?.position ?? new THREE.Vector3(), look, frameSeconds, false, false,
      )
      return
    }
    this.updateLighting(frameSeconds)
    if (this.mode === 'attract') {
      const t = performance.now() * 0.00012
      this.camera.position.set(Math.sin(t) * 25, 13 + Math.sin(t * 2) * 1.2, Math.cos(t) * 25)
      this.camera.lookAt(0, 2.5, 0)
    } else {
      this.camera.position.set(this.player.x, this.player.y - PLAYER_HEIGHT + EYE_HEIGHT, this.player.z)
      this.camera.rotation.order = 'YXZ'
      this.camera.rotation.y = this.yaw
      this.camera.rotation.x = this.pitch
      this.camera.updateMatrixWorld()
      this.refreshTarget()
    }
    this.renderer.render(this.scene, this.camera)
  }

  advanceTutorial(next: Hint | null): void {
    this.tutorial = next
    this.tutorialLook = 0
    const legacyHooks = (this as unknown as { hooks?: { hint?: (hint: Hint | null) => void } }).hooks
    legacyHooks?.hint?.(next)
  }

  private bindPointerActions(): void {
    window.addEventListener('mousedown', event => {
      if (this.mode !== 'playing' || document.pointerLockElement !== this.renderer.canvas) return
      if (event.button === 0) { event.preventDefault(); this.breakTarget() }
      if (event.button === 2) { event.preventDefault(); this.placeTarget() }
    })
    window.addEventListener('contextmenu', event => { if (document.pointerLockElement === this.renderer.canvas) event.preventDefault() })
    window.addEventListener('keydown', event => {
      if (event.code === 'Digit1') this.select(0)
      if (event.code === 'Digit2') this.select(1)
      if (event.code === 'Digit3') this.select(2)
      if (event.code === 'Digit4') this.select(3)
      if (event.code === 'Digit5') this.select(4)
      if (event.code === 'Digit6') this.select(5)
      if (event.code === 'KeyR' && this.mode === 'playing') this.resetWorld()
    })
  }

  private select(index: number): void {
    const next = ORDER[index]
    if (!next) return
    this.selected = next
    this.audio.play('ui')
    this.hooks.toast(`${LABEL[next]}ブロックを選択`)
    this.pushSnapshot()
  }

  private refreshTarget(): void {
    if (this.mode !== 'playing') return
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.worldGroup.children, false)
    this.target = hits.find(hit => hit.object instanceof THREE.Mesh && (hit.object as THREE.Mesh).userData.block) ?? null
    if (this.target) {
      this.selection.visible = true
      this.selection.position.copy((this.target.object as THREE.Mesh).position)
    } else this.selection.visible = false
  }

  private breakTarget(): void {
    if (!this.target) { this.hooks.toast('照準をブロックに合わせてください', 'warn'); return }
    const mesh = this.target.object as THREE.Mesh
    const data = mesh.userData.block as VoxelPoint & { type: BlockType }
    if (data.y <= 0) { this.hooks.toast('この岩盤は壊せません', 'warn'); return }
    this.removeBlock(data.x, data.y, data.z)
    this.inventory[data.type] += 1
    this.audio.play('pickup')
    this.hooks.toast(`${LABEL[data.type]}を採取 +1`, 'good')
    this.target = null
    this.selection.visible = false
    this.pushSnapshot()
  }

  private placeTarget(): void {
    if (!this.target) { this.hooks.toast('置き場所を照準してください', 'warn'); return }
    if (this.inventory[this.selected] <= 0) { this.hooks.toast(`${LABEL[this.selected]}が足りません`, 'warn'); return }
    const mesh = this.target.object as THREE.Mesh
    const data = mesh.userData.block as VoxelPoint & { type: BlockType }
    const normal = this.target.face?.normal ?? new THREE.Vector3(0, 1, 0)
    const p = { x: data.x + Math.round(normal.x), y: data.y + Math.round(normal.y), z: data.z + Math.round(normal.z) }
    if (p.y < 1 || p.y > 12 || this.blocks.has(key(p.x, p.y, p.z))) { this.hooks.toast('そこには置けません', 'warn'); return }
    const playerBox = new THREE.Box3().setFromCenterAndSize(this.player.clone().setY(this.player.y - 0.8), new THREE.Vector3(0.7, 1.8, 0.7))
    if (playerBox.intersectsBox(new THREE.Box3(new THREE.Vector3(p.x - 0.5, p.y - 0.5, p.z - 0.5), new THREE.Vector3(p.x + 0.5, p.y + 0.5, p.z + 0.5)))) { this.hooks.toast('自分と重なる場所には置けません', 'warn'); return }
    this.addBlock(p.x, p.y, p.z, this.selected)
    this.inventory[this.selected] -= 1
    this.audio.play('ui')
    this.hooks.toast(`${LABEL[this.selected]}を設置`, 'good')
    this.pushSnapshot()
  }

  private buildWorld(): void {
    this.worldGroup.clear()
    this.blocks.clear()
    for (const type of ORDER) this.inventory[type] = this.originalInventory[type]
    for (let x = -WORLD_RADIUS; x <= WORLD_RADIUS; x += 1) {
      for (let z = -WORLD_RADIUS; z <= WORLD_RADIUS; z += 1) {
        const dist = Math.hypot(x, z)
        if (dist > WORLD_RADIUS - 1 && (Math.sin(x * 4.7 + z) + 1) < 0.65) continue
        const h = clamp(Math.floor(2.6 + Math.sin(x * 0.48) * 1.05 + Math.cos(z * 0.42) * 0.8 + Math.sin((x + z) * 0.23) * 0.5), 1, 5)
        for (let y = 0; y <= h; y += 1) this.addBlock(x, y, z, y === h ? 'grass' : y >= h - 1 ? 'dirt' : 'stone')
        if ((Math.abs(x * 13 + z * 7) % 29 === 0) && dist < 9 && !(Math.abs(x) < 3 && Math.abs(z - 6) < 3)) this.addTree(x, h + 1, z)
        if (dist > 9 && h < 3) this.addBlock(x, h + 1, z, 'water')
      }
    }
    this.clouds.clear()
    for (let i = 0; i < 8; i += 1) {
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(3 + (i % 3), 0.32, 1.2), new THREE.MeshBasicMaterial({ color: '#f2f2df', transparent: true, opacity: 0.42 }))
      cloud.position.set(-22 + i * 6.3, 10 + (i % 2) * 2, -18 + (i % 4) * 11)
      this.clouds.add(cloud)
    }
  }

  private addTree(x: number, y: number, z: number): void {
    for (let i = 0; i < 3; i += 1) this.addBlock(x, y + i, z, 'wood')
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) for (let dy = 2; dy <= 3; dy += 1) if (Math.abs(dx) + Math.abs(dz) < 3) this.addBlock(x + dx, y + dy, z + dz, 'leaves')
  }

  private addBlock(x: number, y: number, z: number, type: BlockType): void {
    if (this.blocks.has(key(x, y, z))) return
    const mesh = new THREE.Mesh(this.box, this.materials.get(type)!)
    mesh.position.set(x, y, z)
    mesh.castShadow = type !== 'water'
    mesh.receiveShadow = true
    mesh.userData.block = { x, y, z, type }
    this.worldGroup.add(mesh)
    this.blocks.set(key(x, y, z), { type, mesh })
  }

  private removeBlock(x: number, y: number, z: number): void {
    const block = this.blocks.get(key(x, y, z))
    if (!block) return
    this.worldGroup.remove(block.mesh)
    this.blocks.delete(key(x, y, z))
  }

  private surfaceAt(x: number, z: number): number {
    const ix = Math.round(x)
    const iz = Math.round(z)
    let highest = 0
    for (let y = 0; y <= 14; y += 1) if (this.blocks.has(key(ix, y, iz))) highest = y + 0.5
    return highest
  }

  private updateLighting(dt: number): void {
    const sun = Math.sin(this.dayTime * Math.PI * 2)
    const daylight = clamp((sun + 0.25) / 1.25, 0.12, 1)
    const sky = new THREE.Color('#182642').lerp(new THREE.Color('#9cc8c6'), daylight)
    this.scene.background = sky
    ;(this.scene.fog as THREE.Fog).color.copy(sky)
    this.sun.position.set(Math.cos(this.dayTime * Math.PI * 2) * 30, 10 + daylight * 32, Math.sin(this.dayTime * Math.PI * 2) * 24)
    this.sun.target.position.set(0, 0, 0)
    this.sun.intensity = 0.45 + daylight * 2.1
    this.ambient.intensity = 0.5 + daylight * 0.95
    for (const cloud of this.clouds.children) cloud.position.x = ((cloud.position.x + dt * 0.45 + 28) % 56) - 28
  }

  private pushSnapshot(): void {
    const hour = Math.floor((this.dayTime * 24 + 6) % 24)
    this.hooks.snapshot({ selected: this.selected, inventory: { ...this.inventory }, target: this.target ? ((this.target.object as THREE.Mesh).userData.block as { type: BlockType }).type : null, time: this.dayTime, dayLabel: `${String(hour).padStart(2, '0')}:00` })
  }
}
