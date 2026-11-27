import * as THREE from 'three'

/**
 * Operatore: un manichino generico in tuta da lavoro, senza volto e senza marchi.
 * Le mani seguono i punti che la macchina gli indica (maniglia del carter, vaschetta dei
 * pesi, balconata del cerchio, pulsanti): spalla e gomito si calcolano con la cinematica
 * inversa a due segmenti. Non fa parte della macchina: non si seleziona e non entra nei
 * controlli di compenetrazione.
 */
export interface Posa {
  /** Posizione dei piedi (x, z) e direzione in cui guarda, rad attorno a y (0 = verso −z). */
  x: number; z: number; ry: number
  /** Punto del mondo da raggiungere con la mano destra e sinistra; null = braccio a riposo. */
  dx?: THREE.Vector3 | null
  sx?: THREE.Vector3 | null
  /** Inclinazione in avanti del busto, rad. */
  busto?: number
}

const mat = (c: number, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
const L1 = 0.3, L2 = 0.3
const DOWN = new THREE.Vector3(0, -1, 0)

export class Operatore {
  readonly root = new THREE.Group()
  private torso = new THREE.Group()
  private head = new THREE.Group()
  private arms: { sh: THREE.Group; el: THREE.Group; side: number; at: THREE.Vector3 | null }[] = []
  private lean = 0

  constructor() {
    const tuta = mat(0x2b3f5c), maglia = mat(0x3a3d42), pelle = mat(0xc99a7a, 0.7), guanto = mat(0x1c1d20, 0.9), scarpa = mat(0x18191b, 0.6), casco = mat(0x2a2c30, 0.6)
    const cap = (r: number, len: number, m: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m)
    const add = (p: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); p.add(o); return o }
    // gambe e scarpe antinfortunistiche
    for (const s of [-1, 1]) {
      add(this.root, cap(0.075, 0.34, tuta), s * 0.1, 0.69, 0)
      add(this.root, cap(0.06, 0.34, tuta), s * 0.1, 0.27, 0)
      add(this.root, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27).translate(0, 0, -0.04), scarpa), s * 0.1, 0.035, 0)
    }
    // bacino e busto (il busto si inclina dal bacino)
    add(this.root, cap(0.11, 0.1, tuta).rotateZ(Math.PI / 2), 0, 0.93, 0)
    add(this.root, this.torso, 0, 0.95, 0)
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 6, 18), tuta)
    chest.scale.set(1.15, 1, 0.78)
    add(this.torso, chest, 0, 0.3, 0)
    add(this.torso, cap(0.05, 0.05, pelle), 0, 0.6, 0)
    add(this.torso, this.head, 0, 0.74, -0.01)
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), pelle)
    skull.scale.set(0.92, 1.12, 1)
    this.head.add(skull)
    // berretto con visiera
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), casco)
    cupola.scale.set(0.95, 0.85, 1.02)
    add(this.head, cupola, 0, 0.035, 0)
    add(this.head, new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.09), casco), 0, 0.042, -0.13)
    // braccia: spalla → gomito → mano
    for (const s of [1, -1]) {
      const sh = new THREE.Group()
      add(this.torso, sh, s * 0.215, 0.5, 0)
      add(sh, cap(0.05, L1 - 0.08, maglia), 0, -L1 / 2, 0)
      const el = new THREE.Group()
      add(sh, el, 0, -L1, 0)
      add(el, cap(0.042, L2 - 0.1, maglia), 0, -L2 / 2 + 0.02, 0)
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), guanto)
      hand.scale.set(0.8, 1.15, 0.6)
      add(el, hand, 0, -L2, 0)
      this.arms.push({ sh, el, side: s, at: null })
    }
    this.root.traverse((o) => {
      o.userData.noPick = true
      const m = o as THREE.Mesh
      if (m.isMesh) m.castShadow = m.receiveShadow = true
    })
  }

  /**
   * Porta il manichino verso la posa chiesta. Con dt = 0 ci va di colpo.
   * Restituisce true finché qualcosa si sta ancora muovendo.
   */
  update(dt: number, p: Posa) {
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * 7)
    let moving = false
    this.root.position.set(p.x, 0, p.z)
    this.root.rotation.y = p.ry
    const lean = p.busto ?? 0.05
    if (Math.abs(lean - this.lean) > 1e-4) { this.lean += (lean - this.lean) * k; moving = true }
    this.torso.rotation.x = -this.lean
    this.root.updateMatrixWorld(true)

    const S = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Vector3()
    let seen = 0
    ;[p.dx ?? null, p.sx ?? null].forEach((goal, i) => {
      const a = this.arms[i]
      a.sh.getWorldPosition(S)
      // a riposo: mano lungo il fianco, un poco avanti
      const rest = new THREE.Vector3(a.side * 0.05, -0.57, -0.1).applyQuaternion(this.root.getWorldQuaternion(q)).add(S)
      let want = goal ?? rest
      // un punto fuori portata non si insegue: il braccio resta giù
      if (goal && goal.distanceTo(S) > L1 + L2 + 0.12) want = rest
      if (!a.at) a.at = want.clone()
      if (a.at.distanceToSquared(want) > 1e-8) { a.at.lerp(want, k); moving = true }
      if (want !== rest) { look.add(a.at); seen++ }
      this.reach(a, S, a.at)
    })
    // la testa guarda dove lavorano le mani
    if (seen) {
      look.divideScalar(seen)
      const local = this.torso.worldToLocal(look).sub(this.head.position)
      this.head.rotation.set(Math.max(-0.7, Math.min(0.4, Math.atan2(local.y, Math.hypot(local.x, local.z)))), Math.max(-0.9, Math.min(0.9, Math.atan2(-local.x, -local.z))), 0, 'YXZ')
    } else this.head.rotation.set(0, 0, 0)
    return moving
  }

  /** Cinematica inversa a due segmenti: spalla S, mano in T, gomito verso il basso e un poco in fuori. */
  private reach(a: { sh: THREE.Group; el: THREE.Group; side: number }, S: THREE.Vector3, T: THREE.Vector3) {
    const d = T.clone().sub(S)
    const len = Math.min(Math.max(d.length(), 0.12), L1 + L2 - 0.005)
    d.normalize()
    const along = (L1 * L1 - L2 * L2 + len * len) / (2 * len)
    const off = Math.sqrt(Math.max(L1 * L1 - along * along, 0))
    const q = new THREE.Quaternion()
    const pole = new THREE.Vector3(a.side * 0.5, -1, 0.35).applyQuaternion(this.root.getWorldQuaternion(q))
    pole.addScaledVector(d, -pole.dot(d))
    if (pole.lengthSq() < 1e-6) pole.set(a.side, 0, 0)
    pole.normalize()
    const E = S.clone().addScaledVector(d, along).addScaledVector(pole, off)
    const hand = S.clone().addScaledVector(d, len)
    // spalla: l'asse −y del braccio punta al gomito
    const inv = a.sh.parent!.getWorldQuaternion(q).clone().invert()
    a.sh.quaternion.setFromUnitVectors(DOWN, E.clone().sub(S).normalize().applyQuaternion(inv))
    a.sh.updateMatrixWorld(true)
    const inv2 = a.sh.getWorldQuaternion(q).clone().invert()
    a.el.quaternion.setFromUnitVectors(DOWN, hand.sub(E).normalize().applyQuaternion(inv2))
  }

  /** Dimentica dove erano le mani: alla prossima posa ci vanno di colpo (cambio macchina). */
  reset() { for (const a of this.arms) a.at = null; this.lean = 0 }
}
