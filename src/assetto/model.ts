import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { MachineModel, LOOK } from '../core/model'
import { Section } from '../core/section'
import { box, cylX, spring } from '../core/geo'
import { WHEELS, wheelGeometry, wheelMeshes } from '../core/wheel'
import { SPEC } from './physics'

/** Ruota del modello: una misura media. */
export const RUOTA = WHEELS[1]
const { tireR: RT, tireW: WT } = wheelGeometry(RUOTA)
export const RAGGIO = RT

const rad = (g: number) => (g * Math.PI) / 180
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Giunto sferico del braccio rispetto al centro ruota: più in dentro e più in basso. */
const GIUNTO = { dx: 0.09, dy: 0.13 }
/** Lunghezza dell'asse di sterzo dal giunto all'attacco superiore, m. */
const ASSE = 0.6
const ARANCIO = 0xff7a1a, AZZURRO = 0x38c6f4, BIANCO = 0xf2f4f6

export type Angolo = 'convergenza' | 'campanatura' | 'incidenza' | 'nessuno'

export interface Assetto {
  /** Convergenza totale, gradi veri: positiva = convergente (i davanti delle ruote si avvicinano). */
  conv: number
  /** Campanatura, gradi veri: negativa = la sommità della ruota rientra. */
  camp: number
  /** Incidenza, gradi veri: positiva = l'asse di sterzo è inclinato all'indietro. */
  inc: number
  /** Quante volte convergenza e campanatura sono ingrandite nel disegno. */
  guadagno: number
  /** Quale angolo mostrano linee e scritte. */
  mostra: Angolo
  /** Testo dello stato (es. CONVERGENTE) scritto in scena. */
  stato: string
}

/** Cilindro tra due punti. */
function asta(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 14) {
  const d = b.clone().sub(a), l = d.length()
  const g = new THREE.CylinderGeometry(r, r, l, seg)
  g.translate(0, l / 2, 0)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
  g.translate(a.x, a.y, a.z)
  return g
}

/** Scritta in scena, sempre leggibile. */
function scritta(testo: string, colore: number, altezza = 0.06) {
  const cv = document.createElement('canvas')
  cv.width = 640; cv.height = 80
  const c = cv.getContext('2d')!
  c.font = '800 44px system-ui, -apple-system, "Segoe UI", sans-serif'
  const w = Math.min(620, c.measureText(testo).width + 36)
  c.fillStyle = 'rgba(10, 13, 17, 0.78)'
  c.beginPath(); c.roundRect?.(320 - w / 2, 8, w, 64, 12); c.fill()
  c.fillStyle = '#' + colore.toString(16).padStart(6, '0')
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillText(testo, 320, 42, 600)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }))
  // sul telefono le scritte in scena sarebbero troppo piccole
  const k = window.innerWidth < 700 ? 1.6 : 1
  s.scale.set(altezza * 8 * k, altezza * k, 1)
  s.renderOrder = 12
  s.userData.noPick = true
  return s
}

interface Lato {
  s: number
  /** Gruppo che ruota con il montante: origine sul giunto sferico del braccio. */
  g: THREE.Group
  giro: THREE.Group
  /** Punti fissi alla scocca e al telaietto. */
  perni: [THREE.Vector3, THREE.Vector3]
  cremagliera: THREE.Vector3
}

/**
 * Avantreno con sospensione a montante telescopico: telaietto, bracci, gruppi molla-ammortizzatore,
 * montanti con mozzo e freno, scatola dello sterzo con i tiranti e due ruote. Davanti è −z.
 * Gli angoli si applicano al montante; bracci, ammortizzatori e tiranti si ridisegnano tra i loro attacchi.
 */
export class AssettoModel extends MachineModel {
  private lati: Lato[] = []
  private ammo: THREE.Group
  private bracci: THREE.Group
  private tiranti: THREE.Group
  private segni = new THREE.Group()
  private strada = new THREE.Group()
  private stato!: Assetto

  constructor(section: Section) {
    super(section)
    const T = SPEC.carreggiata

    // telaietto, longheroni e duomi
    const tel = this.piece('telaio', [0, -0.05, 0.55])
    this.mesh(tel, new RoundedBoxGeometry(0.86, 0.07, 0.34, 3, 0.02).translate(0, 0.2, 0.02), LOOK.paint)
    for (const s of [-1, 1]) {
      this.mesh(tel, new RoundedBoxGeometry(0.07, 0.1, 1.5, 3, 0.02).translate(s * 0.4, 0.4, 0.55), LOOK.paint)
      this.mesh(tel, box(0.07, 0.2, 0.07, s * 0.4, 0.3, 0.02), LOOK.paint)
    }
    this.mesh(tel, new RoundedBoxGeometry(0.87, 0.08, 0.07, 3, 0.02).translate(0, 0.4, 1.26), LOOK.paint)

    // scatola dello sterzo: cremagliera, soffietti e piantone
    const st = this.piece('sterzo', [0, 0.18, 0.5])
    this.mesh(st, cylX(0.028, -0.3, 0.3, 24).translate(0, 0.29, 0.15), LOOK.alu)
    for (const s of [-1, 1]) this.mesh(st, cylX(0.034, 0.3, 0.37, 20).scale(s, 1, 1).translate(0, 0.29, 0.15), LOOK.rubber)
    this.mesh(st, cylX(0.04, -0.09, 0.01, 20).translate(-0.12, 0.3, 0.15), LOOK.alu)
    this.mesh(st, asta(V(-0.08, 0.31, 0.16), V(-0.2, 0.62, 0.62), 0.012), LOOK.steel)

    this.ammo = this.piece('ammortizzatore', [0, 0.38, 0])
    this.bracci = this.piece('braccio', [0, -0.12, -0.3])
    this.tiranti = this.piece('tirante', [0, 0.06, 0.34])

    const pezzi = wheelMeshes(RUOTA)
    for (const s of [-1, 1]) {
      const g = new THREE.Group()
      g.rotation.order = 'ZYX'
      this.root.add(g)
      // tutto ciò che sta nel gruppo è espresso rispetto al giunto sferico
      const cx = s * GIUNTO.dx, cy = GIUNTO.dy
      const mz = this.piece('mozzo', [s * 0.16, 0, 0], g)
      this.mesh(mz, new RoundedBoxGeometry(0.05, 0.3, 0.07, 2, 0.012).translate(s * -0.01, 0.13, 0), LOOK.dark)
      this.mesh(mz, new THREE.SphereGeometry(0.028, 16, 12), LOOK.steel)
      this.mesh(mz, cylX(0.05, Math.min(0, cx * 0.85), Math.max(0, cx * 0.85), 24).translate(0, cy, 0), LOOK.steel)
      this.mesh(mz, cylX(0.142, -0.012, 0.012, 48).translate(cx * 0.55, cy, 0), LOOK.steel)
      this.mesh(mz, cylX(0.075, -0.02, 0.02, 32).translate(cx * 0.62, cy, 0), LOOK.dark)
      this.mesh(mz, new RoundedBoxGeometry(0.07, 0.13, 0.07, 2, 0.015).translate(cx * 0.55, cy + 0.02, 0.125), LOOK.accent)
      // leva dello sterzo, dietro l'asse: lì si attacca il tirante
      this.mesh(mz, new RoundedBoxGeometry(0.03, 0.03, SPEC.levaSterzo, 2, 0.008).translate(s * -0.01, 0.1, SPEC.levaSterzo / 2), LOOK.dark)
      const giro = new THREE.Group()
      giro.position.set(cx, cy, 0)
      if (s < 0) giro.rotation.y = Math.PI
      g.add(giro)
      const ce = this.piece('cerchio', [0.34, 0, 0], giro)
      for (const r of pezzi.rim) this.mesh(ce, r.geo, LOOK[r.look])
      const pn = this.piece('pneumatico', [0.58, 0, 0], giro)
      this.mesh(pn, pezzi.tire, LOOK.rubber)
      this.lati.push({ s, g, giro, perni: [V(s * 0.38, 0.2, -0.13), V(s * 0.38, 0.2, 0.17)], cremagliera: V(s * 0.37, 0.29, 0.15) })
    }
    void T

    // strada che scorre sotto le ruote, solo «in marcia»
    const grigio = new THREE.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.55, depthWrite: false })
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(box(0.05, 0.002, 0.34, 0, 0.004, 0), grigio)
      m.userData.noPick = true
      this.strada.add(m)
    }
    this.strada.visible = false
    this.root.add(this.strada, this.segni)
    this.applica({ conv: 0.1, camp: -0.5, inc: 5, guadagno: 8, mostra: 'convergenza', stato: '' })
  }

  /** Angoli disegnati (ingranditi) di una ruota: convergenza e campanatura in radianti. */
  private disegno(a: Assetto) {
    return { toe: rad((a.conv / 2) * a.guadagno), camp: rad(a.camp * a.guadagno), inc: rad(a.inc) }
  }

  /** Mette l'avantreno nella geometria data e ridisegna aste e riferimenti. */
  applica(a: Assetto) {
    this.stato = { ...a }
    const d = this.disegno(a)
    this.clear(this.ammo); this.clear(this.bracci); this.clear(this.tiranti)
    const T = SPEC.carreggiata
    for (const L of this.lati) {
      const { s, g } = L
      // toe attorno all'asse di sterzo, campanatura attorno all'asse longitudinale, incidenza di lato
      g.rotation.set(d.inc, s * d.toe, -s * d.camp)
      // il pneumatico resta appoggiato a terra anche da inclinato
      const basso = RT * Math.cos(d.camp) + (WT / 2) * Math.sin(Math.abs(d.camp)) * 0.55
      const centro = V(s * GIUNTO.dx, GIUNTO.dy, 0).applyEuler(g.rotation)
      g.position.set(s * (T / 2 - GIUNTO.dx), basso - centro.y, 0)
      g.updateMatrixWorld(true)
      const B = g.position.clone()
      // attacco superiore: in dentro per l'inclinazione trasversale, spostato da campanatura e incidenza
      const alto = B.clone().add(V(s * (-Math.tan(rad(SPEC.kpi)) + Math.tan(d.camp)), 1, Math.tan(d.inc)).normalize().multiplyScalar(ASSE))
      const K = g.localToWorld(V(s * -0.01, 0.27, 0)).sub(this.root.getWorldPosition(V(0, 0, 0)))
      const sede = K.clone().lerp(alto, 0.42)
      this.mesh(this.ammo, asta(K, sede, 0.03, 20), LOOK.dark)
      this.mesh(this.ammo, asta(sede, alto, 0.011), LOOK.steel)
      this.mesh(this.ammo, asta(sede.clone().lerp(K, 0.03), sede, 0.062, 24), LOOK.dark)
      this.mesh(this.ammo, spring(sede, alto.clone().lerp(sede, 0.06), 0.052, 5.5, 0.0075), LOOK.accent)
      this.mesh(this.ammo, asta(alto.clone().lerp(sede, 0.06), alto, 0.066, 24), LOOK.dark)
      this.mesh(this.ammo, new RoundedBoxGeometry(0.2, 0.014, 0.2, 2, 0.006).translate(alto.x, alto.y + 0.004, alto.z), LOOK.paint)
      for (const p of L.perni) {
        this.mesh(this.bracci, asta(p, B, 0.018, 16), LOOK.dark)
        this.mesh(this.bracci, new THREE.SphereGeometry(0.03, 14, 10).translate(p.x, p.y, p.z), LOOK.rubber)
      }
      this.mesh(this.bracci, asta(L.perni[0], L.perni[1], 0.016, 14), LOOK.dark)
      const S = g.localToWorld(V(s * -0.01, 0.1, SPEC.levaSterzo)).sub(this.root.getWorldPosition(V(0, 0, 0)))
      const R = L.cremagliera
      this.mesh(this.tiranti, asta(R, R.clone().lerp(S, 0.62), 0.008), LOOK.steel)
      this.mesh(this.tiranti, asta(R.clone().lerp(S, 0.6), S, 0.012, 6), LOOK.dark)
      this.mesh(this.tiranti, new THREE.SphereGeometry(0.02, 14, 10).translate(S.x, S.y, S.z), LOOK.steel)
    }
    this.riferimenti(a)
    this.explode(this.explodeT)
  }

  // ---------- linee e scritte ----------

  private linea(a: THREE.Vector3, b: THREE.Vector3, colore: number, tratteggio = false, r = 0.006) {
    const m = new THREE.MeshBasicMaterial({ color: colore, depthTest: false, transparent: true, toneMapped: false })
    const add = (p: THREE.Vector3, q: THREE.Vector3) => {
      const mesh = new THREE.Mesh(asta(p, q, r, 8), m)
      mesh.renderOrder = 11; mesh.userData.noPick = true
      this.segni.add(mesh)
    }
    if (!tratteggio) return add(a, b)
    const n = Math.max(2, Math.round(a.distanceTo(b) / 0.085))
    for (let i = 0; i < n; i++) add(a.clone().lerp(b, i / n), a.clone().lerp(b, (i + 0.55) / n))
  }
  private punta(p: THREE.Vector3, dir: THREE.Vector3, colore: number) {
    const g = new THREE.ConeGeometry(0.022, 0.07, 12)
    g.translate(0, 0.035, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()))
    g.translate(p.x, p.y, p.z)
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colore, depthTest: false, transparent: true, toneMapped: false }))
    mesh.renderOrder = 11; mesh.userData.noPick = true
    this.segni.add(mesh)
  }
  private testo(t: string, colore: number, p: THREE.Vector3, h = 0.06) {
    const s = scritta(t, colore, h)
    s.position.copy(p)
    this.segni.add(s)
  }

  private riferimenti(a: Assetto) {
    for (const c of [...this.segni.children]) {
      this.segni.remove(c)
      const m = c as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.SpriteMaterial | THREE.MeshBasicMaterial
      mat.map?.dispose(); mat.dispose()
    }
    const d = this.disegno(a), T = SPEC.carreggiata
    if (a.mostra === 'convergenza') {
      const y = RT * 2 + 0.06
      for (const s of [-1, 1]) {
        const c = V(s * T / 2, y, 0), dir = V(-s * Math.sin(d.toe), 0, -Math.cos(d.toe))
        this.linea(c.clone().addScaledVector(V(0, 0, 1), 0.4), c.clone().addScaledVector(V(0, 0, -1), 0.85), AZZURRO, true)
        this.linea(c.clone().addScaledVector(dir, -0.4), c.clone().addScaledVector(dir, 0.85), ARANCIO)
        this.punta(c.clone().addScaledVector(dir, 0.85), dir, ARANCIO)
        this.punta(c.clone().addScaledVector(V(0, 0, -1), 0.85), V(0, 0, -1), AZZURRO)
      }
      this.testo('AVANTI ↑', BIANCO, V(0, y, -0.86), 0.055)
      this.testo('DIREZIONE DELLA RUOTA', ARANCIO, V(-0.3, y, -0.7), 0.045)
      this.testo('DIREZIONE DI MARCIA', AZZURRO, V(0.3, y, -0.7), 0.045)
    } else if (a.mostra === 'campanatura') {
      const z = -0.36
      for (const s of [-1, 1]) {
        const p = V(s * T / 2, 0, z), su = V(s * Math.sin(d.camp), Math.cos(d.camp), 0)
        this.linea(p, p.clone().add(V(0, 0.95, 0)), AZZURRO, true)
        this.linea(p, p.clone().addScaledVector(su, 0.95), ARANCIO)
        // spalla che lavora di più: striscia a terra sotto il bordo caricato
        if (Math.abs(a.camp) > 0.9) {
          const lato = a.camp < 0 ? -s : s
          this.linea(V(s * T / 2 + lato * WT * 0.36, 0.012, -0.11), V(s * T / 2 + lato * WT * 0.36, 0.012, 0.11), ARANCIO, false, 0.016)
        }
      }
      this.testo('VERTICALE', AZZURRO, V(-0.42, 0.98, z), 0.045)
      this.testo('PIANO DELLA RUOTA', ARANCIO, V(0.36, 0.98, z), 0.045)
    } else if (a.mostra === 'incidenza') {
      for (const L of this.lati) {
        const s = L.s, x = s * (T / 2 + WT / 2 + 0.03)
        const dir = V(0, 1, Math.tan(d.inc)).normalize()
        // l'asse di sterzo passa per il centro ruota e arriva a terra davanti all'impronta
        const terra = V(x, 0, -RT * Math.tan(d.inc)), cima = terra.clone().addScaledVector(dir, 1.0)
        this.linea(terra, cima, ARANCIO)
        this.linea(V(x, 0, 0), V(x, 0.98, 0), AZZURRO, true)
        this.linea(terra.clone().setY(0.012), V(x, 0.012, 0), BIANCO, false, 0.009)
        this.punta(terra.clone().setY(0.012).add(V(0, 0, 0.07)), V(0, 0, -1), BIANCO)
        if (s < 0) {
          this.testo('ASSE DI STERZO', ARANCIO, cima.clone().add(V(0, 0.07, 0.1)), 0.05)
          this.testo('VERTICALE', AZZURRO, V(x, 1.06, -0.2), 0.045)
          this.testo('BRACCIO A TERRA', BIANCO, V(x, -0.07, -0.02), 0.045)
          this.testo('← AVANTI', BIANCO, V(x, 0.2, -0.62), 0.045)
        }
      }
    }
    if (a.stato && a.mostra !== 'nessuno') {
      const p = a.mostra === 'convergenza' ? V(0, RT * 2 + 0.06, -0.42) : a.mostra === 'campanatura' ? V(0, 0.86, -0.36) : V(-(T / 2 + WT / 2 + 0.03), 0.62, 0.52)
      this.testo(a.stato, ARANCIO, p, a.mostra === 'incidenza' ? 0.06 : 0.085)
    }
  }

  /** Ruote in marcia: girano e la strada scorre sotto. */
  marcia(on: boolean, dt: number, t: number) {
    this.strada.visible = on
    if (!on) return false
    const v = 1.6
    for (const L of this.lati) L.giro.rotation.x += (L.s < 0 ? 1 : -1) * (v / RT) * dt
    this.strada.children.forEach((m, i) => { m.position.z = ((i * 0.62 + t * v) % 5.58) - 2.2 })
    return true
  }

  protected afterExplode(t: number) {
    this.segni.visible = t < 0.02
  }
  get assetto() { return this.stato }
}
