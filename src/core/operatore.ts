import * as THREE from 'three'

/**
 * Operatore: un manichino generico in tuta da lavoro, senza volto e senza marchi.
 * Serve a dare la scala e a mostrare da dove si usa la macchina; non fa parte della
 * macchina (non si seleziona, non entra nei controlli di compenetrazione).
 */
export interface Posa {
  /** Posizione dei piedi (x, z) e direzione in cui guarda, rad attorno a y (0 = verso −z). */
  x: number; z: number; ry: number
  /** Braccia: alzata in avanti (rad) e piega del gomito (rad), destra e sinistra. */
  dx: [number, number]; sx: [number, number]
  /** Inclinazione in avanti del busto, rad. */
  busto?: number
}

const mat = (c: number, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })

export class Operatore {
  readonly root = new THREE.Group()
  private torso = new THREE.Group()
  private arms: { sh: THREE.Group; el: THREE.Group }[] = []

  constructor() {
    const tuta = mat(0x2b3f5c), maglia = mat(0x3a3d42), pelle = mat(0xc99a7a, 0.7), guanto = mat(0x1c1d20, 0.9), scarpa = mat(0x18191b, 0.6), casco = mat(0x2a2c30, 0.6)
    const cap = (r: number, len: number, m: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m)
    const add = (p: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); p.add(o); return o }
    // gambe e scarpe antinfortunistiche
    for (const s of [-1, 1]) {
      add(this.root, cap(0.075, 0.34, tuta), s * 0.1, 0.69, 0)
      add(this.root, cap(0.06, 0.34, tuta), s * 0.1, 0.27, 0)
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27).translate(0, 0, -0.04), scarpa)
      add(this.root, sh, s * 0.1, 0.035, 0)
    }
    // bacino e busto (il busto si inclina dal bacino)
    add(this.root, cap(0.11, 0.1, tuta).rotateZ(Math.PI / 2), 0, 0.93, 0)
    add(this.root, this.torso, 0, 0.95, 0)
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 6, 18), tuta)
    chest.scale.set(1.15, 1, 0.78)
    add(this.torso, chest, 0, 0.3, 0)
    add(this.torso, cap(0.05, 0.05, pelle), 0, 0.6, 0)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), pelle)
    head.scale.set(0.92, 1.12, 1)
    add(this.torso, head, 0, 0.74, -0.01)
    // berretto con visiera
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), casco)
    cupola.scale.set(0.95, 0.85, 1.02)
    add(this.torso, cupola, 0, 0.775, -0.01)
    add(this.torso, new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.09), casco), 0, 0.782, -0.14)
    // braccia: spalla → gomito → mano
    for (const s of [1, -1]) {
      const sh = new THREE.Group()
      add(this.torso, sh, s * 0.215, 0.5, 0)
      add(sh, cap(0.05, 0.22, maglia), 0, -0.15, 0)
      const el = new THREE.Group()
      add(sh, el, 0, -0.3, 0)
      add(el, cap(0.042, 0.2, maglia), 0, -0.13, 0)
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), guanto)
      hand.scale.set(0.8, 1.15, 0.6)
      add(el, hand, 0, -0.3, 0)
      this.arms.push({ sh, el })
    }
    this.root.traverse((o) => {
      o.userData.noPick = true
      const m = o as THREE.Mesh
      if (m.isMesh) m.castShadow = m.receiveShadow = true
    })
  }

  set(p: Posa) {
    this.root.position.set(p.x, 0, p.z)
    this.root.rotation.y = p.ry
    this.torso.rotation.x = -(p.busto ?? 0)
    ;[p.dx, p.sx].forEach(([su, gomito], i) => {
      // il manichino guarda verso −z: alzare il braccio in avanti è una rotazione positiva attorno a x
      this.arms[i].sh.rotation.x = su
      this.arms[i].el.rotation.x = gomito
    })
  }
}
