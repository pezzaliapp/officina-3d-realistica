import * as THREE from 'three'
import type { View } from './core/machine'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

/** Dimensioni del locale, m: la macchina sta nell'origine, l'operatore verso +z. */
const ROOM = { x0: -8, x1: 8, z0: -6, z1: 9, h: 5.2 }

/** Rumore a valori su griglia, periodico (la texture si ripete senza giunte). */
function noise(size: number, cells: number, seed: number) {
  const g = new Float32Array(cells * cells)
  let s = seed >>> 0
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = s / 4294967296 }
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells
      const x0 = Math.floor(fx), y0 = Math.floor(fy)
      const tx = fx - x0, ty = fy - y0
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
      const a = g[(y0 % cells) * cells + (x0 % cells)], b = g[(y0 % cells) * cells + ((x0 + 1) % cells)]
      const c = g[((y0 + 1) % cells) * cells + (x0 % cells)], d = g[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)]
      out[y * size + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
    }
  }
  return out
}

/** Somma di ottave di rumore, 0..1. */
function fbm(size: number, base: number, octaves: number, seed: number) {
  const out = new Float32Array(size * size)
  let amp = 1, tot = 0
  for (let o = 0; o < octaves; o++) {
    const n = noise(size, base << o, seed + o * 97)
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp
    tot += amp
    amp *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot
  return out
}

function canvasTexture(size: number, paint: (px: Uint8ClampedArray, i: number, x: number, y: number) => void, srgb: boolean) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) paint(img.data, (y * size + x) * 4, x, y)
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/**
 * Pavimento industriale in calcestruzzo lisciato: una lastra di 4 × 4 m con il giunto
 * di dilatazione sul bordo, macchie e grana. Texture generate, nessun file.
 */
function concrete() {
  const S = 1024
  const big = fbm(S, 4, 6, 11), fine = fbm(S, 128, 3, 23), stain = fbm(S, 7, 4, 41)
  const joint = (x: number, y: number) => {
    const d = Math.min(x, y, S - 1 - x, S - 1 - y)
    return d < 1 ? 1 : d < 2 ? 0.35 : 0
  }
  const map = canvasTexture(S, (px, i, x, y) => {
    const k = y * S + x
    const dark = Math.max(0, stain[k] - 0.56) * 2.4
    let v = 120 + (big[k] - 0.5) * 34 + (fine[k] - 0.5) * 30 - dark * 16
    v *= 1 - joint(x, y) * 0.55
    px[i] = v; px[i + 1] = v * 0.99; px[i + 2] = v * 0.97; px[i + 3] = 255
  }, true)
  // ruvidità: più liscio dove il pavimento è consumato, opaco nei giunti e nella polvere
  const rough = canvasTexture(S, (px, i, x, y) => {
    const k = y * S + x
    const v = 205 + (big[k] - 0.5) * 70 + (fine[k] - 0.5) * 40 + joint(x, y) * 50
    px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255
  }, false)
  const bump = canvasTexture(S, (px, i, x, y) => {
    const k = y * S + x
    const v = 128 + (fine[k] - 0.5) * 70 - joint(x, y) * 110
    px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255
  }, false)
  return { map, rough, bump }
}

/** Intonaco verniciato: zoccolatura grigia lavabile fino a 1,5 m, sopra bianco sporco. */
function plaster(height: number) {
  const S = 256
  const n = fbm(S, 6, 5, 77)
  const band = 1 - 1.5 / height
  return canvasTexture(S, (px, i, x, y) => {
    const k = y * S + x, t = y / S
    const low = t > band
    const edge = Math.abs(t - band) < 0.004
    const base = low ? [96, 104, 112] : [214, 212, 204]
    // sporco che sale dal pavimento
    const dirt = low ? Math.max(0, (t - 0.9) * 6) : 0
    const v = 1 + (n[k] - 0.5) * 0.16 - dirt * 0.25 - (edge ? 0.25 : 0)
    px[i] = base[0] * v; px[i + 1] = base[1] * v; px[i + 2] = base[2] * v; px[i + 3] = 255
    void x
  }, true)
}

/** Locale dell'officina: pavimento, pareti, soffitto e plafoniere. Le pareti si vedono solo da dentro. */
function room() {
  const g = new THREE.Group()
  const { x0, x1, z0, z1, h } = ROOM
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2

  const c = concrete()
  for (const t of [c.map, c.rough, c.bump]) t.repeat.set(w / 4, d / 4)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: c.map, roughnessMap: c.rough, bumpMap: c.bump, bumpScale: 0.6, roughness: 0.9, metalness: 0 }),
  )
  floor.position.set(cx, 0, cz)
  floor.receiveShadow = true
  g.add(floor)

  const wallTex = plaster(h)
  const wall = (len: number, x: number, z: number, ry: number) => {
    const t = wallTex.clone()
    t.repeat.set(len / 3, 1)
    t.needsUpdate = true
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0 }))
    m.position.set(x, h / 2, z)
    m.rotation.y = ry
    m.receiveShadow = true
    g.add(m)
    // battiscopa
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.015), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.7 }))
    b.position.set(0, -h / 2 + 0.05, 0.008)
    m.add(b)
  }
  wall(w, cx, z0, 0)
  wall(w, cx, z1, Math.PI)
  wall(d, x0, cz, Math.PI / 2)
  wall(d, x1, cz, -Math.PI / 2)

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9c9c, roughness: 1 }))
  ceil.position.set(cx, h, cz)
  g.add(ceil)
  // plafoniere a LED: due file sopra la zona di lavoro
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  const body = new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.5, metalness: 0.4 })
  for (const z of [-3, 1.5, 6])
    for (const x of [-4.5, 0, 4.5]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.16), body)
      b.position.set(x, h - 0.33, z)
      g.add(b)
      const l = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.12).rotateX(Math.PI / 2), lamp)
      l.position.set(x, h - 0.361, z)
      g.add(l)
      for (const s of [-0.6, 0.6]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 6), body)
        c.position.set(x + s, h - 0.15, z)
        g.add(c)
      }
    }
  g.traverse((o) => (o.userData.noPick = true))
  return g
}

/** Renderer, camera, luci e locale. */
export function createStage(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.localClippingEnabled = true
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x15181c)
  // foschia leggera: toglie durezza alle pareti lontane
  scene.fog = new THREE.Fog(0x8f9498, 14, 60)
  const pmrem = new THREE.PMREMGenerator(renderer)
  // Riflessi: subito un ambiente neutro, poi la fotografia dell'officina quando è caricata
  // (resta nella cache del service worker: funziona anche offline).
  const neutral = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = neutral
  scene.environmentIntensity = 0.75
  const stage = { renderer, scene, onChange: () => {} }
  // Fotografia a 360° di un'officina vera: «Aircraft Workshop 01» di Poly Haven, licenza CC0.
  // Serve solo per la luce e i riflessi sui metalli; vedi docs/fonti.md.
  import('./assets/officina-hdr').then(({ default: b64 }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const d = new HDRLoader().parse(bytes.buffer)
    const hdr = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type)
    hdr.colorSpace = THREE.LinearSRGBColorSpace
    hdr.minFilter = hdr.magFilter = THREE.LinearFilter
    hdr.generateMipmaps = false
    hdr.flipY = true
    hdr.mapping = THREE.EquirectangularReflectionMapping
    hdr.needsUpdate = true
    scene.environment = pmrem.fromEquirectangular(hdr).texture
    scene.environmentIntensity = 0.7
    // l'ingresso luminoso della fotografia verso l'operatore, da dove arriva anche la luce principale
    scene.environmentRotation.y = 2.2
    hdr.dispose()
    neutral.dispose()
    pmrem.dispose()
    stage.onChange()
  }).catch(() => pmrem.dispose())

  scene.add(new THREE.HemisphereLight(0xf2f4f8, 0x55504a, 0.35))
  // Luce principale con ombre vere: sostituisce la macchia scura finta sotto la macchina.
  const key = new THREE.DirectionalLight(0xfff6ea, 2.6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(window.innerWidth < 900 ? 1024 : 2048)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.012
  key.shadow.radius = 5
  scene.add(key, key.target)
  const rim = new THREE.DirectionalLight(0xbcd4ff, 0.5)
  rim.position.set(-2.5, 1.8, -2)
  scene.add(rim)

  scene.add(room())

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 80)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.09
  controls.minDistance = 0.6
  controls.maxDistance = 7
  controls.maxPolarAngle = 1.53
  controls.autoRotateSpeed = 0.8

  /** Adatta l'area delle ombre alla macchina: r = raggio da coprire attorno all'origine, m. */
  const setShadowArea = (r: number) => {
    key.position.set(1.6, 3.2, 2.4).multiplyScalar(r / 1.6)
    key.target.position.set(0, r * 0.4, 0)
    const c = key.shadow.camera
    c.left = c.bottom = -r * 1.25
    c.right = c.top = r * 1.25
    c.near = 0.1
    c.far = r * 8
    c.updateProjectionMatrix()
    key.shadow.needsUpdate = true
  }
  setShadowArea(1.6)

  return Object.assign(stage, { camera, controls, setShadowArea })
}

/**
 * Accende le ombre sui pezzi della macchina (anche quelli creati dopo, come ruota e pesi).
 * Restano fuori i segnali luminosi, le frecce e tutto ciò che è trasparente.
 */
export function markShadows(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || m.userData.sh) return
    m.userData.sh = true
    const mat = m.material as THREE.MeshStandardMaterial
    if (Array.isArray(mat) || !mat.isMeshStandardMaterial || mat.transparent || m.userData.noPick) return
    m.castShadow = m.receiveShadow = true
  })
}

/** Inquadratura iniziale: la distanza si adatta alla larghezza dello schermo. */
export function homeView(camera: THREE.PerspectiveCamera, controls: OrbitControls, view: View) {
  const p = viewPose(camera, view)
  camera.position.copy(p.position)
  controls.target.copy(p.target)
  controls.update()
}

/** Quota dello schermo, in altezza, libera da intestazione e pannello (1 = tutto). La imposta il layout. */
export const schermo = { libero: 1 }

/** Posizione della camera e punto guardato per un'inquadratura. */
export function viewPose(camera: THREE.PerspectiveCamera, view: View) {
  const aspect = window.innerWidth / window.innerHeight
  camera.fov = aspect < 1 ? 50 : 38
  camera.updateProjectionMatrix()
  const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect
  const target = new THREE.Vector3(...view.target)
  const dir = new THREE.Vector3(...(view.dir ?? [1.0, 0.5, 1.2])).normalize()
  // sul telefono la macchina deve stare tutta nella fascia libera sopra il pannello
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * schermo.libero
  return { position: target.clone().addScaledVector(dir, Math.max(view.halfWidth * 2.9, view.halfWidth / halfW, (view.halfWidth * 0.78) / halfH)), target }
}
