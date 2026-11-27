import * as THREE from 'three'

/**
 * Operatore: un manichino generico in tuta da lavoro, senza volto e senza marchi.
 * Le mani seguono i punti che la macchina gli indica (maniglia del carter, vaschetta dei
 * pesi, balconata del cerchio, pulsanti): spalla e gomito si calcolano con la cinematica
 * inversa a due segmenti. Non fa parte della macchina: non si seleziona e non entra nei
 * controlli di compenetrazione.
 */
export interface Posa {
  /** Posizione dei piedi (x, z) e direzione in cui guarda, rad attorno a y (0 = verso −z). Se cambia, ci cammina. */
  x: number; z: number; ry: number
  /** Punto del mondo da raggiungere con la mano destra e sinistra; null = braccio a riposo. */
  dx?: THREE.Vector3 | null
  sx?: THREE.Vector3 | null
  /** Inclinazione minima in avanti del busto, rad: oltre questa si china da solo quanto serve per arrivare. */
  busto?: number
  /** Piede destro avanti su un pedale. */
  piede?: boolean
  /** La mano destra impugna un attrezzo: non lo lascia mai, anche se deve allungarsi al massimo. */
  tieni?: boolean
}

const mat = (c: number, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
const L1 = 0.3, L2 = 0.3, LEG = 0.42
const DOWN = new THREE.Vector3(0, -1, 0)
const REACH = L1 + L2 - 0.015

export class Operatore {
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private torso = new THREE.Group()
  private head = new THREE.Group()
  private arms: { sh: THREE.Group; el: THREE.Group; side: number; at: THREE.Vector3 | null }[] = []
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group; side: number }[] = []
  private lean = 0.05
  private crouch = 0
  private step = 0
  private walk = 0
  private pedal = 0
  private placed = false

  constructor() {
    const tuta = mat(0x2b3f5c), maglia = mat(0x3a3d42), pelle = mat(0xc99a7a, 0.7), guanto = mat(0x1c1d20, 0.9), scarpa = mat(0x18191b, 0.6), casco = mat(0x2a2c30, 0.6)
    const cap = (r: number, len: number, m: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m)
    const add = (p: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); p.add(o); return o }
    this.root.add(this.body)
    // gambe articolate: anca → ginocchio → piede con scarpa antinfortunistica
    for (const s of [1, -1]) {
      const hip = new THREE.Group()
      add(this.body, hip, s * 0.1, 0.9, 0)
      add(hip, cap(0.075, LEG - 0.12, tuta), 0, -LEG / 2, 0)
      const knee = new THREE.Group()
      add(hip, knee, 0, -LEG, 0)
      add(knee, cap(0.06, LEG - 0.1, tuta), 0, -LEG / 2, 0)
      const foot = new THREE.Group()
      add(knee, foot, 0, -LEG, 0)
      add(foot, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27), scarpa), 0, -0.025, -0.04)
      this.legs.push({ hip, knee, foot, side: s })
    }
    // bacino e busto (il busto si inclina dal bacino)
    add(this.body, cap(0.11, 0.1, tuta).rotateZ(Math.PI / 2), 0, 0.93, 0)
    add(this.body, this.torso, 0, 0.95, 0)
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
   * Porta il manichino verso la posa chiesta: cammina fino al posto, si china e piega le
   * ginocchia quanto serve perché le mani arrivino, poi allunga le braccia. Con dt = 0 ci va di colpo.
   * Restituisce true finché qualcosa si sta ancora muovendo.
   */
  update(dt: number, p: Posa) {
    const snap = dt <= 0 || !this.placed
    const k = snap ? 1 : 1 - Math.exp(-dt * 7)
    let moving = false
    // cammina verso il posto di lavoro
    const r = this.root
    const ddx = p.x - r.position.x, ddz = p.z - r.position.z, dist = Math.hypot(ddx, ddz)
    let walking = false
    if (snap) { r.position.set(p.x, 0, p.z); r.rotation.y = p.ry }
    else {
      if (dist > 1e-3) {
        const s = Math.min(dist, 1.1 * dt)
        r.position.x += (ddx / dist) * s
        r.position.z += (ddz / dist) * s
        this.step += s * 5.5
        walking = moving = true
      }
      const da = Math.atan2(Math.sin(p.ry - r.rotation.y), Math.cos(p.ry - r.rotation.y))
      if (Math.abs(da) > 1e-3) { r.rotation.y += da * Math.min(1, dt * 5); moving = true }
    }
    this.placed = true
    const w = walking ? 1 : 0
    if (Math.abs(w - this.walk) > 1e-3) { this.walk += (w - this.walk) * (snap ? 1 : Math.min(1, dt * 8)); moving = true }
    const ped = p.piede && !walking ? 1 : 0
    if (Math.abs(ped - this.pedal) > 1e-3) { this.pedal += (ped - this.pedal) * k; moving = true }

    // quanto chinarsi e quanto piegare le ginocchia: il minimo che porta le mani a destinazione
    const goals = walking ? [null, null] : [p.dx ?? null, p.sx ?? null]
    const yaw = r.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw)
    const shoulder = (side: number, lean: number, crouch: number) => {
      const drop = 2 * LEG * (1 - Math.cos(crouch))
      const lx = side * 0.215, ly = 0.95 - drop + 0.5 * Math.cos(lean), lz = -0.5 * Math.sin(lean)
      return new THREE.Vector3(r.position.x + lx * cs + lz * sn, ly, r.position.z - lx * sn + lz * cs)
    }
    let leanT = p.busto ?? 0.05, crouchT = 0
    const ok = (lean: number, crouch: number) => goals.every((g, i) => !g || g.distanceTo(shoulder(i ? -1 : 1, lean, crouch)) <= REACH)
    search: {
      for (const c of [0, 0.35, 0.6, 0.85]) for (const l of [leanT, 0.2, 0.35, 0.5, 0.65, 0.8]) {
        if (l < leanT) continue
        if (ok(l, c)) { leanT = l; crouchT = c; break search }
      }
      // non ci arriva comunque: resta dritto, il braccio fuori portata resterà giù
    }
    if (Math.abs(leanT - this.lean) > 1e-4) { this.lean += (leanT - this.lean) * k; moving = true }
    if (Math.abs(crouchT - this.crouch) > 1e-4) { this.crouch += (crouchT - this.crouch) * k; moving = true }
    this.torso.rotation.x = -this.lean
    this.body.position.y = -2 * LEG * (1 - Math.cos(this.crouch))
    for (const leg of this.legs) {
      const sw = Math.sin(this.step + (leg.side > 0 ? 0 : Math.PI)) * this.walk
      const pd = leg.side > 0 ? this.pedal : 0
      leg.hip.rotation.x = this.crouch + sw * 0.45 + pd * 0.5
      leg.knee.rotation.x = -2 * this.crouch - Math.max(0, -sw) * 0.7 - pd * 0.3
      leg.foot.rotation.x = this.crouch + pd * -0.2
    }
    r.updateMatrixWorld(true)

    const S = new THREE.Vector3(), q = new THREE.Quaternion(), look = new THREE.Vector3()
    let seen = 0
    goals.forEach((goal, i) => {
      const a = this.arms[i]
      a.sh.getWorldPosition(S)
      // a riposo: mano lungo il fianco, un poco avanti (camminando oscilla)
      const swing = Math.sin(this.step + (a.side > 0 ? Math.PI : 0)) * this.walk * 0.18
      const rest = new THREE.Vector3(a.side * 0.05, -0.57, -0.1 - swing).applyQuaternion(r.getWorldQuaternion(q)).add(S)
      let want = goal ?? rest
      // un punto fuori portata non si insegue: il braccio resta giù
      if (goal && goal.distanceTo(S) > REACH + 0.1 && !(p.tieni && i === 0)) want = rest
      if (!a.at || snap) a.at = want.clone()
      if (a.at.distanceToSquared(want) > 1e-8) { a.at.lerp(want, p.tieni && i === 0 && a.at.distanceTo(want) < 0.08 ? 1 : k); moving = true }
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
  reset() { for (const a of this.arms) a.at = null; this.lean = 0.05; this.crouch = 0; this.walk = 0; this.pedal = 0; this.placed = false }
}
