import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
// Corpo umano con scheletro: costruito dai dati CC0 di MakeHuman (vedi docs/fonti.md e tools/operatore/build.py).
import modello from '../assets/operatore.glb?url'

/**
 * Operatore: un uomo in tuta da lavoro, senza marchi, con uno scheletro vero (schiena, braccia,
 * gambe, dita). Le mani seguono i punti che la macchina gli indica (maniglia del carter, vaschetta
 * dei pesi, balconata del cerchio, leva, pulsanti): spalla e gomito si calcolano con la cinematica
 * inversa a due segmenti, il busto si china e le ginocchia si piegano quanto serve per arrivarci.
 * Non fa parte della macchina: non si seleziona e non entra nei controlli di compenetrazione.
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
  /** Porta qualcosa con due mani (la ruota, il pneumatico): non lo lascia e gli cammina dietro più svelto. */
  porta?: boolean
  /** Lavoro a terra: si accoscia sui talloni invece di piegare solo la schiena. */
  accosciato?: boolean
  /** Ingombro a terra della macchina: camminando ci gira attorno, non ci passa in mezzo. */
  zona?: { x: number; z: number; r: number }
  /** Oggetto che la mano destra porta con sé (un peso, un attrezzo piccolo): segue la mano. */
  inMano?: THREE.Object3D
  /** Corpi che mani, braccia e busto non devono attraversare (la ruota, il pneumatico): cilindri nel mondo. */
  ostacoli?: Ostacolo[]
}

/** Cilindro pieno: centro, asse (versore), raggio e mezza altezza lungo l'asse, m. */
export interface Ostacolo {
  c: THREE.Vector3; asse: THREE.Vector3; r: number; h: number
  /** Anche i piedi gli stanno lontani: l'operatore non ci si mette sopra (bracci e mobile della macchina). */
  corpo?: boolean
  /** Vale solo per i piedi: mani e braccia possono lavorarci vicino. */
  soloCorpo?: boolean
}

/**
 * Ostacolo ricavato da un pezzo della macchina: il cilindro che lo avvolge, lungo il suo lato più lungo.
 * L'ingombro si misura una volta sola, poi segue il pezzo quando si muove.
 */
const ingombri = new WeakMap<THREE.Object3D, { c: THREE.Vector3; asse: THREE.Vector3; r: number; h: number }>()
export function ostacoloDa(o: THREE.Object3D, corpo = true): Ostacolo {
  let b = ingombri.get(o)
  if (!b) {
    o.updateWorldMatrix(true, true)
    const inv = o.matrixWorld.clone().invert()
    const box = new THREE.Box3()
    o.traverse((m) => {
      const mesh = m as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.computeBoundingBox()
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(inv))
    })
    const size = box.getSize(new THREE.Vector3()), dims = [size.x, size.y, size.z]
    const k = dims.indexOf(Math.max(...dims))
    const altri = dims.filter((_, i) => i !== k)
    b = { c: box.getCenter(new THREE.Vector3()), asse: new THREE.Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0), r: Math.max(...altri) / 2, h: dims[k] / 2 }
    ingombri.set(o, b)
  }
  o.updateWorldMatrix(true, false)
  return { c: b.c.clone().applyMatrix4(o.matrixWorld), asse: b.asse.clone().transformDirection(o.matrixWorld), r: b.r, h: b.h, corpo }
}

/** Quanto un punto (con il suo raggio) entra nel cilindro, m; 0 se è fuori. */
function dentro(o: Ostacolo, p: THREE.Vector3, raggio: number) {
  const v = p.clone().sub(o.c)
  const a = v.dot(o.asse)
  const rad = v.addScaledVector(o.asse, -a).length()
  const da = o.h + raggio - Math.abs(a), dr = o.r + raggio - rad
  return da > 0 && dr > 0 ? Math.min(da, dr) : 0
}

/** Porta fuori dal cilindro un punto che ci sta dentro, per la via più corta. */
function fuori(o: Ostacolo, p: THREE.Vector3, raggio: number) {
  const v = p.clone().sub(o.c)
  const a = v.dot(o.asse)
  const radiale = v.clone().addScaledVector(o.asse, -a)
  const rad = radiale.length()
  const da = o.h + raggio - Math.abs(a), dr = o.r + raggio - rad
  if (da <= 0 || dr <= 0) return p
  if (da < dr) return p.clone().addScaledVector(o.asse, (a >= 0 ? 1 : -1) * da)
  return p.clone().addScaledVector(rad > 1e-6 ? radiale.divideScalar(rad) : new THREE.Vector3(0, 1, 0), dr)
}

/** La superficie dell'ostacolo più vicina a un punto: distanza (negativa se dentro) e normale verso fuori. */
function superficie(o: Ostacolo, p: THREE.Vector3) {
  const v = p.clone().sub(o.c)
  const a = v.dot(o.asse)
  const radiale = v.clone().addScaledVector(o.asse, -a)
  const rad = radiale.length()
  const da = Math.abs(a) - o.h, dr = rad - o.r
  const nA = o.asse.clone().multiplyScalar(a >= 0 ? 1 : -1)
  const nR = rad > 1e-6 ? radiale.divideScalar(rad) : new THREE.Vector3(0, 1, 0)
  if (da > 0 && dr > 0) return { d: Math.hypot(da, dr), n: nA.multiplyScalar(da).addScaledVector(nR, dr).normalize() }
  return da > dr ? { d: da, n: nA } : { d: dr, n: nR }
}

/** L'operatore è in scena: le macchine che lo fanno camminare lo aspettano solo se si vede. */
export const presenza = { attiva: true }

const X = new THREE.Vector3(1, 0, 0)
/** Dal polso al centro della presa nel palmo, m. */
const PALM = 0.085

interface Arm {
  side: number
  upper: THREE.Bone; lower: THREE.Bone; wrist: THREE.Bone
  /** Direzioni a riposo (spazio della figura) e lunghezze di braccio e avambraccio più palmo. */
  d1: THREE.Vector3; d2: THREE.Vector3; l1: number; l2: number
  /** Spalla a riposo nello spazio della figura. */
  s0: THREE.Vector3
  fingers: { bone: THREE.Bone; axis: THREE.Vector3; thumb: boolean }[]
  at: THREE.Vector3 | null
  grip: number
  /** Angolo del gomito attorno alla linea spalla–mano (0 = in basso e in fuori). */
  polo: number
  /** Mano a riposo (spazio della figura): direzione polso–dita e verso in cui guarda il palmo. */
  h0: THREE.Vector3; p0: THREE.Vector3
  /** Rotazione del polso rispetto all'avambraccio. */
  wq: THREE.Quaternion
}
interface Leg { side: number; hip: THREE.Bone; knee: THREE.Bone; foot: THREE.Bone; l: number }

export class Operatore {
  readonly root = new THREE.Group()
  /** Chiamata quando il modello è caricato (serve a ridisegnare). */
  onReady: () => void = () => {}
  private ready = false
  private bones = new Map<string, THREE.Bone>()
  private rest = new Map<string, THREE.Vector3>()
  private hipBone!: THREE.Bone
  private hipY = 0
  private spine: THREE.Bone[] = []
  private head!: THREE.Bone
  private arms: Arm[] = []
  private legs: Leg[] = []
  private pivot = new THREE.Vector3()
  private lean = 0.05
  private crouch = 0
  private step = 0
  private walk = 0
  private pedal = 0
  private placed = false
  private giro = 0
  private last: Posa | null = null

  constructor() {
    new GLTFLoader().load(modello, (g) => this.build(g.scene), undefined, () => { /* senza modello l'app funziona lo stesso, senza operatore */ })
  }

  private build(scene: THREE.Object3D) {
    this.root.add(scene)
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      o.userData.noPick = true
      const b = o as THREE.Bone
      if (b.isBone) { this.bones.set(b.name, b); this.rest.set(b.name, b.getWorldPosition(new THREE.Vector3())) }
      const m = o as THREE.SkinnedMesh
      if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false }
    })
    // three toglie i punti dai nomi dei nodi: "upperarm01.R" diventa "upperarm01R"
    const B = (n: string) => this.bones.get(n.replace('.', ''))!
    const R = (n: string) => this.rest.get(n.replace('.', ''))!
    this.hipBone = B('root')
    this.hipY = this.hipBone.position.y
    this.spine = ['spine05', 'spine04', 'spine03', 'spine02'].map(B)
    this.head = B('head')
    this.pivot.copy(R('spine05'))
    for (const [side, s] of [[1, 'R'], [-1, 'L']] as const) {
      const sh = R(`upperarm01.${s}`), el = R(`lowerarm01.${s}`), wr = R(`wrist.${s}`)
      const d2 = wr.clone().sub(el)
      const l2 = d2.length()
      // dita: asse di flessione perpendicolare al dito e alla linea delle nocche
      const across = R(`finger5-1.${s}`).clone().sub(R(`finger2-1.${s}`)).normalize()
      const fingers: Arm['fingers'] = []
      for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) {
        const bone = B(`finger${f}-${j}.${s}`)
        if (!bone) continue
        const next = j < 3 ? R(`finger${f}-${j + 1}.${s}`) : null
        const dir = next ? next.clone().sub(R(`finger${f}-${j}.${s}`)) : R(`finger${f}-${j}.${s}`).clone().sub(R(`finger${f}-${j - 1}.${s}`))
        fingers.push({ bone, axis: new THREE.Vector3().crossVectors(across, dir.normalize()).normalize(), thumb: f === 1 })
      }
      // la mano: dal polso alle nocche; il palmo guarda dalla parte verso cui si chiudono le dita
      const h0 = R(`finger3-1.${s}`).clone().sub(wr).normalize()
      const p0 = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(across, h0), h0).normalize()
      this.arms.push({
        h0, p0, wq: new THREE.Quaternion(),
        side, upper: B(`upperarm01.${s}`), lower: B(`lowerarm01.${s}`), wrist: B(`wrist.${s}`),
        d1: el.clone().sub(sh).normalize(), d2: d2.clone().normalize(), l1: el.distanceTo(sh), l2: l2 + PALM, s0: sh.clone(), fingers, at: null, grip: 0, polo: 0,
      })
      const hip = R(`upperleg01.${s}`), kn = R(`lowerleg01.${s}`)
      this.legs.push({ side, hip: B(`upperleg01.${s}`), knee: B(`lowerleg01.${s}`), foot: B(`foot.${s}`), l: hip.distanceTo(kn) })
    }
    this.ready = true
    if (this.last) this.update(0, this.last)
    this.onReady()
  }

  /**
   * Porta l'operatore verso la posa chiesta: cammina fino al posto, si china e piega le
   * ginocchia quanto serve perché le mani arrivino, poi allunga le braccia. Con dt = 0 ci va di colpo.
   * Restituisce true finché qualcosa si sta ancora muovendo.
   */
  update(dt: number, p: Posa) {
    this.last = p
    if (!this.ready) return false
    const snap = dt <= 0 || !this.placed
    const k = snap ? 1 : 1 - Math.exp(-dt * 7)
    let moving = false
    // cammina verso il posto di lavoro
    const r = this.root
    // il posto dove mettere i piedi non può stare sopra un braccio o dentro il mobile: lo si sposta di lato
    let px = p.x, pz = p.z
    for (let giro = 0; giro < 3; giro++) for (const o of p.ostacoli ?? []) {
      if (!o.corpo) continue
      const lo = o.c.y - Math.abs(o.asse.y) * o.h - o.r, hi = o.c.y + Math.abs(o.asse.y) * o.h + o.r
      if (lo > 1.0 || hi < 0.05) continue
      // punto dell'asse dell'ostacolo più vicino, in pianta
      const ax = o.asse.x, az = o.asse.z, al = Math.hypot(ax, az)
      let t = al > 1e-6 ? ((px - o.c.x) * ax + (pz - o.c.z) * az) / (al * al) : 0
      t = Math.max(-o.h, Math.min(o.h, t))
      const qx = o.c.x + ax * t, qz = o.c.z + az * t
      const d = Math.hypot(px - qx, pz - qz), min = o.r + 0.24
      if (d < min) {
        const ux = d > 1e-4 ? (px - qx) / d : 0, uz = d > 1e-4 ? (pz - qz) / d : 1
        px = qx + ux * min; pz = qz + uz * min
      }
    }
    const ddx = px - r.position.x, ddz = pz - r.position.z, dist = Math.hypot(ddx, ddz)
    let walking = false
    if (snap) { r.position.set(px, 0, pz); r.rotation.y = p.ry }
    else {
      if (dist > 1e-3) {
        const s = Math.min(dist, (p.porta ? 1.6 : 1.1) * dt)
        let ux = ddx / dist, uz = ddz / dist, aggira = false
        const zo = p.zona
        if (zo) {
          // se la linea retta verso il posto taglia l'ingombro della macchina, si cammina lungo il suo bordo
          const cx = zo.x - r.position.x, cz = zo.z - r.position.z
          const t = Math.max(0, Math.min(dist, cx * ux + cz * uz))
          const near = Math.hypot(cx - ux * t, cz - uz * t)
          const dc = Math.hypot(cx, cz)
          if (near < zo.r - 0.02 && dist > 0.15) {
            // tangente al cerchio, dalla parte che avvicina al posto; il verso scelto si tiene finché si gira
            // attorno (proprio dalla parte opposta i due versi si equivalgono e cambiarlo a ogni passo ferma tutto)
            if (!this.giro) this.giro = cx * uz - cz * ux > 0 ? 1 : -1
            const lato = this.giro
            aggira = true
            ux = (-cz / dc) * lato; uz = (cx / dc) * lato
            const fuoriK = Math.max(0, zo.r - dc) * 4
            ux -= (cx / dc) * fuoriK; uz -= (cz / dc) * fuoriK
            const n = Math.hypot(ux, uz); ux /= n; uz /= n
          }
        }
        if (!aggira) this.giro = 0
        r.position.x += ux * s
        r.position.z += uz * s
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

    // i punti da raggiungere, nello spazio della figura (origine tra i piedi, sguardo verso −z)
    r.updateMatrixWorld(true)
    const inv = r.matrixWorld.clone().invert()
    const qinv = r.getWorldQuaternion(new THREE.Quaternion()).invert()
    const obst: Ostacolo[] = (p.ostacoli ?? []).filter((o) => !o.soloCorpo).map((o) => ({ c: o.c.clone().applyMatrix4(inv), asse: o.asse.clone().applyQuaternion(qinv).normalize(), r: o.r, h: o.h }))
    this.obst = obst
    // la mano si appoggia sulla superficie: un punto dentro un ostacolo viene portato fuori (palmo spesso 3,5 cm)
    const goals = (walking && !p.porta ? [null, null] : [p.dx ?? null, p.sx ?? null]).map((g) => {
      if (!g) return null
      let q = g.clone().applyMatrix4(inv)
      for (const o of obst) q = fuori(o, q, 0.035)
      return q
    })
    // le braccia non si incrociano mai: se il punto della destra sta a sinistra di quello della sinistra, si scambiano
    const scambio = !!(goals[0] && goals[1] && !p.tieni && goals[0].x < goals[1].x - 0.02)
    if (scambio) goals.reverse()
    const L = this.legs[0].l
    const shoulder = (a: Arm, lean: number, crouch: number) => {
      const v = a.s0.clone().sub(this.pivot).applyAxisAngle(X, -lean).add(this.pivot)
      v.y -= 2 * L * (1 - Math.cos(crouch))
      return v
    }
    // quanto chinarsi e quanto piegare le ginocchia: il minimo che porta le mani a destinazione
    let leanT = p.busto ?? 0.05, crouchT = 0
    const ok = (lean: number, crouch: number) => goals.every((g, i) => !g || g.distanceTo(shoulder(this.arms[i], lean, crouch)) <= this.arms[i].l1 + this.arms[i].l2 - 0.015)
    // tra le posture che arrivano si prende la prima in cui né il busto né le braccia attraversano un ostacolo;
    // se nessuna è pulita, quella che entra di meno
    const mid = this.arms[0].s0.clone().add(this.arms[1].s0).multiplyScalar(0.5)
    const costo = (lean: number, crouch: number) => {
      let c = 0
      const top = mid.clone().sub(this.pivot).applyAxisAngle(X, -lean).add(this.pivot)
      const drop = 2 * L * (1 - Math.cos(crouch))
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const q = this.pivot.clone().lerp(top, t); q.y -= drop
        for (const o of obst) c += dentro(o, q, 0.15)
      }
      goals.forEach((g, i) => { if (g) c += this.elbow(this.arms[i], shoulder(this.arms[i], lean, crouch), g).pen })
      return c
    }
    let best = Infinity
    const minLean = leanT
    search: {
      for (const c of p.accosciato ? [0.95, 1.15] : [0, 0.3, 0.5]) for (const l of [minLean, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) {
        if (l < minLean || !ok(l, c)) continue
        const k2 = obst.length ? costo(l, c) : 0
        if (k2 < best - 1e-4) { best = k2; leanT = l; crouchT = c }
        if (k2 < 1e-4) break search
      }
      // non ci arriva comunque: resta dritto, il braccio fuori portata resterà giù
    }
    if (Math.abs(leanT - this.lean) > 1e-4) { this.lean += (leanT - this.lean) * k; moving = true }
    if (Math.abs(crouchT - this.crouch) > 1e-4) { this.crouch += (crouchT - this.crouch) * k; moving = true }

    // schiena: l'inclinazione si distribuisce sulle vertebre; bacino giù quando le ginocchia si piegano
    const parts = [0.4, 0.2, 0.2, 0.2]
    this.spine.forEach((b, i) => (b.rotation.x = -this.lean * parts[i]))
    this.hipBone.position.y = this.hipY - 2 * L * (1 - Math.cos(this.crouch)) - Math.abs(Math.sin(this.step)) * 0.012 * this.walk
    for (const leg of this.legs) {
      const sw = Math.sin(this.step + (leg.side > 0 ? 0 : Math.PI)) * this.walk
      const pd = leg.side > 0 ? this.pedal : 0
      leg.hip.rotation.x = this.crouch + sw * 0.42 + pd * 0.45
      leg.knee.rotation.x = -2 * this.crouch - Math.max(0, -sw) * 0.7 - pd * 0.25
      leg.foot.rotation.x = this.crouch + Math.max(0, -sw) * 0.3 - pd * 0.2
    }
    r.updateMatrixWorld(true)

    const S = new THREE.Vector3(), look = new THREE.Vector3()
    let seen = 0
    goals.forEach((goal, i) => {
      const a = this.arms[i]
      S.copy(a.upper.getWorldPosition(new THREE.Vector3())).applyMatrix4(inv)
      // a riposo: mano lungo il fianco, un poco avanti (camminando oscilla)
      const swing = Math.sin(this.step + (a.side > 0 ? Math.PI : 0)) * this.walk * 0.2
      const rest = new THREE.Vector3(S.x + a.side * 0.07, S.y - (a.l1 + a.l2) * 0.97, S.z - 0.06 - swing)
      const reach = a.l1 + a.l2
      const hold = (!!p.tieni && i === 0) || !!p.porta
      let want = goal ?? rest
      // un punto fuori portata non si insegue: il braccio resta giù
      if (goal && goal.distanceTo(S) > reach + 0.1 && !hold) want = rest
      if (!a.at || snap) a.at = want.clone()
      if (a.at.distanceToSquared(want) > 1e-8) {
        a.at.lerp(want, hold && a.at.distanceTo(want) < 0.08 ? 1 : k)
        // anche mentre si sposta la mano gira attorno agli ostacoli, non ci passa in mezzo
        for (const o of obst) a.at.copy(fuori(o, a.at, 0.035))
        moving = true
      }
      const working = want !== rest
      if (working) { look.add(a.at); seen++ }
      // le dita si chiudono su quello che la mano tiene
      const g = working ? (hold && !p.porta ? 1 : 0.28) : 0.18
      if (Math.abs(g - a.grip) > 1e-3) { a.grip += (g - a.grip) * k; moving = true }
      if (this.reach(a, S, a.at, snap ? 1 : Math.min(1, k * 0.8))) moving = true
    })
    // l'oggetto sta nella mano che fa il lavoro della destra (l'altra, se le mani si sono scambiate)
    const mano = this.arms[scambio ? 1 : 0]
    if (p.inMano && mano.at) {
      const w = mano.at.clone().applyMatrix4(r.matrixWorld)
      p.inMano.position.copy(p.inMano.parent ? p.inMano.parent.worldToLocal(w) : w)
    }
    // la testa guarda dove lavorano le mani
    if (seen) {
      look.divideScalar(seen)
      const h = this.head.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)
      const d = look.sub(h)
      const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) + this.lean
      this.head.rotation.set(Math.max(-0.6, Math.min(0.35, pitch)), Math.max(-0.9, Math.min(0.9, Math.atan2(-d.x, -d.z))), 0, 'YXZ')
    } else this.head.rotation.set(this.lean * 0.6, 0, 0)
    return moving
  }

  private obst: Ostacolo[] = []

  /**
   * Dove mettere il gomito: tra le posizioni possibili attorno alla linea spalla–mano si sceglie
   * quella in cui braccio e avambraccio non attraversano gli ostacoli, la più vicina a quella naturale.
   */
  private elbow(a: Arm, S: THREE.Vector3, T: THREE.Vector3) {
    const d = T.clone().sub(S)
    const len = Math.min(Math.max(d.length(), 0.12), a.l1 + a.l2 - 0.004)
    d.normalize()
    const along = (a.l1 * a.l1 - a.l2 * a.l2 + len * len) / (2 * len)
    const off = Math.sqrt(Math.max(a.l1 * a.l1 - along * along, 0))
    const u = new THREE.Vector3(a.side * 0.55, -1, 0.4)
    u.addScaledVector(d, -u.dot(d))
    if (u.lengthSq() < 1e-6) u.set(a.side, 0, 0)
    u.normalize()
    const v = new THREE.Vector3().crossVectors(d, u)
    const hand = S.clone().addScaledVector(d, len)
    const mid = S.clone().addScaledVector(d, along)
    const at = (phi: number) => mid.clone().addScaledVector(u, Math.cos(phi) * off).addScaledVector(v, Math.sin(phi) * off)
    let bestPhi = 0, bestPen = Infinity
    for (const phi of this.obst.length ? [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI] : [0]) {
      const E = at(phi)
      let pen = 0
      for (const o of this.obst) {
        for (const t of [0.35, 0.7, 1]) pen += dentro(o, S.clone().lerp(E, t), 0.05)
        // l'ultimo tratto verso il polso conta fino a poco prima della mano, che sta già appoggiata
        for (const t of [0.25, 0.5, 0.75]) pen += dentro(o, E.clone().lerp(hand, t), 0.04)
      }
      if (pen < bestPen - 1e-4) { bestPen = pen; bestPhi = phi }
      if (pen < 1e-4) break
    }
    return { S, hand, at, phi: bestPhi, pen: bestPen }
  }

  /** Cinematica inversa a due segmenti nello spazio della figura: spalla S, presa in T. */
  private reach(a: Arm, S: THREE.Vector3, T: THREE.Vector3, k = 1) {
    let e = this.elbow(a, S, T)
    // La mano che lavora su una superficie (il battistrada, il fianco della gomma) ci si appoggia di piatto:
    // il polso si piega, le dita restano fuori. Senza questo l'avambraccio punta dentro e le dita lo seguono.
    let n: THREE.Vector3 | null = null, dmin = 0.07
    for (const o of this.obst) { const sup = superficie(o, T); if (sup.d < dmin) { dmin = sup.d; n = sup.n } }
    let h: THREE.Vector3 | null = null
    if (n) {
      const f = e.hand.clone().sub(e.at(e.phi)).normalize()
      const fn = f.dot(n)
      if (fn < 0.25) {
        // direzione delle dita: quella dell'avambraccio stesa sulla superficie, appena sollevata
        h = f.clone().addScaledVector(n, -fn)
        if (h.lengthSq() < 0.02) h.set(0, 1, 0).addScaledVector(n, -n.y)
        h.normalize().addScaledVector(n, 0.12).normalize()
        // il polso non si piega oltre il possibile
        const ang = f.angleTo(h), max = 1.3
        if (ang > max) h = f.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(f, h), max / ang))
        e = this.elbow(a, S, T.clone().addScaledVector(h, -PALM).addScaledVector(f, PALM))
      }
    }
    // il gomito gira senza scatti verso la posizione scelta
    a.polo += Math.atan2(Math.sin(e.phi - a.polo), Math.cos(e.phi - a.polo)) * k
    const E = e.at(a.polo), hand = e.hand
    // le ossa a riposo non hanno rotazione: la rotazione nel mondo è la differenza dalla posa di riposo
    const figure = this.root.getWorldQuaternion(new THREE.Quaternion()).invert()
    const parent = figure.clone().multiply(a.upper.parent!.getWorldQuaternion(new THREE.Quaternion()))
    const q1 = new THREE.Quaternion().setFromUnitVectors(a.d1, E.clone().sub(S).normalize())
    a.upper.quaternion.copy(parent.invert().multiply(q1))
    const q2 = new THREE.Quaternion().setFromUnitVectors(a.d2, hand.clone().sub(E).normalize())
    a.lower.quaternion.copy(q1.clone().invert().multiply(q2))
    // polso: dita lungo h, palmo verso la superficie; lontano dalle superfici la mano segue l'avambraccio
    const wt = new THREE.Quaternion()
    if (h && n) {
      const base = (x: THREE.Vector3, y: THREE.Vector3) => {
        const yy = y.clone().addScaledVector(x, -y.dot(x)).normalize()
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, yy, new THREE.Vector3().crossVectors(x, yy)))
      }
      const mondo = base(h, n.clone().negate()).multiply(base(a.h0, a.p0).invert())
      wt.copy(q2.clone().invert().multiply(mondo))
      // l'avambraccio non ruota all'infinito: oltre un certo angolo la mano si ferma
      const ang = 2 * Math.acos(Math.min(1, Math.abs(wt.w))), max = 1.7
      if (ang > max) wt.copy(new THREE.Quaternion().slerp(wt, max / ang))
    }
    const prima = a.wq.angleTo(wt)
    a.wq.slerp(wt, k)
    a.wrist.quaternion.copy(a.wq)
    for (const f of a.fingers) f.bone.quaternion.setFromAxisAngle(f.axis, a.grip * (f.thumb ? 0.35 : 1.0))
    a.upper.updateMatrixWorld(true)
    return Math.abs(e.phi - a.polo) > 1e-3 || prima > 1e-3
  }

  /** Dimentica dove erano le mani: alla prossima posa ci vanno di colpo (cambio macchina). */
  reset() { for (const a of this.arms) { a.at = null; a.polo = 0; a.wq.identity() } this.lean = 0.05; this.crouch = 0; this.walk = 0; this.pedal = 0; this.placed = false }
}
