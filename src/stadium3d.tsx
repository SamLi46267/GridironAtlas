import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { XRButton } from 'three/addons/webxr/XRButton.js'
import { Pause, Play, RotateCcw, Glasses, Eye } from 'lucide-react'
import { colors, isReducedMotion, teams as teamNames, useAtlas } from './data'
import {
  getPlay,
  resolvePlayState,
  sampleRoute,
  type BallAction,
  type PlayConcept,
  type PlayPlayer,
} from './playbooks'

export type StadiumMode = 'play' | 'formation' | 'kicking' | 'passing'
export type CameraPreset = 'broadcast' | 'all22' | 'qb' | 'sideline'

export type FormationStarter = {
  name: string
  pos: string
  role?: string
  tierLevel?: number
  rank?: number
  id?: string
  number?: string
  stat?: string
}

export type FgZone = {
  label: string
  made: number
  att: number
  dist: number
}

export type PassingMetrics = {
  adot?: number | null
  airYards?: number | null
  yac?: number | null
  cpoe?: number | null
  epa?: number | null
  compPct?: number | null
  attempts?: number | null
}

export type Stadium3DProps = {
  mode: StadiumMode
  /** Play mode: index into NFL_PLAYS (0..23) */
  playIndex?: number
  /** Play mode: optional direct PlayConcept override */
  play?: PlayConcept
  /** Play mode: highlighted player role (e.g. 'WR', 'QB', 'LB') */
  role?: string
  /** Play mode: active tactical branch (0..3) synced to choices A/B/C/D */
  branch?: number
  /** Play mode: externally controlled animation progress (0..1); omit for built-in Play/Pause/Speed/Scrubber HUD */
  progress?: number
  /** Play mode: optional callback when internal scrubber/playback updates progress */
  onProgressChange?: (progress: number) => void
  /** 3-letter NFL team code (e.g. 'KC', 'PHI') for endzones & jersey accent */
  team?: string
  /** Formation mode: offensive or defensive starting lineup */
  unit?: 'offense' | 'defense'
  /** Formation mode: up to 11 starters rendered on the 3D field */
  starters?: FormationStarter[]
  /** Kicking mode: field goal distance range buckets */
  fgZones?: FgZone[]
  /** Passing mode: QB passing depth & efficiency metrics */
  passing?: PassingMetrics
  /** Optional subject label for kicking/passing scouting modes */
  playerName?: string
  /** Callback invoked when a user clicks (or XR-selects) a 3D player token */
  onSelectPlayer?: (id: string) => void
  /** Initial camera preset (defaults to 'broadcast') */
  initialCamera?: CameraPreset
  /** Optional explicit canvas height in pixels */
  height?: number
  /** Optional extra CSS class */
  className?: string
}

// ============================================================================
// Field Coordinate System (matches 2D Playbook SVG 0..160 × 0..100)
// ============================================================================
const FIELD_LEN = 64 // X in [-32, +32]; playing field [-26.4, +26.4] = 52.8 units = 100 yds
const FIELD_WID = 30 // Z in [-15, +15]; 53.3 yds scaled nicely for broadcast readability
const UNITS_PER_YARD = 52.8 / 100 // 0.528 world units per yard
const RIGHT_GOALPOST_X = FIELD_LEN / 2 // +32 (back of right endzone)
const SKY_COLOR = 0x07111e

export function fieldToWorld(x: number, y: number, elevation = 0): THREE.Vector3 {
  const wx = ((x - 80) / 160) * FIELD_LEN
  const wz = ((y - 50) / 100) * FIELD_WID
  return new THREE.Vector3(wx, elevation, wz)
}

type PickInfo = {
  id?: string
  title: string
  subtitle: string
  detail?: string
  group: THREE.Object3D
  ring?: THREE.Mesh
  fgArc?: THREE.CatmullRomCurve3
}

type AnimatedPlayActor = {
  group: THREE.Group
  route: [number, number][]
  highlight: boolean
  auraRing?: THREE.Mesh
  side: 'offense' | 'defense'
}

type DynamicSceneState = {
  pickables: THREE.Object3D[]
  actors: AnimatedPlayActor[]
  ball?: THREE.Mesh
  ballCurve?: THREE.CatmullRomCurve3
  ballStart?: THREE.Vector3
  ballTarget?: THREE.Vector3
  ballAction: BallAction
  highlightTrail?: THREE.Line
  highlightRoute?: [number, number][]
  highlightSide?: 'offense' | 'defense'
  highlightIndex?: number
  kickingCurves: { curve: THREE.CatmullRomCurve3; dist: number; label: string }[]
  activeKickingCurveIndex: number
  passingArcCurve?: THREE.CatmullRomCurve3
  pulsingRings: THREE.Mesh[]
  losWorldX: number
}

type TooltipState = {
  x: number
  y: number
  title: string
  subtitle: string
  detail?: string
}

const TIER_COLORS: Record<number, number> = {
  0: 0x64748b,
  1: 0x94a3b8,
  2: 0x68b8ff,
  3: 0x64dac9,
  4: 0xb7e48b,
  5: 0xffc361,
}

const DEFAULT_FG_ZONES: FgZone[] = [
  { label: '20–29 yd', made: 11, att: 11, dist: 25 },
  { label: '30–39 yd', made: 10, att: 11, dist: 35 },
  { label: '40–49 yd', made: 8, att: 10, dist: 45 },
  { label: '50+ yd', made: 5, att: 7, dist: 54 },
]

// ============================================================================
// Resource Cleanup Helper (Zero-Leak Disposal)
// ============================================================================
function disposeMaterial(mat: THREE.Material, disposedTex: Set<THREE.Texture>, disposedMat: Set<THREE.Material>) {
  if (disposedMat.has(mat)) return
  disposedMat.add(mat)
  const record = mat as unknown as Record<string, unknown>
  const texKeys = ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap', 'alphaMap', 'aoMap', 'lightMap']
  for (const key of texKeys) {
    const val = record[key]
    if (val instanceof THREE.Texture && !disposedTex.has(val)) {
      disposedTex.add(val)
      val.dispose()
    }
  }
  mat.dispose()
}

function disposeObjectTree(root: THREE.Object3D) {
  const disposedGeo = new Set<THREE.BufferGeometry>()
  const disposedMat = new Set<THREE.Material>()
  const disposedTex = new Set<THREE.Texture>()

  root.traverse(obj => {
    const meshLike = obj as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite
    if ('geometry' in meshLike && meshLike.geometry instanceof THREE.BufferGeometry) {
      if (!disposedGeo.has(meshLike.geometry)) {
        disposedGeo.add(meshLike.geometry)
        meshLike.geometry.dispose()
      }
    }
    if ('material' in meshLike && meshLike.material) {
      const m = meshLike.material
      if (Array.isArray(m)) {
        for (const item of m) disposeMaterial(item, disposedTex, disposedMat)
      } else {
        disposeMaterial(m, disposedTex, disposedMat)
      }
    }
  })
}

// ============================================================================
// Procedural Textures (Mowed Turf, Football Pigskin, Floating Badges)
// ============================================================================
function createTurfTexture(team?: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const W = 2048
  const H = 1024
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const ezPx = (14 / 160) * W // 179.2 px
  const fieldPx = W - ezPx * 2 // 1689.6 px = 100 yds
  const yardPx = fieldPx / 100

  // Base emerald turf
  ctx.fillStyle = '#0d4e34'
  ctx.fillRect(0, 0, W, H)

  // Mowed alternating 5-yard stripes
  for (let yd = 0; yd < 100; yd += 5) {
    const x = ezPx + yd * yardPx
    ctx.fillStyle = (yd / 5) % 2 === 0 ? '#115d3e' : '#0c4b32'
    ctx.fillRect(x, 0, yardPx * 5 + 1, H)
  }

  // Subtle turf grain texture
  ctx.fillStyle = 'rgba(255,255,255,0.018)'
  for (let i = 0; i < 900; i++) {
    const gx = ((i * 7919) % 1000) / 1000 * fieldPx + ezPx
    const gy = ((i * 3571) % 1000) / 1000 * H
    ctx.fillRect(gx, gy, 3, 2)
  }

  // Endzones (team-tinted when team prop provided)
  const accentHex = (team && colors[team]) || '#0e4c5c'
  const drawEndzone = (x0: number, isRight: boolean) => {
    ctx.save()
    ctx.fillStyle = '#082530'
    ctx.fillRect(x0, 0, ezPx, H)
    ctx.globalAlpha = 0.72
    ctx.fillStyle = accentHex
    ctx.fillRect(x0, 0, ezPx, H)
    ctx.globalAlpha = 0.14
    ctx.fillStyle = '#000000'
    for (let s = -H; s < H + ezPx; s += 38) {
      ctx.beginPath()
      ctx.moveTo(x0, s)
      ctx.lineTo(x0 + ezPx, s + ezPx * 0.65)
      ctx.lineTo(x0 + ezPx, s + ezPx * 0.65 + 16)
      ctx.lineTo(x0, s + 16)
      ctx.closePath()
      ctx.fill()
    }
    ctx.globalAlpha = 0.88
    ctx.fillStyle = '#f8fafc'
    ctx.font = '800 66px Inter, "Segoe UI", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const labelText = team && teamNames[team]
      ? teamNames[team].split(' ').slice(-1)[0].toUpperCase()
      : 'GRIDIRON ATLAS'
    ctx.translate(x0 + ezPx / 2, H / 2)
    ctx.rotate(isRight ? Math.PI / 2 : -Math.PI / 2)
    ctx.fillText(labelText, 0, 0, H - 140)
    ctx.restore()
  }
  drawEndzone(0, false)
  drawEndzone(W - ezPx, true)

  // Sideline white border
  ctx.strokeStyle = 'rgba(241, 248, 245, 0.92)'
  ctx.lineWidth = 10
  ctx.strokeRect(5, 5, W - 10, H - 10)

  // Goal lines
  ctx.fillStyle = 'rgba(248, 252, 250, 0.94)'
  ctx.fillRect(ezPx - 4, 0, 8, H)
  ctx.fillRect(W - ezPx - 4, 0, 8, H)

  // Yard lines every 5 yards + hash marks every 1 yard
  for (let yd = 1; yd < 100; yd++) {
    const x = ezPx + yd * yardPx
    if (yd % 5 === 0) {
      ctx.fillStyle = yd % 10 === 0 ? 'rgba(242, 250, 246, 0.72)' : 'rgba(220, 242, 232, 0.36)'
      ctx.fillRect(x - (yd % 10 === 0 ? 2 : 1.2), 14, yd % 10 === 0 ? 4 : 2.4, H - 28)
    } else {
      // Sideline & inner NFL hash marks
      ctx.fillStyle = 'rgba(226, 245, 238, 0.55)'
      ctx.fillRect(x - 1, 22, 2, 16)
      ctx.fillRect(x - 1, H - 38, 2, 16)
      ctx.fillRect(x - 1, H * 0.38 - 8, 2, 16)
      ctx.fillRect(x - 1, H * 0.62 - 8, 2, 16)
    }
  }

  // Painted yard numbers (10..50..10)
  const nums = ['10', '20', '30', '40', '50', '40', '30', '20', '10']
  ctx.fillStyle = 'rgba(244, 252, 248, 0.74)'
  ctx.font = '800 54px Inter, "Segoe UI", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  nums.forEach((num, idx) => {
    const x = ezPx + (idx + 1) * 10 * yardPx
    // Bottom numbers (upright)
    ctx.fillText(num, x, H - 112)
    // Top numbers (inverted like a real NFL field)
    ctx.save()
    ctx.translate(x, 112)
    ctx.rotate(Math.PI)
    ctx.fillText(num, 0, 0)
    ctx.restore()
  })

  // Midfield 50-yard crest
  const cx = W / 2
  const cy = H / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, 82, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(8, 22, 34, 0.52)'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = team && colors[team] ? colors[team] : '#ffc361'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, 68, 0, Math.PI * 2)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = 'rgba(100, 218, 201, 0.75)'
  ctx.stroke()
  ctx.fillStyle = '#f8fafc'
  ctx.font = '800 44px Inter, "Segoe UI", Arial, sans-serif'
  ctx.fillText(team || 'GA', cx, cy + 2)
  ctx.restore()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = Math.min(maxAnisotropy, 8)
  tex.needsUpdate = true
  return tex
}

function createFootballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 128)
  grad.addColorStop(0, '#9a4f25')
  grad.addColorStop(0.5, '#7a3c19')
  grad.addColorStop(1, '#58280e')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 128)

  // End stripes
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)'
  ctx.fillRect(36, 0, 10, 128)
  ctx.fillRect(210, 0, 10, 128)

  // White laces centered on top seam
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(92, 60, 72, 6)
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(98 + i * 11, 48, 4, 30)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createBadgeSprite(title: string, subtitle?: string, accent = '#ffc361'): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = subtitle ? 92 : 68
  const ctx = canvas.getContext('2d')!
  const w = canvas.width
  const h = canvas.height
  const r = 18

  ctx.beginPath()
  ctx.moveTo(r, 4)
  ctx.lineTo(w - r, 4)
  ctx.quadraticCurveTo(w - 4, 4, w - 4, r)
  ctx.lineTo(w - 4, h - r)
  ctx.quadraticCurveTo(w - 4, h - 4, w - r, h - 4)
  ctx.lineTo(r, h - 4)
  ctx.quadraticCurveTo(4, h - 4, 4, h - r)
  ctx.lineTo(4, r)
  ctx.quadraticCurveTo(4, 4, r, 4)
  ctx.closePath()
  ctx.fillStyle = 'rgba(8, 15, 25, 0.9)'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = accent
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f8fafc'
  ctx.font = subtitle ? '800 30px Inter, "Segoe UI", Arial, sans-serif' : '800 34px Inter, "Segoe UI", Arial, sans-serif'
  ctx.fillText(title, w / 2, subtitle ? 33 : h / 2, w - 24)
  if (subtitle) {
    ctx.fillStyle = accent
    ctx.font = '700 22px Inter, "Segoe UI", Arial, sans-serif'
    ctx.fillText(subtitle, w / 2, 66, w - 24)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(subtitle ? 3.5 : 2.6, subtitle ? 1.25 : 0.72, 1)
  return sprite
}

// ============================================================================
// Static Stadium Builder (Turf, Goalposts, Bowl Rim, Floodlight Stanchions)
// ============================================================================
function buildStaticStadium(team: string | undefined, maxAnisotropy: number) {
  const group = new THREE.Group()
  group.name = 'staticStadium'

  // Outer stadium apron
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(FIELD_LEN + 10, 0.4, FIELD_WID + 9),
    new THREE.MeshStandardMaterial({ color: 0x0b1622, roughness: 0.92, metalness: 0.08 }),
  )
  apron.position.y = -0.22
  apron.receiveShadow = true
  group.add(apron)

  // Glowing turf field mesh
  const turfTex = createTurfTexture(team, maxAnisotropy)
  const turfMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughness: 0.84,
    metalness: 0.04,
  })
  const turf = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_LEN, FIELD_WID), turfMat)
  turf.rotation.x = -Math.PI / 2
  turf.position.y = 0.01
  turf.receiveShadow = true
  group.add(turf)

  // Yellow NFL Goalposts at both endlines (-32 and +32)
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x423000,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.5,
  })
  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xef4444 })

  for (const sign of [-1, 1] as const) {
    const postGroup = new THREE.Group()
    const baseX = sign * (FIELD_LEN / 2 + 0.65)
    // Support stem + gooseneck
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 2.5, 10), padMat)
    stem.position.set(baseX + sign * 0.8, 1.25, 0)
    postGroup.add(stem)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 10), postMat)
    neck.rotation.z = Math.PI / 2
    neck.position.set(baseX + sign * 0.3, 2.5, 0)
    postGroup.add(neck)
    // Crossbar
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.4, 12), postMat)
    crossbar.rotation.x = Math.PI / 2
    crossbar.position.set(baseX - sign * 0.2, 2.5, 0)
    crossbar.castShadow = true
    postGroup.add(crossbar)
    // Twin yellow uprights + wind ribbons
    for (const zSide of [-2.7, 2.7]) {
      const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.2, 10), postMat)
      upright.position.set(baseX - sign * 0.2, 5.6, zSide)
      upright.castShadow = true
      postGroup.add(upright)
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.05), ribbonMat)
      ribbon.position.set(baseX - sign * 0.35, 8.72, zSide)
      postGroup.add(ribbon)
    }
    group.add(postGroup)
  }

  // Sleek low-profile stadium bowl rim & glowing LED ribbon board
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f1c2b, roughness: 0.75, metalness: 0.28 })
  const ledColor = new THREE.Color((team && colors[team]) || '#64dac9')
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColor,
    emissive: ledColor,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  })
  const halfX = FIELD_LEN / 2 + 4.8
  const halfZ = FIELD_WID / 2 + 4.2

  const sides: { size: [number, number, number]; pos: [number, number, number] }[] = [
    { size: [halfX * 2 + 1.2, 2.1, 0.8], pos: [0, 0.9, -halfZ] },
    { size: [halfX * 2 + 1.2, 2.1, 0.8], pos: [0, 0.9, halfZ] },
    { size: [0.8, 2.1, halfZ * 2], pos: [-halfX, 0.9, 0] },
    { size: [0.8, 2.1, halfZ * 2], pos: [halfX, 0.9, 0] },
  ]
  for (const s of sides) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(...s.size), wallMat)
    wall.position.set(...s.pos)
    wall.receiveShadow = true
    group.add(wall)
  }

  // Glowing inner LED fascia strips
  const ledStrips: { size: [number, number, number]; pos: [number, number, number] }[] = [
    { size: [halfX * 2, 0.26, 0.12], pos: [0, 1.85, -halfZ + 0.44] },
    { size: [halfX * 2, 0.26, 0.12], pos: [0, 1.85, halfZ - 0.44] },
    { size: [0.12, 0.26, halfZ * 2], pos: [-halfX + 0.44, 1.85, 0] },
    { size: [0.12, 0.26, halfZ * 2], pos: [halfX - 0.44, 1.85, 0] },
  ]
  for (const l of ledStrips) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(...l.size), ledMat)
    strip.position.set(...l.pos)
    group.add(strip)
  }

  // 4 Corner Stadium Floodlight Stanchions
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.65 })
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff5d6,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  })
  const corners: [number, number][] = [
    [-halfX + 1.5, -halfZ + 1.0],
    [halfX - 1.5, -halfZ + 1.0],
    [-halfX + 1.5, halfZ - 1.0],
    [halfX - 1.5, halfZ - 1.0],
  ]
  for (const [cx, cz] of corners) {
    const stanchion = new THREE.Group()
    stanchion.position.set(cx, 0, cz)
    stanchion.lookAt(0, 0, 0)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 17, 10), towerMat)
    pole.position.y = 8.5
    stanchion.add(pole)
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.7, 0.45), towerMat)
    head.position.set(0, 17.2, 0.1)
    head.rotation.x = 0.42
    stanchion.add(head)
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.35), bulbMat)
    bank.position.set(0, 17.1, 0.36)
    bank.rotation.x = 0.42
    stanchion.add(bank)
    group.add(stanchion)
  }

  return { group, turfMat, ledMat }
}

// ============================================================================
// 3D Player Token & Route Builders
// ============================================================================
function createPlayerToken(opts: {
  jerseyColor: number
  helmetColor: number
  ringColor: number
  highlight?: boolean
  badgeTitle?: string
  badgeSub?: string
  badgeAccent?: string
  facingRad?: number
}): { group: THREE.Group; ring: THREE.Mesh; auraRing?: THREE.Mesh; hitMesh: THREE.Mesh } {
  const group = new THREE.Group()

  // Base shadow disc
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.62, 0.14, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.35 }),
  )
  base.position.y = 0.08
  base.receiveShadow = true
  group.add(base)

  // Glowing base ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: opts.ringColor,
    emissive: opts.ringColor,
    emissiveIntensity: opts.highlight ? 1.5 : 0.75,
    roughness: 0.3,
  })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, opts.highlight ? 0.095 : 0.065, 10, 24), ringMat)
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.09
  group.add(ring)

  let auraRing: THREE.Mesh | undefined
  if (opts.highlight) {
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xffc361,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    auraRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.04, 28), auraMat)
    auraRing.rotation.x = -Math.PI / 2
    auraRing.position.y = 0.07
    group.add(auraRing)
  }

  // Torso (jersey)
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: opts.jerseyColor,
    emissive: opts.highlight ? opts.jerseyColor : 0x000000,
    emissiveIntensity: opts.highlight ? 0.32 : 0,
    roughness: 0.48,
    metalness: 0.14,
  })
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.96, 16), jerseyMat)
  torso.position.y = 0.63
  torso.castShadow = true
  group.add(torso)

  // Shoulder pads
  const pads = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.34, 0.28, 16), jerseyMat)
  pads.position.y = 1.15
  pads.castShadow = true
  group.add(pads)

  // Metallic helmet
  const helmetMat = new THREE.MeshStandardMaterial({
    color: opts.helmetColor,
    emissive: opts.highlight ? 0xffa726 : 0x000000,
    emissiveIntensity: opts.highlight ? 0.22 : 0,
    roughness: 0.24,
    metalness: 0.46,
  })
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), helmetMat)
  helmet.position.y = 1.54
  helmet.castShadow = true
  group.add(helmet)

  // Facemask visor band (oriented along +X local forward)
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.355, 0.355, 0.12, 14, 1, true, Math.PI / 2 - 0.65, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.15, metalness: 0.85, side: THREE.DoubleSide }),
  )
  visor.position.y = 1.53
  group.add(visor)

  if (opts.badgeTitle) {
    const sprite = createBadgeSprite(opts.badgeTitle, opts.badgeSub, opts.badgeAccent || '#ffc361')
    sprite.position.y = opts.badgeSub ? 2.85 : 2.55
    group.add(sprite)
  }

  // Generous invisible raycast cylinder for smooth desktop click & XR pointer selection
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 2.4, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  )
  hitMesh.position.y = 1.15
  group.add(hitMesh)

  if (opts.facingRad != null) {
    group.rotation.y = opts.facingRad
  }

  return { group, ring, auraRing, hitMesh }
}

function addLineOfScrimmage(parent: THREE.Group, losX: number, firstDownX?: number) {
  const losW = fieldToWorld(losX, 50, 0.05)
  const losMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.92,
  })
  const losBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, FIELD_WID - 0.2), losMat)
  losBar.position.set(losW.x, 0.04, 0)
  parent.add(losBar)

  // Soft volumetric glow halo under LOS
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  const losGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, FIELD_WID - 0.2), glowMat)
  losGlow.rotation.x = -Math.PI / 2
  losGlow.position.set(losW.x, 0.03, 0)
  parent.add(losGlow)

  if (firstDownX != null && firstDownX > 14 && firstDownX < 146) {
    const fdW = fieldToWorld(firstDownX, 50, 0.05)
    const fdMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.85,
    })
    const fdBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, FIELD_WID - 0.2), fdMat)
    fdBar.position.set(fdW.x, 0.04, 0)
    parent.add(fdBar)
  }
}

function addRouteArrow(
  parent: THREE.Group,
  waypoints: [number, number][],
  colorHex: number,
  radius: number,
  opacity: number,
  elevation = 0.28,
) {
  if (waypoints.length < 2) return
  const pts = waypoints.map(([x, y]) => fieldToWorld(x, y, elevation))
  // Ensure total length is meaningful
  let totalDist = 0
  for (let i = 1; i < pts.length; i++) totalDist += pts[i].distanceTo(pts[i - 1])
  if (totalDist < 0.7) return

  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12)
  const segs = Math.max(12, Math.min(48, Math.round(totalDist * 3)))
  const tubeGeo = new THREE.TubeGeometry(curve, segs, radius, 8, false)
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: opacity > 0.8 ? 1.15 : 0.65,
    transparent: opacity < 0.99,
    opacity,
    roughness: 0.35,
  })
  const tube = new THREE.Mesh(tubeGeo, mat)
  parent.add(tube)

  // 3D Arrowhead cone aligned to final route tangent
  const endPt = curve.getPoint(1)
  const tangent = curve.getTangent(1).normalize()
  const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.9, radius * 6.8, 10), mat)
  cone.position.copy(endPt)
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
  parent.add(cone)
}

function createFootballMesh(): THREE.Mesh {
  const tex = createFootballTexture()
  const geo = new THREE.SphereGeometry(0.36, 18, 14)
  geo.scale(1.6, 0.9, 0.9)
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.52,
    metalness: 0.08,
  })
  const ball = new THREE.Mesh(geo, mat)
  ball.castShadow = true
  return ball
}

function buildParabolicCurve(start: THREE.Vector3, end: THREE.Vector3, peakHeight: number): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = []
  const steps = 16
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = new THREE.Vector3().lerpVectors(start, end, t)
    p.y = start.y + (end.y - start.y) * t + Math.sin(t * Math.PI) * peakHeight
    pts.push(p)
  }
  return new THREE.CatmullRomCurve3(pts)
}

// ============================================================================
// Formation Slot Layout Mapper (11-Personnel Offense & 4-2-5 Nickel Defense)
// ============================================================================
const OFFENSE_FORMATION_SLOTS: { key: string; match: string[]; x: number; y: number }[] = [
  { key: 'C', match: ['C'], x: 76.5, y: 50 },
  { key: 'LG', match: ['G', 'LG', 'OG', 'OL'], x: 75.5, y: 44.5 },
  { key: 'RG', match: ['G', 'RG', 'OG', 'OL'], x: 75.5, y: 55.5 },
  { key: 'LT', match: ['OT', 'LT', 'T', 'OL'], x: 74.5, y: 38.5 },
  { key: 'RT', match: ['OT', 'RT', 'T', 'OL'], x: 74.5, y: 61.5 },
  { key: 'QB', match: ['QB'], x: 67.5, y: 50 },
  { key: 'RB', match: ['RB', 'HB', 'FB'], x: 65.5, y: 41.5 },
  { key: 'TE', match: ['TE', 'FB'], x: 75.5, y: 68 },
  { key: 'WR1', match: ['WR'], x: 75.5, y: 15 },
  { key: 'WR2', match: ['WR'], x: 75.5, y: 85 },
  { key: 'SL', match: ['WR', 'TE', 'RB', 'FB'], x: 73.0, y: 29 },
]

const DEFENSE_FORMATION_SLOTS: { key: string; match: string[]; x: number; y: number }[] = [
  { key: 'LE', match: ['EDGE', 'DE', 'OLB', 'DL'], x: 81.5, y: 38 },
  { key: 'DT1', match: ['DT', 'NT', 'DL'], x: 81.2, y: 46 },
  { key: 'DT2', match: ['DT', 'NT', 'DL'], x: 81.2, y: 54 },
  { key: 'RE', match: ['EDGE', 'DE', 'OLB', 'DL'], x: 81.5, y: 62 },
  { key: 'MIKE', match: ['LB', 'MLB', 'ILB'], x: 88.0, y: 44 },
  { key: 'WILL', match: ['LB', 'OLB', 'ILB'], x: 88.0, y: 56 },
  { key: 'LCB', match: ['CB', 'DB'], x: 85.0, y: 15 },
  { key: 'NB', match: ['CB', 'S', 'LB', 'DB'], x: 86.0, y: 72 },
  { key: 'RCB', match: ['CB', 'DB'], x: 85.0, y: 86 },
  { key: 'FS', match: ['S', 'FS', 'SS', 'DB'], x: 99.0, y: 36 },
  { key: 'SS', match: ['S', 'SS', 'FS', 'DB'], x: 97.5, y: 64 },
]

function assignFormationSlots(starters: FormationStarter[], unit: 'offense' | 'defense') {
  const slots = unit === 'defense' ? DEFENSE_FORMATION_SLOTS : OFFENSE_FORMATION_SLOTS
  const used = new Set<number>()
  const placed: { starter: FormationStarter; slot: (typeof slots)[number] }[] = []
  const unassigned: FormationStarter[] = []

  for (const starter of starters.slice(0, 11)) {
    const posUp = (starter.role || starter.pos || '').toUpperCase()
    const slotIdx = slots.findIndex((s, i) => !used.has(i) && s.match.includes(posUp))
    if (slotIdx >= 0) {
      used.add(slotIdx)
      placed.push({ starter, slot: slots[slotIdx] })
    } else {
      unassigned.push(starter)
    }
  }
  for (const starter of unassigned) {
    const slotIdx = slots.findIndex((_, i) => !used.has(i))
    if (slotIdx >= 0) {
      used.add(slotIdx)
      placed.push({ starter, slot: slots[slotIdx] })
    }
  }
  return placed
}

// ============================================================================
// Camera Presets Calculator
// ============================================================================
function getCameraPose(preset: CameraPreset, mode: StadiumMode, losWorldX: number): { pos: THREE.Vector3; target: THREE.Vector3 } {
  if (mode === 'kicking') {
    if (preset === 'all22') return { pos: new THREE.Vector3(10, 36, 14), target: new THREE.Vector3(18, 1, 0) }
    if (preset === 'qb') return { pos: new THREE.Vector3(-4, 3.8, 0.5), target: new THREE.Vector3(32, 4.8, 0) }
    if (preset === 'sideline') return { pos: new THREE.Vector3(18, 4.2, 18), target: new THREE.Vector3(24, 3.2, 0) }
    return { pos: new THREE.Vector3(4, 15.5, 25), target: new THREE.Vector3(18, 2.5, 0) }
  }
  if (mode === 'passing') {
    if (preset === 'all22') return { pos: new THREE.Vector3(-2, 40, 12), target: new THREE.Vector3(-1, 0, 0) }
    if (preset === 'qb') return { pos: new THREE.Vector3(losWorldX - 8.5, 3.4, 0), target: new THREE.Vector3(losWorldX + 18, 1.4, 0) }
    if (preset === 'sideline') return { pos: new THREE.Vector3(losWorldX + 6, 4.4, 19), target: new THREE.Vector3(losWorldX + 6, 1.2, -1) }
    return { pos: new THREE.Vector3(losWorldX + 2, 19, 29), target: new THREE.Vector3(losWorldX + 7, 0.6, 0) }
  }
  if (mode === 'formation') {
    if (preset === 'all22') return { pos: new THREE.Vector3(0, 38, 13), target: new THREE.Vector3(0, 0, 0) }
    if (preset === 'qb') return { pos: new THREE.Vector3(-14, 4.2, 0), target: new THREE.Vector3(6, 1.2, 0) }
    if (preset === 'sideline') return { pos: new THREE.Vector3(2, 4.8, 20), target: new THREE.Vector3(1, 1.2, 0) }
    return { pos: new THREE.Vector3(-1, 18, 28), target: new THREE.Vector3(0, 0.6, 0) }
  }
  // mode === 'play'
  const focusX = Math.max(-14, Math.min(14, losWorldX + 3))
  if (preset === 'all22') return { pos: new THREE.Vector3(focusX - 2, 40, 15), target: new THREE.Vector3(focusX, 0, 0) }
  if (preset === 'qb') return { pos: new THREE.Vector3(losWorldX - 10.5, 3.5, 0), target: new THREE.Vector3(losWorldX + 16, 1.4, 0) }
  if (preset === 'sideline') return { pos: new THREE.Vector3(focusX + 3, 4.2, 19), target: new THREE.Vector3(focusX, 1.4, -1.5) }
  return { pos: new THREE.Vector3(focusX - 1, 20, 30), target: new THREE.Vector3(focusX + 1, 0.6, 0) }
}

// ============================================================================
// Dynamic Mode Content Builders
// ============================================================================
function buildPlayContent(
  parent: THREE.Group,
  play: PlayConcept,
  role: string | undefined,
  branch: number,
  tr: (en: string, zh: string) => string,
): DynamicSceneState {
  const resolved = resolvePlayState(play, role, branch)
  const losWorldX = fieldToWorld(play.losX, 50).x
  addLineOfScrimmage(parent, play.losX, play.firstDownX)

  const pickables: THREE.Object3D[] = []
  const actors: AnimatedPlayActor[] = []
  const pulsingRings: THREE.Mesh[] = []

  const spawnSide = (players: PlayPlayer[], side: 'offense' | 'defense') => {
    const isOff = side === 'offense'
    players.forEach((pl, idx) => {
      const isHighlight = resolved.highlightSide === side && resolved.highlightIndex === idx
      const jerseyColor = isHighlight ? 0xffc361 : isOff ? 0x2dd4bf : 0xe2e8f0
      const helmetColor = isHighlight ? 0xf59e0b : isOff ? 0x0f766e : 0x334155
      const ringColor = isHighlight ? 0xffc361 : isOff ? 0x64dac9 : 0x94a3b8
      const token = createPlayerToken({
        jerseyColor,
        helmetColor,
        ringColor,
        highlight: isHighlight,
        badgeTitle: isHighlight ? `${pl.role} · ${pl.tag}` : undefined,
        badgeAccent: '#ffc361',
        facingRad: isOff ? 0 : Math.PI,
      })

      const startPos = fieldToWorld(pl.x, pl.y, 0)
      token.group.position.copy(startPos)
      parent.add(token.group)

      token.hitMesh.userData.pickInfo = {
        id: pl.role,
        title: `${pl.tag} (${pl.role})`,
        subtitle: isOff ? tr('Offense', '进攻组') : tr('Defense', '防守组'),
        detail: isHighlight
          ? tr(resolved.branch.labelEn, resolved.branch.labelZh)
          : tr(play.nameEn, play.nameZh),
        group: token.group,
        ring: token.ring,
      } satisfies PickInfo
      pickables.push(token.hitMesh)

      if (token.auraRing) pulsingRings.push(token.auraRing)
      actors.push({
        group: token.group,
        route: pl.route,
        highlight: isHighlight,
        auraRing: token.auraRing,
        side,
      })

      // Render 3D Route TubeGeometry for highlighted player + key skill routes + blitz/zone drops
      const dx = pl.route[pl.route.length - 1][0] - pl.x
      const dy = pl.route[pl.route.length - 1][1] - pl.y
      const routeDist = Math.hypot(dx, dy)
      if (isHighlight) {
        addRouteArrow(parent, pl.route, 0xffc361, 0.14, 0.95, 0.32)
      } else if (isOff && routeDist > 9) {
        addRouteArrow(parent, pl.route, 0x64dac9, 0.085, 0.62, 0.24)
      } else if (!isOff && routeDist > 11) {
        addRouteArrow(parent, pl.route, 0x7ccbe7, 0.075, 0.45, 0.22)
      }
    })
  }

  spawnSide(resolved.offense, 'offense')
  spawnSide(resolved.defense, 'defense')

  // Highlighted dynamic live trail line
  const highlightList = resolved.highlightSide === 'defense' ? resolved.defense : resolved.offense
  const highlightRoute = highlightList[resolved.highlightIndex]?.route
  let highlightTrail: THREE.Line | undefined
  if (highlightRoute && highlightRoute.length >= 2) {
    const trailGeo = new THREE.BufferGeometry().setFromPoints([
      fieldToWorld(highlightRoute[0][0], highlightRoute[0][1], 0.38),
      fieldToWorld(highlightRoute[0][0], highlightRoute[0][1], 0.38),
    ])
    const trailMat = new THREE.LineBasicMaterial({ color: 0xffe08a })
    highlightTrail = new THREE.Line(trailGeo, trailMat)
    parent.add(highlightTrail)
  }

  // Spinning 3D football + parabolic pass/kick trajectory
  const ball = createFootballMesh()
  const ballStart = fieldToWorld(resolved.ballStart[0], resolved.ballStart[1], 1.35)
  const ballTarget = fieldToWorld(resolved.ballTarget[0], resolved.ballTarget[1], resolved.ballAction === 'kick' ? 5.2 : 1.35)
  ball.position.copy(ballStart)
  parent.add(ball)

  const distWorld = ballStart.distanceTo(ballTarget)
  const arcPeak =
    resolved.ballAction === 'punt'
      ? Math.min(14, 7 + distWorld * 0.2)
      : resolved.ballAction === 'kick'
        ? Math.min(12, 5.5 + distWorld * 0.16)
        : resolved.ballAction === 'onside'
          ? 3.8
          : resolved.ballAction === 'pass'
            ? Math.min(7.5, Math.max(1.8, distWorld * 0.22))
            : 0.4
  const ballCurve = distWorld > 1 ? buildParabolicCurve(ballStart, ballTarget, arcPeak) : undefined

  // Faint dotted arc preview for passes & kicks
  if (ballCurve && (resolved.ballAction === 'pass' || resolved.ballAction === 'kick' || resolved.ballAction === 'punt')) {
    const arcPts = ballCurve.getPoints(32)
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts)
    const arcMat = new THREE.LineDashedMaterial({
      color: 0xffd27d,
      dashSize: 0.6,
      gapSize: 0.45,
      transparent: true,
      opacity: 0.55,
    })
    const arcLine = new THREE.Line(arcGeo, arcMat)
    arcLine.computeLineDistances()
    parent.add(arcLine)
  }

  return {
    pickables,
    actors,
    ball,
    ballCurve,
    ballStart,
    ballTarget,
    ballAction: resolved.ballAction,
    highlightTrail,
    highlightRoute,
    highlightSide: resolved.highlightSide,
    highlightIndex: resolved.highlightIndex,
    kickingCurves: [],
    activeKickingCurveIndex: 0,
    pulsingRings,
    losWorldX,
  }
}

function buildFormationContent(
  parent: THREE.Group,
  starters: FormationStarter[],
  team: string | undefined,
  unit: 'offense' | 'defense',
  tr: (en: string, zh: string) => string,
): DynamicSceneState {
  const losX = 78.5
  const losWorldX = fieldToWorld(losX, 50).x
  addLineOfScrimmage(parent, losX)

  const pickables: THREE.Object3D[] = []
  const pulsingRings: THREE.Mesh[] = []

  const teamHexStr = (team && colors[team]) || (unit === 'defense' ? '#38bdf8' : '#2dd4bf')
  const teamCol = new THREE.Color(teamHexStr)
  const jerseyInt = teamCol.getHex()
  const helmetInt = unit === 'defense' ? 0x1e293b : 0xf1f5f9

  const placed = assignFormationSlots(starters, unit)
  const tierNamesEn = ['Unrated', 'Reserve', 'Starter', 'Pro Bowl', 'Star', 'Superstar']
  const tierNamesZh = ['未评级', '替补', '首发', '明星级', '球星', '超级巨星']

  placed.forEach(({ starter, slot }) => {
    const tierLevel = Math.max(0, Math.min(5, starter.tierLevel ?? 2))
    const ringColor = TIER_COLORS[tierLevel] ?? 0x68b8ff
    const ringHex = '#' + ringColor.toString(16).padStart(6, '0')
    const shortName = starter.name.split(' ').slice(-1)[0] || starter.name
    const badgeSub = `${starter.number ? '#' + starter.number + ' ' : ''}${starter.role || starter.pos}`

    const token = createPlayerToken({
      jerseyColor: jerseyInt,
      helmetColor: helmetInt,
      ringColor,
      highlight: tierLevel >= 5,
      badgeTitle: shortName,
      badgeSub,
      badgeAccent: ringHex,
      facingRad: unit === 'defense' ? Math.PI : 0,
    })

    const worldPos = fieldToWorld(slot.x, slot.y, 0)
    token.group.position.copy(worldPos)
    parent.add(token.group)
    if (token.auraRing) pulsingRings.push(token.auraRing)

    const tierLabel = tr(tierNamesEn[tierLevel], tierNamesZh[tierLevel])
    token.hitMesh.userData.pickInfo = {
      id: starter.id || starter.name,
      title: starter.name,
      subtitle: `${starter.pos}${starter.rank ? ` · #${starter.rank}` : ''} · ${tierLabel}`,
      detail: starter.stat || (starter.id ? tr('Click to open profile', '点击查看球员档案') : undefined),
      group: token.group,
      ring: token.ring,
    } satisfies PickInfo
    pickables.push(token.hitMesh)
  })

  // Subtle tactical alignment connector arc between interior linemen
  if (placed.length >= 5) {
    const linePts = placed
      .slice(0, 5)
      .sort((a, b) => a.slot.y - b.slot.y)
      .map(item => fieldToWorld(item.slot.x, item.slot.y, 0.08))
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts)
    const lineMat = new THREE.LineBasicMaterial({ color: teamCol, transparent: true, opacity: 0.4 })
    parent.add(new THREE.Line(lineGeo, lineMat))
  }

  return {
    pickables,
    actors: [],
    ballAction: 'none',
    kickingCurves: [],
    activeKickingCurveIndex: 0,
    pulsingRings,
    losWorldX,
  }
}

function buildKickingContent(
  parent: THREE.Group,
  fgZones: FgZone[] | undefined,
  team: string | undefined,
  playerName: string | undefined,
  tr: (en: string, zh: string) => string,
): DynamicSceneState {
  const zones = fgZones && fgZones.length ? fgZones : DEFAULT_FG_ZONES
  const pickables: THREE.Object3D[] = []
  const pulsingRings: THREE.Mesh[] = []
  const kickingCurves: { curve: THREE.CatmullRomCurve3; dist: number; label: string }[] = []

  const goalpostX = RIGHT_GOALPOST_X
  const teamHex = (team && colors[team]) || '#ffc361'

  zones.forEach((zone, idx) => {
    const rate = zone.att > 0 ? zone.made / zone.att : 0
    const colorHex = rate >= 0.85 ? 0x4ee3a1 : rate >= 0.7 ? 0xffc361 : 0xff7b7b
    const colorCss = '#' + colorHex.toString(16).padStart(6, '0')
    const dist = Math.max(18, Math.min(68, zone.dist))
    const kickX = goalpostX - dist * UNITS_PER_YARD
    const zSpread = (idx - (zones.length - 1) / 2) * 3.1

    // Glowing curved yard-distance turf band centered toward the goalposts
    const radius = dist * UNITS_PER_YARD
    const arcSpan = Math.min(0.68, 12.5 / Math.max(8, radius))
    const bandGeo = new THREE.RingGeometry(radius - 0.35, radius + 0.35, 36, 1, Math.PI - arcSpan / 2, arcSpan)
    const bandMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const band = new THREE.Mesh(bandGeo, bandMat)
    band.rotation.x = -Math.PI / 2
    band.position.set(goalpostX, 0.05 + idx * 0.005, 0)
    parent.add(band)

    // Parabolic 3D FG trajectory tube through the yellow uprights
    const start = new THREE.Vector3(kickX, 0.28, zSpread)
    const end = new THREE.Vector3(goalpostX + 2.2, 4.8 + (rate >= 0.7 ? 0.6 : -1.2), zSpread * 0.18)
    const peak = 4.6 + dist * 0.095
    const curve = buildParabolicCurve(start, end, peak)
    kickingCurves.push({ curve, dist, label: zone.label })

    const tubeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.82,
      roughness: 0.3,
    })
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.11, 8, false), tubeMat)
    parent.add(tube)

    // Kick tee marker + hoverable badge pill
    const tee = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.55, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.9 }),
    )
    tee.position.set(kickX, 0.14, zSpread)
    parent.add(tee)

    const pctStr = zone.att > 0 ? `${Math.round(rate * 100)}%` : '—'
    const badge = createBadgeSprite(zone.label, `${zone.made}/${zone.att} (${pctStr})`, colorCss)
    badge.position.set(kickX, 2.5 + (idx % 2) * 0.55, zSpread)
    parent.add(badge)

    // Raycast hit proxy at kick spot + along arc
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 10, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    )
    hit.position.set(kickX, 1.3, zSpread)
    hit.userData.pickInfo = {
      id: zone.label,
      title: `${playerName ? playerName + ' · ' : ''}${zone.label}`,
      subtitle: `${zone.made}/${zone.att} ${tr('FG made', '射门命中')} (${pctStr})`,
      detail: `${tr('Center distance', '中心距离')}: ${Math.round(dist)} yd`,
      group: tee,
      fgArc: curve,
    } satisfies PickInfo
    parent.add(hit)
    pickables.push(hit)
  })

  // Kicker token at longest range spot
  const maxDist = Math.max(...zones.map(z => z.dist))
  const kickerX = goalpostX - Math.min(64, maxDist) * UNITS_PER_YARD - 2.4
  const kicker = createPlayerToken({
    jerseyColor: new THREE.Color(teamHex).getHex(),
    helmetColor: 0xf8fafc,
    ringColor: 0xffc361,
    highlight: true,
    badgeTitle: playerName ? playerName.split(' ').slice(-1)[0] : 'K',
    badgeAccent: '#ffc361',
    facingRad: 0,
  })
  kicker.group.position.set(kickerX, 0, 2.4)
  parent.add(kicker.group)
  if (kicker.auraRing) pulsingRings.push(kicker.auraRing)

  const ball = createFootballMesh()
  if (kickingCurves.length) {
    ball.position.copy(kickingCurves[kickingCurves.length - 1].curve.getPoint(0.5))
  }
  parent.add(ball)

  return {
    pickables,
    actors: [],
    ball,
    ballAction: 'kick',
    kickingCurves,
    activeKickingCurveIndex: Math.max(0, kickingCurves.length - 1),
    pulsingRings,
    losWorldX: goalpostX - 18,
  }
}

function buildPassingContent(
  parent: THREE.Group,
  passing: PassingMetrics | undefined,
  team: string | undefined,
  playerName: string | undefined,
  tr: (en: string, zh: string) => string,
): DynamicSceneState {
  const losX = 48 // Plenty of open turf downfield (+x) for 0..35+ yd depth zones
  const losWorldX = fieldToWorld(losX, 50).x
  addLineOfScrimmage(parent, losX, losX + 13.2)

  const pickables: THREE.Object3D[] = []
  const pulsingRings: THREE.Mesh[] = []

  const adot = passing?.adot != null && Number.isFinite(passing.adot) ? Math.max(1.5, Math.min(22, passing.adot)) : 8.2
  const epa = passing?.epa != null && Number.isFinite(passing.epa) ? passing.epa : 0.12
  const cpoe = passing?.cpoe != null && Number.isFinite(passing.cpoe) ? passing.cpoe : 1.5
  const airYards = passing?.airYards ?? null
  const yac = passing?.yac ?? null
  const yacRatio = airYards && yac && airYards > 0 ? Math.min(1.5, Math.max(0.25, yac / airYards)) : 0.55

  const teamHex = (team && colors[team]) || '#ffc361'

  // QB token in pocket behind LOS
  const qbPos = new THREE.Vector3(losWorldX - 3.6, 0, 0)
  const qb = createPlayerToken({
    jerseyColor: new THREE.Color(teamHex).getHex(),
    helmetColor: 0xffc361,
    ringColor: 0xffc361,
    highlight: true,
    badgeTitle: playerName ? playerName.split(' ').slice(-1)[0] : 'QB',
    badgeSub: `aDOT ${adot.toFixed(1)} yd`,
    badgeAccent: '#ffc361',
    facingRad: 0,
  })
  qb.group.position.copy(qbPos)
  parent.add(qb.group)
  if (qb.auraRing) pulsingRings.push(qb.auraRing)

  qb.hitMesh.userData.pickInfo = {
    id: playerName || 'QB',
    title: playerName || tr('Quarterback Profile', '四分卫传球画像'),
    subtitle: `aDOT ${adot.toFixed(1)} yd · EPA ${epa >= 0 ? '+' : ''}${epa.toFixed(2)}`,
    detail: `CPOE ${cpoe >= 0 ? '+' : ''}${cpoe.toFixed(1)}%${airYards != null ? ` · Air ${Math.round(airYards)}` : ''}${yac != null ? ` · YAC ${Math.round(yac)}` : ''}`,
    group: qb.group,
    ring: qb.ring,
  } satisfies PickInfo
  pickables.push(qb.hitMesh)

  // 5 translucent OL silhouettes forming the pocket
  for (let i = -2; i <= 2; i++) {
    const ol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.44, 1.35, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, transparent: true, opacity: 0.48, roughness: 0.6 }),
    )
    ol.position.set(losWorldX - 0.9 - Math.abs(i) * 0.25, 0.68, i * 1.45)
    parent.add(ol)
  }

  // 4 Passing Depth Heat Zones relative to LOS
  const zones = [
    {
      key: 'behind',
      labelEn: 'Behind LOS / Screen',
      labelZh: '开球线后 / 短屏',
      startYd: -6,
      endYd: 0,
      weight: Math.min(1, 0.35 + yacRatio * 0.45),
      color: 0x38bdf8,
    },
    {
      key: 'short',
      labelEn: 'Short (0–9 yd)',
      labelZh: '短传区 (0–9 码)',
      startYd: 0,
      endYd: 10,
      weight: Math.max(0.28, 1 - Math.abs(adot - 5.5) / 14),
      color: 0x64dac9,
    },
    {
      key: 'intermediate',
      labelEn: 'Intermediate (10–19 yd)',
      labelZh: '中距离 (10–19 码)',
      startYd: 10,
      endYd: 20,
      weight: Math.max(0.3, 1 - Math.abs(adot - 13) / 14 + Math.max(0, epa) * 0.4),
      color: 0xffc361,
    },
    {
      key: 'deep',
      labelEn: 'Deep (20+ yd)',
      labelZh: '深传区 (20+ 码)',
      startYd: 20,
      endYd: 36,
      weight: Math.max(0.22, Math.min(1, (adot - 4) / 12 + Math.max(0, cpoe) / 20)),
      color: 0xf97316,
    },
  ]

  zones.forEach(z => {
    const x1 = losWorldX + z.startYd * UNITS_PER_YARD
    const x2 = losWorldX + z.endYd * UNITS_PER_YARD
    const widthX = Math.max(0.5, x2 - x1)
    const centerX = (x1 + x2) / 2
    const padH = 0.08 + z.weight * 0.45

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(widthX - 0.18, padH, FIELD_WID - 3.6),
      new THREE.MeshStandardMaterial({
        color: z.color,
        emissive: z.color,
        emissiveIntensity: 0.35 + z.weight * 0.55,
        transparent: true,
        opacity: 0.24 + z.weight * 0.26,
        roughness: 0.4,
      }),
    )
    pad.position.set(centerX, padH / 2 + 0.02, 0)
    parent.add(pad)

    const labelBadge = createBadgeSprite(
      tr(z.labelEn, z.labelZh),
      z.key === 'behind' && yac != null
        ? `YAC ${Math.round(yac)}`
        : z.key === 'intermediate'
          ? `CPOE ${cpoe >= 0 ? '+' : ''}${cpoe.toFixed(1)}%`
          : undefined,
      '#' + z.color.toString(16).padStart(6, '0'),
    )
    labelBadge.position.set(centerX, padH + 1.35, -FIELD_WID / 2 + 3.2)
    parent.add(labelBadge)

    pad.userData.pickInfo = {
      id: z.key,
      title: tr(z.labelEn, z.labelZh),
      subtitle: `aDOT ${adot.toFixed(1)} yd · EPA ${epa >= 0 ? '+' : ''}${epa.toFixed(2)}`,
      detail: `CPOE ${cpoe >= 0 ? '+' : ''}${cpoe.toFixed(1)}%`,
      group: pad,
    } satisfies PickInfo
    pickables.push(pad)
  })

  // Glowing aDOT Depth Plane & Marker Line
  const adotWorldX = losWorldX + adot * UNITS_PER_YARD
  const adotLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.08, FIELD_WID - 1.2),
    new THREE.MeshStandardMaterial({ color: 0xffc361, emissive: 0xffc361, emissiveIntensity: 1.6 }),
  )
  adotLine.position.set(adotWorldX, 0.08, 0)
  parent.add(adotLine)

  const adotPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_WID - 3.2, 2.6),
    new THREE.MeshBasicMaterial({
      color: 0xffc361,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  adotPlane.rotation.y = Math.PI / 2
  adotPlane.position.set(adotWorldX, 1.35, 0)
  parent.add(adotPlane)

  const adotSprite = createBadgeSprite(`aDOT ${adot.toFixed(1)} yd`, `EPA ${epa >= 0 ? '+' : ''}${epa.toFixed(2)}`, '#ffc361')
  adotSprite.position.set(adotWorldX, 3.4, 6.2)
  parent.add(adotSprite)

  // Three parabolic passing arcs (Short, Primary aDOT, Deep)
  const releasePos = new THREE.Vector3(qbPos.x + 0.3, 1.65, 0)
  const shortCurve = buildParabolicCurve(releasePos, new THREE.Vector3(losWorldX + 5.5 * UNITS_PER_YARD, 1.2, -7.2), 2.3)
  const adotCurve = buildParabolicCurve(releasePos, new THREE.Vector3(adotWorldX, 1.35, 0.5), 2.6 + adot * 0.22)
  const deepCurve = buildParabolicCurve(releasePos, new THREE.Vector3(losWorldX + 27 * UNITS_PER_YARD, 1.5, 6.8), 7.8)

  const addArc = (c: THREE.CatmullRomCurve3, col: number, rad: number, op: number) => {
    const m = new THREE.Mesh(
      new THREE.TubeGeometry(c, 32, rad, 8, false),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, transparent: true, opacity: op }),
    )
    parent.add(m)
  }
  addArc(shortCurve, 0x64dac9, 0.075, 0.55)
  addArc(adotCurve, 0xffc361, 0.135, 0.92)
  addArc(deepCurve, 0xf97316, 0.08, 0.52)

  // YAC ground extension arrow continuing past the aDOT catch point
  const yacEstYds = Math.max(2.5, Math.min(14, adot * yacRatio))
  const adotFieldX = 80 + (adotWorldX / FIELD_LEN) * 160
  const yacEndFieldX = Math.min(144, adotFieldX + (yacEstYds * UNITS_PER_YARD / FIELD_LEN) * 160)
  addRouteArrow(parent, [[adotFieldX, 51.5], [yacEndFieldX, 51.5]], 0x4ee3a1, 0.12, 0.9, 0.35)

  const ball = createFootballMesh()
  ball.position.copy(adotCurve.getPoint(0.55))
  parent.add(ball)

  return {
    pickables,
    actors: [],
    ball,
    ballAction: 'pass',
    kickingCurves: [],
    activeKickingCurveIndex: 0,
    passingArcCurve: adotCurve,
    pulsingRings,
    losWorldX,
  }
}

// ============================================================================
// Main React Component: Stadium3D
// ============================================================================
export function Stadium3D(props: Stadium3DProps) {
  const {
    mode,
    playIndex = 0,
    play: playProp,
    role,
    branch = 0,
    progress: controlledProgress,
    onProgressChange,
    team,
    unit = 'offense',
    starters,
    fgZones,
    passing,
    playerName,
    onSelectPlayer,
    initialCamera = 'broadcast',
    height,
    className,
  } = props

  const atlas = useAtlas()
  const tr = atlas?.tr ?? ((en: string) => en)

  const activePlay = useMemo(() => playProp ?? getPlay(playIndex), [playProp, playIndex])

  const mountRef = useRef<HTMLDivElement>(null)
  const xrSlotRef = useRef<HTMLDivElement>(null)

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(initialCamera)
  const [webglError, setWebglError] = useState(false)
  const [xrSupported, setXrSupported] = useState(false)
  const [xrActiveMode, setXrActiveMode] = useState<'none' | 'vr' | 'ar'>('none')
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)

  // Uncontrolled playback state for mode="play"
  const [internalPlaying, setInternalPlaying] = useState(() => !isReducedMotion())
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1)
  const [internalProgress, setInternalProgress] = useState(() => (isReducedMotion() ? 0.65 : 0))
  const isControlled = controlledProgress !== undefined
  const effectiveProgress = isControlled ? controlledProgress : internalProgress

  // Refs synced into the Three.js animation loop without re-creating the WebGL context
  const progressRef = useRef(effectiveProgress)
  const playingRef = useRef(!isControlled && internalPlaying)
  const speedRef = useRef(speed)
  const modeRef = useRef(mode)
  const onSelectRef = useRef(onSelectPlayer)
  const onProgressRef = useRef(onProgressChange)
  const isControlledRef = useRef(isControlled)
  const lastUiSyncRef = useRef(0)

  progressRef.current = effectiveProgress
  playingRef.current = !isControlled && internalPlaying
  speedRef.current = speed
  modeRef.current = mode
  onSelectRef.current = onSelectPlayer
  onProgressRef.current = onProgressChange
  isControlledRef.current = isControlled

  // Reset play progress cleanly when play or branch changes under reduced motion
  useEffect(() => {
    if (isReducedMotion()) {
      setInternalPlaying(false)
      setInternalProgress(0.65)
      progressRef.current = 0.65
    }
  }, [activePlay.id, branch, mode])

  // Persistent Three.js handles kept in a ref so content updates never re-create WebGLRenderer
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    rig: THREE.Group
    stadiumGroup: THREE.Group
    contentGroup: THREE.Group
    turfMat: THREE.MeshStandardMaterial
    ledMat: THREE.MeshStandardMaterial
    dynamic: DynamicSceneState
    targetCamPos: THREE.Vector3 | null
    targetControlsLook: THREE.Vector3 | null
    userInteracted: boolean
    hoveredPick: PickInfo | null
  } | null>(null)

  // 1. Initialize WebGLRenderer, Scene, Lights, Rig, OrbitControls, WebXR & AnimationLoop ONCE
  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglError(true)
      return
    }

    const width = Math.max(container.clientWidth || 640, 260)
    const h = Math.max(container.clientHeight || height || 380, 240)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, h, false)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    // WebXR configuration BEFORE session start
    renderer.xr.enabled = true
    try {
      renderer.xr.setFramebufferScaleFactor(0.8)
    } catch {
      // Safe guard on older runtimes
    }

    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    // Scene & lighting
    const scene = new THREE.Scene()
    const skyBg = new THREE.Color(SKY_COLOR)
    scene.background = skyBg

    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x0b2a22, 1.15)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 2.25)
    keyLight.position.set(16, 36, 22)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.left = -38
    keyLight.shadow.camera.right = 38
    keyLight.shadow.camera.top = 24
    keyLight.shadow.camera.bottom = -24
    keyLight.shadow.camera.near = 6
    keyLight.shadow.camera.far = 95
    keyLight.shadow.bias = -0.0005
    keyLight.shadow.normalBias = 0.04
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x74d4ff, 0.85)
    rimLight.position.set(-24, 20, -22)
    scene.add(rimLight)

    // Camera & XR Rig (rig.position.y stays 0 because local-floor already includes head height!)
    const camera = new THREE.PerspectiveCamera(44, width / h, 0.1, 220)
    const initialPose = getCameraPose(initialCamera, mode, -8)
    camera.position.copy(initialPose.pos)

    const rig = new THREE.Group()
    rig.name = 'xrCameraRig'
    const c0 = renderer.xr.getController(0)
    const c1 = renderer.xr.getController(1)
    rig.add(camera, c0, c1)
    // On desktop OrbitControls, rig stays at origin; VR sessionstart moves rig to (0, 0, 26)
    rig.position.set(0, 0, 0)
    scene.add(rig)

    // Visible laser pointers for XR controllers (shown only while presenting in VR/AR)
    const laserLines: THREE.Line[] = []
    for (const ctrl of [c0, c1]) {
      const lGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -14)])
      const lMat = new THREE.LineBasicMaterial({ color: 0x64dac9, transparent: true, opacity: 0.85 })
      const line = new THREE.Line(lGeo, lMat)
      line.visible = false
      ctrl.add(line)
      laserLines.push(line)
    }

    // OrbitControls for desktop & touch
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.07
    controls.maxPolarAngle = Math.PI * 0.475
    controls.minDistance = 8
    controls.maxDistance = 76
    controls.target.copy(initialPose.target)
    controls.update()

    // Stadium root (scaled to 0.045 tabletop hologram during Passthrough AR!)
    const stadiumGroup = new THREE.Group()
    stadiumGroup.name = 'stadiumRoot'
    scene.add(stadiumGroup)

    const maxAniso = renderer.capabilities.getMaxAnisotropy()
    const { group: staticStadium, turfMat, ledMat } = buildStaticStadium(team, maxAniso)
    stadiumGroup.add(staticStadium)

    const contentGroup = new THREE.Group()
    contentGroup.name = 'dynamicContent'
    stadiumGroup.add(contentGroup)

    const emptyDynamic: DynamicSceneState = {
      pickables: [],
      actors: [],
      ballAction: 'none',
      kickingCurves: [],
      activeKickingCurveIndex: 0,
      pulsingRings: [],
      losWorldX: -8,
    }

    const engine = {
      renderer,
      scene,
      camera,
      controls,
      rig,
      stadiumGroup,
      contentGroup,
      turfMat,
      ledMat,
      dynamic: emptyDynamic,
      targetCamPos: null as THREE.Vector3 | null,
      targetControlsLook: null as THREE.Vector3 | null,
      userInteracted: false,
      hoveredPick: null as PickInfo | null,
    }
    engineRef.current = engine

    // Cancel camera preset transition as soon as user drags/zooms OrbitControls
    const onControlStart = () => {
      engine.targetCamPos = null
      engine.targetControlsLook = null
      engine.userInteracted = true
    }
    controls.addEventListener('start', onControlStart)

    // Safe WebXR button mount inside .stadium3d-xr
    let xrButtonEl: HTMLElement | null = null
    let disposed = false
    if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
      try {
        xrButtonEl = XRButton.createButton(renderer, {
          optionalFeatures: ['local-floor', 'hand-tracking', 'hit-test'],
        })
        // Reset Three.js hardcoded fixed/bottom positioning so it mounts cleanly in the HUD overlay
        xrButtonEl.style.position = 'static'
        xrButtonEl.style.bottom = 'auto'
        xrButtonEl.style.left = 'auto'
        xrButtonEl.style.width = 'auto'
        xrButtonEl.style.padding = '5px 11px'
        xrButtonEl.style.fontSize = '12px'
        xrButtonEl.style.fontWeight = '700'
        xrButtonEl.style.borderRadius = '8px'
        xrButtonEl.style.zIndex = 'auto'
        xrButtonEl.style.opacity = '1'
        xrButtonEl.style.display = 'none'
        xrSlotRef.current?.appendChild(xrButtonEl)

        const xrNav = navigator.xr
        Promise.all([
          xrNav.isSessionSupported('immersive-ar').catch(() => false),
          xrNav.isSessionSupported('immersive-vr').catch(() => false),
        ]).then(([arOk, vrOk]) => {
          if (disposed) return
          const supported = Boolean(arOk || vrOk)
          setXrSupported(supported)
          if (xrButtonEl) {
            xrButtonEl.style.display = supported ? 'inline-flex' : 'none'
          }
        })
      } catch {
        setXrSupported(false)
      }
    }

    // WebXR Session Start / End (VR full-scale stadium + Passthrough AR tabletop hologram!)
    const savedDesktopCam = new THREE.Vector3()
    const savedDesktopTarget = new THREE.Vector3()
    let isPassthroughAR = false

    const onSessionStart = () => {
      savedDesktopCam.copy(camera.position)
      savedDesktopTarget.copy(controls.target)
      controls.enabled = false
      engine.targetCamPos = null
      engine.targetControlsLook = null
      for (const l of laserLines) l.visible = true

      const session = renderer.xr.getSession()
      isPassthroughAR = Boolean(
        session && session.environmentBlendMode && session.environmentBlendMode !== 'opaque',
      )

      if (isPassthroughAR) {
        // Passthrough AR: transparent sky & interactive tabletop hologram (scale 0.045 at y=0.95m, z=-1.2m)
        scene.background = null
        renderer.setClearAlpha(0)
        rig.position.set(0, 0, 0)
        rig.rotation.set(0, 0, 0)
        stadiumGroup.scale.setScalar(0.045)
        stadiumGroup.position.set(0, 0.95, -1.2)
        setXrActiveMode('ar')
      } else {
        // Immersive VR: stand at floor level (rig.position.y = 0, local-floor provides head height!)
        scene.background = skyBg
        renderer.setClearAlpha(1)
        rig.position.set(0, 0, 26)
        rig.rotation.set(0, 0, 0)
        camera.position.set(0, 0, 0)
        stadiumGroup.scale.setScalar(1)
        stadiumGroup.position.set(0, 0, 0)
        setXrActiveMode('vr')
      }
    }

    const onSessionEnd = () => {
      isPassthroughAR = false
      for (const l of laserLines) l.visible = false
      stadiumGroup.scale.setScalar(1)
      stadiumGroup.position.set(0, 0, 0)
      rig.position.set(0, 0, 0)
      rig.rotation.set(0, 0, 0)
      scene.background = skyBg
      renderer.setClearAlpha(1)
      camera.position.copy(savedDesktopCam)
      controls.target.copy(savedDesktopTarget)
      controls.enabled = true
      controls.update()
      setXrActiveMode('none')
    }

    renderer.xr.addEventListener('sessionstart', onSessionStart)
    renderer.xr.addEventListener('sessionend', onSessionEnd)

    // Raycaster for both desktop pointer & WebXR controllers
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const applyHoverVisual = (next: PickInfo | null) => {
      if (engine.hoveredPick && engine.hoveredPick !== next) {
        engine.hoveredPick.group.scale.setScalar(1)
      }
      engine.hoveredPick = next
      if (next) {
        next.group.scale.setScalar(1.16)
      }
    }

    // XR controller selectstart / selectend raycasting
    const makeSelectStart = (ctrl: THREE.XRTargetRaySpace, idx: number) => () => {
      const lMat = laserLines[idx]?.material as THREE.LineBasicMaterial | undefined
      if (lMat) lMat.color.setHex(0xffc361)
      raycaster.setFromXRController(ctrl)
      const hits = raycaster.intersectObjects(engine.dynamic.pickables, false)
      const pick = hits[0]?.object.userData.pickInfo as PickInfo | undefined
      if (pick) {
        applyHoverVisual(pick)
        if (pick.fgArc) {
          const foundIdx = engine.dynamic.kickingCurves.findIndex(k => k.curve === pick.fgArc)
          if (foundIdx >= 0) engine.dynamic.activeKickingCurveIndex = foundIdx
        }
        if (pick.id) onSelectRef.current?.(pick.id)
      }
    }
    const makeSelectEnd = (idx: number) => () => {
      const lMat = laserLines[idx]?.material as THREE.LineBasicMaterial | undefined
      if (lMat) lMat.color.setHex(0x64dac9)
    }

    const onSelectStart0 = makeSelectStart(c0, 0)
    const onSelectStart1 = makeSelectStart(c1, 1)
    const onSelectEnd0 = makeSelectEnd(0)
    const onSelectEnd1 = makeSelectEnd(1)
    c0.addEventListener('selectstart', onSelectStart0)
    c1.addEventListener('selectstart', onSelectStart1)
    c0.addEventListener('selectend', onSelectEnd0)
    c1.addEventListener('selectend', onSelectEnd1)

    // Desktop pointer hover & click raycasting
    let downX = 0
    let downY = 0
    const updatePointerFromEvent = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      pointer.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      )
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top, width: rect.width, height: rect.height }
    }

    const onPointerMove = (ev: PointerEvent) => {
      if (renderer.xr.isPresenting) return
      const local = updatePointerFromEvent(ev)
      if (!local) return
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(engine.dynamic.pickables, false)
      const pick = hits[0]?.object.userData.pickInfo as PickInfo | undefined
      if (pick) {
        applyHoverVisual(pick)
        renderer.domElement.style.cursor = 'pointer'
        if (pick.fgArc) {
          const foundIdx = engine.dynamic.kickingCurves.findIndex(k => k.curve === pick.fgArc)
          if (foundIdx >= 0) engine.dynamic.activeKickingCurveIndex = foundIdx
        }
        setTooltip({
          x: Math.max(88, Math.min(local.width - 88, local.x)),
          y: Math.max(76, local.y),
          title: pick.title,
          subtitle: pick.subtitle,
          detail: pick.detail,
        })
      } else {
        applyHoverVisual(null)
        renderer.domElement.style.cursor = 'grab'
        setTooltip(null)
      }
    }

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX
      downY = ev.clientY
    }

    const onPointerUp = (ev: PointerEvent) => {
      if (renderer.xr.isPresenting) return
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return
      const local = updatePointerFromEvent(ev)
      if (!local) return
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(engine.dynamic.pickables, false)
      const pick = hits[0]?.object.userData.pickInfo as PickInfo | undefined
      if (pick?.id) {
        onSelectRef.current?.(pick.id)
      }
    }

    const onPointerLeave = () => {
      applyHoverVisual(null)
      setTooltip(null)
    }

    const onContextLost = (ev: Event) => {
      ev.preventDefault()
      setWebglError(true)
    }

    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointerleave', onPointerLeave)
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)

    // ResizeObserver for responsive container sizing
    const resizeObserver = new ResizeObserver(entries => {
      const entry = entries[0]
      if (!entry || renderer.xr.isPresenting) return
      const nextW = Math.floor(entry.contentRect.width)
      const nextH = Math.floor(entry.contentRect.height)
      if (nextW < 2 || nextH < 2) return
      camera.aspect = nextW / nextH
      camera.updateProjectionMatrix()
      renderer.setSize(nextW, nextH, false)
    })
    resizeObserver.observe(container)

    // Three.js r188 Timer (never deprecated Clock!)
    const timer = new THREE.Timer()
    timer.connect(document)

    // Scratch vectors for zero-GC animation frame
    const fwdVec = new THREE.Vector3()
    const rightVec = new THREE.Vector3()
    const upVec = new THREE.Vector3(0, 1, 0)
    const ballPosVec = new THREE.Vector3()
    const ballTanVec = new THREE.Vector3()
    const xAxis = new THREE.Vector3(1, 0, 0)

    const easeInOutQuad = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2)

    // Main render loop via setAnimationLoop (required for WebXR!)
    const animate = () => {
      timer.update()
      const dt = Math.min(timer.getDelta(), 0.1)
      const elapsed = timer.getElapsed()
      const reduced = isReducedMotion()
      const dyn = engine.dynamic

      // 1. WebXR thumbstick locomotion (gamepad.axes[2], gamepad.axes[3])
      if (renderer.xr.isPresenting) {
        const session = renderer.xr.getSession()
        if (session) {
          for (const src of session.inputSources) {
            const gp = src.gamepad
            if (!gp || gp.axes.length < 4) continue
            const ax = gp.axes[2]
            const ay = gp.axes[3]
            if (Math.abs(ax) > 0.15 || Math.abs(ay) > 0.15) {
              camera.getWorldDirection(fwdVec)
              fwdVec.y = 0
              if (fwdVec.lengthSq() > 1e-4) fwdVec.normalize()
              else fwdVec.set(0, 0, -1)
              rightVec.crossVectors(fwdVec, upVec).normalize()
              const moveSpeed = isPassthroughAR ? 1.4 : 13.0
              rig.position.addScaledVector(rightVec, ax * moveSpeed * dt)
              rig.position.addScaledVector(fwdVec, -ay * moveSpeed * dt)
              // Clamp inside comfortable arena bounds while preserving y >= 0
              rig.position.x = Math.max(-42, Math.min(42, rig.position.x))
              rig.position.z = Math.max(-34, Math.min(42, rig.position.z))
              if (rig.position.y < 0) rig.position.y = 0
            }
          }
        }
      } else {
        // Desktop camera preset lerp
        if (engine.targetCamPos && engine.targetControlsLook) {
          if (reduced) {
            camera.position.copy(engine.targetCamPos)
            controls.target.copy(engine.targetControlsLook)
            engine.targetCamPos = null
            engine.targetControlsLook = null
          } else {
            const alpha = 1 - Math.exp(-6.5 * dt)
            camera.position.lerp(engine.targetCamPos, alpha)
            controls.target.lerp(engine.targetControlsLook, alpha)
            if (
              camera.position.distanceToSquared(engine.targetCamPos) < 0.04 &&
              controls.target.distanceToSquared(engine.targetControlsLook) < 0.04
            ) {
              engine.targetCamPos = null
              engine.targetControlsLook = null
            }
          }
        } else if (!reduced && !engine.userInteracted && modeRef.current !== 'play') {
          // Subtle cinematic showcase drift in formation/kicking/passing until user drags
          const orbitSpeed = 0.06 * dt
          const offset = camera.position.clone().sub(controls.target)
          offset.applyAxisAngle(upVec, orbitSpeed)
          camera.position.copy(controls.target).add(offset)
        }
        controls.update(dt)
      }

      // 2. Pulse highlighted aura rings
      if (dyn.pulsingRings.length) {
        const pulse = reduced ? 1.15 : 1 + 0.28 * Math.sin(elapsed * 4.2)
        const op = reduced ? 0.65 : 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 4.2))
        for (const r of dyn.pulsingRings) {
          r.scale.setScalar(pulse)
          const mat = r.material as THREE.MeshBasicMaterial
          mat.opacity = op
        }
      }

      // 3. Mode-specific animation
      if (modeRef.current === 'play') {
        if (playingRef.current && !reduced) {
          const cycleSec = 4.0
          const nextP = (progressRef.current + (dt * speedRef.current) / cycleSec) % 1
          progressRef.current = nextP
          const nowMs = performance.now()
          if (nowMs - lastUiSyncRef.current > 66) {
            lastUiSyncRef.current = nowMs
            setInternalProgress(nextP)
            onProgressRef.current?.(nextP)
          }
        }

        const p = reduced && !playingRef.current && !isControlledRef.current ? progressRef.current : progressRef.current
        const runFrac = p < 0.14 ? 0 : p > 0.88 ? 1 : easeInOutQuad((p - 0.14) / 0.74)

        // Move all 22 players smoothly along their routes
        for (const actor of dyn.actors) {
          const [fx, fy] = sampleRoute(actor.route, runFrac)
          const worldPos = fieldToWorld(fx, fy, 0)
          actor.group.position.copy(worldPos)

          // Orient facing direction along velocity tangent
          if (runFrac > 0.01 && runFrac < 0.99) {
            const [nx, ny] = sampleRoute(actor.route, Math.min(1, runFrac + 0.04))
            const dx = nx - fx
            const dy = ny - fy
            if (Math.hypot(dx, dy) > 0.12) {
              const targetYaw = Math.atan2(-dy, dx)
              actor.group.rotation.y = targetYaw
            }
          } else {
            actor.group.rotation.y = actor.side === 'offense' ? 0 : Math.PI
          }
        }

        // Update highlighted trail polyline up to current runFrac
        if (dyn.highlightTrail && dyn.highlightRoute && dyn.highlightRoute.length >= 2) {
          const steps = 16
          const trailPts: THREE.Vector3[] = []
          const maxU = Math.max(0.01, runFrac)
          for (let i = 0; i <= steps; i++) {
            const u = (i / steps) * maxU
            const [tx, ty] = sampleRoute(dyn.highlightRoute, u)
            trailPts.push(fieldToWorld(tx, ty, 0.42))
          }
          dyn.highlightTrail.geometry.setFromPoints(trailPts)
        }

        // Animate 3D spinning football along parabolic flight arc
        if (dyn.ball && dyn.ballStart) {
          if (dyn.ballCurve && dyn.ballAction !== 'none') {
            const releaseAt = dyn.ballAction === 'handoff' || dyn.ballAction === 'run' ? 0.16 : 0.28
            const landAt = dyn.ballAction === 'handoff' || dyn.ballAction === 'run' ? 0.92 : 0.86
            const flightU = Math.max(0, Math.min(1, (runFrac - releaseAt) / Math.max(0.05, landAt - releaseAt)))
            if (flightU <= 0) {
              dyn.ball.position.copy(dyn.ballStart)
            } else {
              dyn.ballCurve.getPoint(flightU, ballPosVec)
              dyn.ballCurve.getTangent(flightU, ballTanVec).normalize()
              dyn.ball.position.copy(ballPosVec)
              dyn.ball.quaternion.setFromUnitVectors(xAxis, ballTanVec)
              // Tight spiral rotation around football's long axis
              dyn.ball.rotateX(elapsed * 18)
            }
          } else {
            dyn.ball.position.copy(dyn.ballStart)
          }
        }
      } else if (modeRef.current === 'kicking' && dyn.ball && dyn.kickingCurves.length) {
        const activeCurve = dyn.kickingCurves[dyn.activeKickingCurveIndex]?.curve ?? dyn.kickingCurves[0].curve
        const u = reduced ? 0.58 : (elapsed * 0.42) % 1
        activeCurve.getPoint(u, ballPosVec)
        activeCurve.getTangent(u, ballTanVec).normalize()
        dyn.ball.position.copy(ballPosVec)
        dyn.ball.quaternion.setFromUnitVectors(xAxis, ballTanVec)
        dyn.ball.rotateZ(elapsed * 14) // End-over-end field goal tumble!
      } else if (modeRef.current === 'passing' && dyn.ball && dyn.passingArcCurve) {
        const u = reduced ? 0.6 : (elapsed * 0.48) % 1
        dyn.passingArcCurve.getPoint(u, ballPosVec)
        dyn.passingArcCurve.getTangent(u, ballTanVec).normalize()
        dyn.ball.position.copy(ballPosVec)
        dyn.ball.quaternion.setFromUnitVectors(xAxis, ballTanVec)
        dyn.ball.rotateX(elapsed * 20)
      }

      renderer.render(scene, camera)
    }

    renderer.setAnimationLoop(animate)

    return () => {
      disposed = true
      renderer.setAnimationLoop(null)
      timer.dispose()
      resizeObserver.disconnect()
      controls.removeEventListener('start', onControlStart)
      controls.dispose()
      renderer.xr.removeEventListener('sessionstart', onSessionStart)
      renderer.xr.removeEventListener('sessionend', onSessionEnd)
      c0.removeEventListener('selectstart', onSelectStart0)
      c1.removeEventListener('selectstart', onSelectStart1)
      c0.removeEventListener('selectend', onSelectEnd0)
      c1.removeEventListener('selectend', onSelectEnd1)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      if (xrButtonEl && xrButtonEl.parentElement) {
        xrButtonEl.parentElement.removeChild(xrButtonEl)
      }
      disposeObjectTree(scene)
      renderer.dispose()
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement)
      }
      engineRef.current = null
    }
    // Intentionally initialize WebGL context once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 2. Update turf CanvasTexture & LED accent color whenever `team` changes
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    const nextTex = createTurfTexture(team, engine.renderer.capabilities.getMaxAnisotropy())
    const oldTex = engine.turfMat.map
    engine.turfMat.map = nextTex
    engine.turfMat.needsUpdate = true
    oldTex?.dispose()

    const nextLed = new THREE.Color((team && colors[team]) || '#64dac9')
    engine.ledMat.color.copy(nextLed)
    engine.ledMat.emissive.copy(nextLed)
  }, [team])

  // Track last framed scene key so branch hovers preserve user's custom orbit angle
  const lastFrameKeyRef = useRef('')

  // 3. Rebuild ONLY `contentGroup` when tactical mode or data props change
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return

    disposeObjectTree(engine.contentGroup)
    engine.contentGroup.clear()
    engine.hoveredPick = null
    setTooltip(null)

    let nextDynamic: DynamicSceneState
    if (mode === 'play') {
      nextDynamic = buildPlayContent(engine.contentGroup, activePlay, role, branch, tr)
    } else if (mode === 'formation') {
      nextDynamic = buildFormationContent(engine.contentGroup, starters ?? [], team, unit, tr)
    } else if (mode === 'kicking') {
      nextDynamic = buildKickingContent(engine.contentGroup, fgZones, team, playerName, tr)
    } else {
      nextDynamic = buildPassingContent(engine.contentGroup, passing, team, playerName, tr)
    }

    engine.dynamic = nextDynamic
    const frameKey = mode === 'play' ? `play:${activePlay.id}` : `${mode}:${team ?? ''}:${unit}`
    if (lastFrameKeyRef.current !== frameKey) {
      lastFrameKeyRef.current = frameKey
      const pose = getCameraPose(cameraPreset, mode, nextDynamic.losWorldX)
      engine.targetCamPos = pose.pos
      engine.targetControlsLook = pose.target
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activePlay, role, branch, starters, team, unit, fgZones, passing, playerName])

  // 4. Smoothly transition camera whenever user clicks a camera preset button
  const applyPreset = (preset: CameraPreset) => {
    setCameraPreset(preset)
    const engine = engineRef.current
    if (!engine) return
    const pose = getCameraPose(preset, mode, engine.dynamic.losWorldX)
    engine.targetCamPos = pose.pos
    engine.targetControlsLook = pose.target
    engine.userInteracted = true
  }

  const presetLabels: { id: CameraPreset; en: string; zh: string }[] = [
    { id: 'broadcast', en: 'Broadcast', zh: '转播视角' },
    { id: 'all22', en: 'All-22', zh: '高空全景' },
    { id: 'qb', en: 'QB View', zh: '四分卫视角' },
    { id: 'sideline', en: 'Sideline', zh: '边线低角' },
  ]

  const headerTitle =
    mode === 'play'
      ? `${tr(activePlay.nameEn, activePlay.nameZh)} · ${tr(activePlay.formationEn, activePlay.formationZh)}`
      : mode === 'formation'
        ? `${(team && teamNames[team]) || team || tr('Team', '球队')} · ${unit === 'defense' ? tr('Defense 11', '防守首发 11 人') : tr('Offense 11', '进攻首发 11 人')}`
        : mode === 'kicking'
          ? `${playerName ? playerName + ' · ' : ''}${tr('3D Field Goal Range', '3D 射门射程弧线')}`
          : `${playerName ? playerName + ' · ' : ''}${tr('3D Passing Depth Zones', '3D 传球深度热区')}`

  const phaseLabel =
    effectiveProgress < 0.14
      ? tr('Pre-snap', '开球前')
      : effectiveProgress < 0.88
        ? tr('Live play', '战术执行')
        : tr('Read', '阅读结果')

  const wrapStyle: CSSProperties = height ? { height: `${height}px` } : {}

  return (
    <div className={`stadium3d-wrap${className ? ` ${className}` : ''}`} style={wrapStyle}>
      {/* 3D WebGL Canvas or Clean Fallback */}
      {webglError ? (
        <div className="stadium3d-fallback" role="status">
          <strong>{tr('3D WebGL Stadium unavailable on this device', '当前设备暂不支持 3D WebGL 球场')}</strong>
          <p>{headerTitle}</p>
          {mode === 'play' && (
            <small>{tr(activePlay.summaryEn, activePlay.summaryZh)}</small>
          )}
        </div>
      ) : (
        <div
          className="stadium3d-canvas"
          ref={mountRef}
          role="img"
          aria-label={headerTitle}
        />
      )}

      {/* Top Overlay HUD: Camera Presets & WebXR Button/Badge */}
      <div className="stadium3d-hud">
        <div className="stadium3d-cams" role="group" aria-label={tr('3D Camera angle', '3D 镜头视角')}>
          {presetLabels.map(p => (
            <button
              key={p.id}
              type="button"
              className={cameraPreset === p.id ? 'selected' : ''}
              aria-pressed={cameraPreset === p.id}
              onClick={() => applyPreset(p.id)}
            >
              {tr(p.en, p.zh)}
            </button>
          ))}
        </div>

        <div className="stadium3d-xr" ref={xrSlotRef}>
          {!xrSupported && (
            <span
              className="tag"
              title={tr(
                'WebXR enabled: connect a VR/AR headset (e.g. Meta Quest) for immersive stadium VR or tabletop passthrough AR',
                '已启用 WebXR：连接 VR/AR 头显即可进入沉浸式球场或桌面透视 AR 全息模型',
              )}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Glasses size={13} aria-hidden="true" />
              {tr('WebXR Ready (VR / AR)', '支持 WebXR (VR / AR)')}
            </span>
          )}
          {xrActiveMode !== 'none' && (
            <span className="tag">
              {xrActiveMode === 'ar' ? tr('AR Tabletop Active', 'AR 桌面全息中') : tr('VR Stadium Active', 'VR 球场沉浸中')}
            </span>
          )}
        </div>
      </div>

      {/* Raycast Hover Tooltip */}
      {tooltip && !webglError && (
        <div
          className="stadium3d-tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          role="status"
          aria-live="polite"
        >
          <strong>{tooltip.title}</strong>
          <span>{tooltip.subtitle}</span>
          {tooltip.detail && <small>{tooltip.detail}</small>}
        </div>
      )}

      {/* Bottom Overlay HUD: Title Caption & Play Scrubber */}
      {!webglError && (
        <div className="stadium3d-hud-bottom">
          <div
            className="stadium3d-cams"
            style={{ padding: '5px 10px', gap: 6, maxWidth: '100%', minWidth: 0 }}
          >
            <Eye size={13} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--mint)' }} />
            <strong
              style={{
                fontSize: 12,
                color: 'var(--text)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {headerTitle}
            </strong>
          </div>

          {mode === 'play' && !isControlled && (
            <div className="play-hud" style={{ flex: '1 1 240px', maxWidth: 420 }}>
              <button
                type="button"
                className="icon"
                style={{ minHeight: 28, height: 28, width: 28 }}
                aria-label={tr('Replay', '重播')}
                onClick={() => {
                  progressRef.current = 0
                  setInternalProgress(0)
                  setInternalPlaying(true)
                  onProgressChange?.(0)
                }}
              >
                <RotateCcw size={13} />
              </button>
              <button
                type="button"
                className="icon"
                style={{ minHeight: 28, height: 28, width: 28 }}
                aria-label={tr('Play / pause', '播放 / 暂停')}
                onClick={() => setInternalPlaying(v => !v)}
              >
                {internalPlaying ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <span className="tag">{phaseLabel}</span>
              <span className="play-clock">{(effectiveProgress * 4).toFixed(1)}s</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(effectiveProgress * 100)}
                aria-label={tr('3D Play timeline', '3D 战术时间轴')}
                onChange={ev => {
                  const next = Number(ev.target.value) / 100
                  setInternalPlaying(false)
                  progressRef.current = next
                  setInternalProgress(next)
                  onProgressChange?.(next)
                }}
              />
              <button
                type="button"
                className="play-speed"
                aria-label={tr('Playback speed', '播放速度')}
                onClick={() => setSpeed(s => (s === 1 ? 1.5 : s === 1.5 ? 0.5 : 1))}
              >
                {speed}×
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
