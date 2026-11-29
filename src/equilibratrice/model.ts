import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Section } from '../core/section'
import { MachineModel, LOOK } from '../core/model'
import { wheelMeshes, rimSection, tireShell } from '../core/wheel'
import type { Solid } from '../core/interference'
import { revolveX, cylX, tubeX, box, beltPath, ribbon, spring, hex, RX } from '../core/geo'
import { LAYOUT, WheelSpec, wheelGeometry, Weight } from './physics'

/** Altezza dell'asse dell'albero da terra, m. */
export const AXIS_Y = 0.78
/** Cerniera del carter rispetto all'asse dell'albero (y, z). */
const GUARD_PIVOT = [-0.03, -0.43] as const

interface Cable { curve: THREE.CatmullRomCurve3; dots: THREE.Mesh[]; kind: 'sensore' | 'encoder' | 'display' }

/** Cerchio in acciaio stampato e verniciato. */
const ACCIAIO = { c: 0x3a3f47, m: 0.35, r: 0.5, h: 0xd9482b }

export class BalancerModel extends MachineModel {
  /** Gruppo fisso centrato sull'asse dell'albero. */
  readonly axis = new THREE.Group()
  /** Tutto ciò che gira con la ruota (rotazione attorno a X). */
  readonly rotor = new THREE.Group()
  readonly wheel = new THREE.Group()
  readonly guard = new THREE.Group()
  readonly calSlide = new THREE.Group()
  /** Tasto di posizione sulla console e peso che l'operatore tiene in mano. */
  readonly tasto = new THREE.Object3D()
  pesoMano!: THREE.Mesh
  /** Punto di presa sul carter (segue il carter). */
  readonly maniglia = new THREE.Object3D()
  readonly screen: THREE.Mesh
  readonly piezo: THREE.MeshStandardMaterial[] = []
  readonly beltMap: THREE.CanvasTexture
  readonly cables: Cable[] = []
  readonly arrows: THREE.ArrowHelper[] = []
  private tireG!: THREE.Group
  private rimG!: THREE.Group
  private weightG!: THREE.Group
  private cablesG = new THREE.Group()
  private calStem!: THREE.Mesh
  private calTip!: THREE.Mesh
  private spec!: WheelSpec

  constructor(section: Section, screenTex: THREE.Texture) {
    super(section)
    this.axis.position.y = AXIS_Y
    this.root.add(this.axis)
    this.axis.add(this.rotor, this.guard)
    this.rotor.add(this.wheel)

    this.cabinet()
    this.frame()
    this.screen = this.console(screenTex)
    this.tray()
    this.shaftGroup()
    this.beltMap = this.drive()
    this.brake()
    this.electronics()
    this.gauge()
    this.laserG.userData.noPick = true
    this.root.add(this.laserG)
    this.cover()
    this.wheelParts()
  }

  // ---------- mobile ----------

  private cabinet() {
    const t = 0.012, y0 = 0.11, y1 = 0.97, yc = (y0 + y1) / 2, H = y1 - y0
    const base = this.piece('mobile', [0, 0, 0])
    this.mesh(base, new RoundedBoxGeometry(0.64, 0.03, 0.62, 2, 0.008).translate(-0.31, 0.095, 0), LOOK.paint)
    // Piastra di base appoggiata al pavimento e fissata con quattro tasselli: niente piedini.
    this.mesh(base, new RoundedBoxGeometry(0.78, 0.012, 0.72, 2, 0.004).translate(-0.31, 0.006, 0), LOOK.dark)
    for (const [x, z] of [[-0.665, 0.325], [0.045, 0.325], [-0.665, -0.325], [0.045, -0.325]]) {
      this.mesh(base, new THREE.CylinderGeometry(0.016, 0.016, 0.003, 20).translate(x, 0.0135, z), LOOK.steel)
      this.mesh(base, new THREE.CylinderGeometry(0.011, 0.011, 0.009, 6).translate(x, 0.0195, z), LOOK.steel)
      this.mesh(base, new THREE.CylinderGeometry(0.005, 0.005, 0.012, 10).translate(x, 0.028, z), LOOK.steel)
    }
    // zoccolo: il mobile scende fino alla piastra; davanti resta la feritoia della leva del pedale
    const zy = (0.012 + 0.11) / 2, zh = 0.11 - 0.012, px = -0.4275
    this.mesh(base, box(0.012, zh, 0.6, -0.614, zy, 0), LOOK.paint)
    this.mesh(base, box(0.012, zh, 0.6, -0.006, zy, 0), LOOK.paint)
    this.mesh(base, box(0.596, zh, 0.012, -0.31, zy, -0.294), LOOK.paint)
    this.mesh(base, box(px - 0.03 + 0.608, zh, 0.012, (px - 0.03 - 0.608) / 2, zy, 0.294), LOOK.paint)
    this.mesh(base, box(-0.012 - (px + 0.03), zh, 0.012, (px + 0.03 - 0.012) / 2, zy, 0.294), LOOK.paint)
    this.mesh(base, box(0.06, 0.02, 0.012, px, 0.1, 0.294), LOOK.paint)
    // Portaconi sul fianco sinistro: tre coni di serie (il quarto, 50–78, è montato sull'albero)
    // e il corredo per furgoni, distanziale e cono grande.
    const acc = this.piece('accessori', [-0.5, 0, 0])
    const cone = (d0: number, d1: number, y: number, z: number, x = -0.655) => {
      const r0 = d0 / 2000, r1 = d1 / 2000, len = 0.03 + (r1 - r0) * 1.3
      this.mesh(acc, cylX(0.012, -0.76, -0.62, 20).translate(0, y, z), LOOK.steel)
      this.mesh(acc, revolveX([[0.0203, x - len], [r0, x - len], [r1, x - 0.012], [r1, x], [0.0203, x]], 48).translate(0, y - 0.008, z), LOOK.dark)
    }
    cone(42, 65, 0.76, -0.17)
    cone(70, 108, 0.76, 0.14)
    cone(85, 140, 0.53, -0.14)
    // furgoni: cono 190–223 mm e distanziale a tazza che allontana la ruota dalla flangia
    cone(190, 223, 0.3, 0.06, -0.69)
    this.mesh(acc, revolveX([[0.0203, -0.66], [0.125, -0.66], [0.125, -0.625], [0.11, -0.625], [0.11, -0.648], [0.0203, -0.648]], 64).translate(0, 0.292, 0.06), LOOK.alu)

    const left = this.piece('mobile', [-0.45, 0, 0])
    this.mesh(left, box(t, H, 0.6, -0.62 + t / 2, yc, 0), LOOK.paint)

    // Fianco destro con i fori per l'albero e per l'asta del calibro.
    const right = this.piece('mobile', [0.16, 0, 0])
    const s = new THREE.Shape()
    s.moveTo(-0.3, y0); s.lineTo(0.3, y0); s.lineTo(0.3, y1); s.lineTo(-0.3, y1); s.closePath()
    const hole = (u: number, v: number, r: number) => { const p = new THREE.Path(); p.absarc(u, v, r, 0, Math.PI * 2, true); s.holes.push(p) }
    hole(0, AXIS_Y, 0.058)
    hole(0, 0.62, 0.014)
    const rg = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 32 })
    rg.rotateY(Math.PI / 2).translate(-t, 0, 0)
    this.mesh(right, rg, LOOK.paint)

    const front = this.piece('mobile', [0, 0, 0.45])
    this.mesh(front, box(0.62 - 2 * t, H, t, -0.31, yc, 0.3 - t / 2), LOOK.paint)
    this.mesh(front, box(0.5, 0.035, 0.006, -0.31, 0.86, 0.302), LOOK.accent)
    this.mesh(front, box(0.5, 0.008, 0.006, -0.31, 0.83, 0.302), LOOK.accent)

    const back = this.piece('mobile', [0, 0, -0.45])
    this.mesh(back, box(0.62 - 2 * t, H, t, -0.31, yc, -0.3 + t / 2), LOOK.paint)

    const top = this.piece('mobile', [0, 0.42, 0])
    this.mesh(top, new RoundedBoxGeometry(0.64, 0.024, 0.62, 2, 0.008).translate(-0.31, y1 + 0.012, 0), LOOK.paint)

  }

  /**
   * Telaio interno: piedistallo saldato con la basetta orizzontale rigida e la parete
   * rigida da cui partono le viti che serrano i sensori (schema del brevetto
   * IT MO2012A000324: basetta 15, parete 23).
   */
  private frame() {
    const g = this.piece('telaio', [0, 0, 0])
    // piedistallo: lamiera posteriore, lamiera di destra e montante davanti a sinistra
    this.mesh(g, box(0.38, 0.438, 0.008, -0.21, 0.329, -0.165), LOOK.dark)
    this.mesh(g, box(0.008, 0.438, 0.29, -0.034, 0.329, -0.02), LOOK.dark)
    this.mesh(g, box(0.04, 0.438, 0.04, -0.38, 0.329, 0.125), LOOK.dark)
    // basetta
    this.mesh(g, box(0.38, 0.012, 0.3, -0.21, 0.554, -0.02), LOOK.dark)
    // parete rigida con due nervature
    this.mesh(g, box(0.28, 0.27, 0.014, -0.2, 0.695, -0.118), LOOK.dark)
    for (const x of [-0.335, -0.065]) this.mesh(g, box(0.008, 0.2, 0.04, x, 0.66, -0.145), LOOK.dark)

    // Struttura flessibile a U: una piastra sulla basetta e due piastre verticali, parallele
    // all'albero, imbullonate alle facce piane del corpo tubolare. Portano il peso e cedono
    // di lato quel tanto che basta a caricare i sensori.
    const u = this.piece('struttura', [0, -0.05, 0.3])
    this.mesh(u, box(0.26, 0.006, 0.098, -0.2, 0.563, 0), LOOK.steel)
    const top = AXIS_Y + 0.036, hh = top - 0.566
    for (const z of [-0.046, 0.046]) {
      this.mesh(u, box(0.26, hh, 0.006, -0.2, 0.566 + hh / 2, z), LOOK.steel)
      for (const x of [-0.25, -0.15])
        for (const dy of [-0.022, 0.022]) this.mesh(u, hex(0.007, 0.006, 'z', x, AXIS_Y + dy, z + Math.sign(z) * 0.006), LOOK.dark)
    }
    for (const x of [-0.31, -0.09]) for (const z of [-0.025, 0.025]) this.mesh(u, hex(0.008, 0.006, 'y', x, 0.569, z), LOOK.dark)

    // Sensori piezoelettrici A e B: sul piano orizzontale dell'asse, tra la piastra posteriore
    // e le viti della parete rigida. Pila come nel brevetto US 4,480,472: cristallo tra due
    // dischi conduttori, disco di spinta, sfera d'acciaio e vite di precarico con controdado.
    const sg = this.piece('sensori', [0, 0.16, -0.2], this.axis)
    for (const x of [LAYOUT.sensorA, LAYOUT.sensorB]) {
      const disc = (z0: number, z1: number, r: number) => new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), 28).rotateX(Math.PI / 2).translate(x, 0, (z0 + z1) / 2)
      this.mesh(sg, disc(-0.049, -0.052, 0.013), LOOK.brass)
      const cer = new THREE.Mesh(disc(-0.052, -0.058, 0.012), this.custom('sensori',
        new THREE.MeshStandardMaterial({ color: LOOK.ceramic.c, roughness: 0.4, emissive: 0x29d3ff, emissiveIntensity: 0 }), LOOK.ceramic.h, true))
      this.piezo.push(cer.material as THREE.MeshStandardMaterial)
      sg.add(cer)
      this.mesh(sg, disc(-0.058, -0.061, 0.013), LOOK.brass)
      this.mesh(sg, disc(-0.061, -0.069, 0.014), LOOK.steel)
      this.mesh(sg, new THREE.SphereGeometry(0.005, 16, 12).translate(x, 0, -0.0735), LOOK.steel)
      this.mesh(sg, disc(-0.077, -0.15, 0.006), LOOK.steel)
      this.mesh(sg, hex(0.011, 0.007, 'z', x, 0, -0.1075), LOOK.dark)
      this.mesh(sg, hex(0.011, 0.008, 'z', x, 0, -0.154), LOOK.dark)
    }
  }

  private console(tex: THREE.Texture) {
    const g = this.piece('console', [0, 0.72, -0.05])
    this.mesh(g, box(0.08, 0.1, 0.06, -0.31, 1.03, -0.24), LOOK.paint)
    const head = new THREE.Group()
    head.position.set(-0.31, 1.2, -0.22)
    head.rotation.x = -0.38
    g.add(head)
    head.userData.part = 'console'
    this.mesh(head, new RoundedBoxGeometry(0.54, 0.34, 0.07, 3, 0.02), LOOK.paint)
    this.mesh(head, box(0.47, 0.255, 0.004, 0, 0.025, 0.036), LOOK.chip)
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.2414), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
    scr.position.set(0, 0.025, 0.0385)
    scr.userData.part = 'console'
    head.add(scr)
    for (let i = 0; i < 5; i++) {
      const b = this.mesh(head, new THREE.CylinderGeometry(0.012, 0.012, 0.008, 20).rotateX(Math.PI / 2), i === 2 ? LOOK.accent : LOOK.grey)
      b.position.set(-0.16 + i * 0.08, -0.135, 0.037)
    }
    this.tasto.position.set(0, -0.135, 0.05)
    head.add(this.tasto)
    // il peso preso dalla vaschetta, finché non è agganciato al cerchio
    this.pesoMano = this.mesh(this.root, new RoundedBoxGeometry(0.05, 0.014, 0.016, 2, 0.003), LOOK.lead)
    this.pesoMano.userData.noPick = true
    this.pesoMano.visible = false
    return scr
  }

  private tray() {
    const g = this.piece('vaschetta', [0, 0.56, 0.18])
    const y = 0.985, x0 = -0.6, x1 = -0.02, z0 = 0.02, z1 = 0.28
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0
    this.mesh(g, box(w, 0.006, d, cx, y + 0.003, cz), LOOK.plastic)
    this.mesh(g, box(w, 0.035, 0.006, cx, y + 0.0175, z0), LOOK.plastic)
    this.mesh(g, box(w, 0.035, 0.006, cx, y + 0.0175, z1), LOOK.plastic)
    this.mesh(g, box(0.006, 0.035, d, x0, y + 0.0175, cz), LOOK.plastic)
    this.mesh(g, box(0.006, 0.035, d, x1, y + 0.0175, cz), LOOK.plastic)
    const n = 6
    for (let i = 1; i < n; i++) this.mesh(g, box(0.004, 0.03, d * 0.55, x0 + (w * i) / n, y + 0.015, z0 + d * 0.275), LOOK.plastic)
    this.mesh(g, box(w, 0.03, 0.004, cx, y + 0.015, z0 + d * 0.55), LOOK.plastic)
    for (let i = 0; i < n; i++) {
      const len = 0.016 + i * 0.008
      for (let k = 0; k < 3; k++) this.mesh(g, box(len, 0.008, 0.012, x0 + (w * (i + 0.5)) / n, y + 0.01 + k * 0.009, z0 + 0.04 + k * 0.025), LOOK.lead)
    }
    // pinza-martello
    this.mesh(g, box(0.16, 0.012, 0.02, cx - 0.05, y + 0.012, z0 + d * 0.78), LOOK.accent)
    this.mesh(g, box(0.02, 0.03, 0.05, cx + 0.04, y + 0.016, z0 + d * 0.78), LOOK.dark)
  }

  // ---------- gruppo albero ----------

  private shaftGroup() {
    // Albero da 40 mm; in punta il terminale filettato, tenuto da una vite assiale M10.
    const sh = this.piece('albero', [0.22, 0, 0], this.rotor)
    const p: RX[] = [[0, -0.5], [0.018, -0.5], [0.02, -0.497], [0.02, 0.222], [0.0183, 0.224]]
    let up = false
    for (let x = 0.2265; x < 0.495; x += 0.0015) { p.push([up ? 0.02 : 0.0183, x]); up = !up }
    p.push([0.0183, 0.497], [0.016, 0.5], [0, 0.5])
    this.mesh(sh, revolveX(p, 40), LOOK.steel)
    this.mesh(sh, cylX(0.008, 0.5, 0.508, 24), LOOK.dark)

    const fl = this.piece('flangia', [0.08, 0, 0], this.rotor)
    this.mesh(fl, revolveX([[0.0201, 0.13], [0.05, 0.13], [0.05, 0.188], [0.094, 0.19], [0.096, 0.2], [0.096, 0.212], [0.062, 0.214], [0.06, 0.22], [0.0201, 0.22]], 64), LOOK.steel)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      this.mesh(fl, cylX(0.006, 0.212, 0.218, 6).translate(0, Math.cos(a) * 0.08, Math.sin(a) * 0.08), LOOK.dark)
    }

    const cn = this.piece('cono', [0.75, 0, 0], this.rotor)
    this.mesh(cn, revolveX([[0.0203, 0.222], [0.025, 0.222], [0.039, 0.25], [0.039, 0.266], [0.0203, 0.266]], 48), LOOK.steel)

    const nt = this.piece('ghiera', [0.88, 0, 0], this.rotor)
    this.mesh(nt, revolveX([[0.0203, 0.266], [0.05, 0.266], [0.053, 0.272], [0.053, 0.29], [0.046, 0.295], [0.046, 0.31], [0.0203, 0.31]], 48), LOOK.dark)
    for (const s of [1, -1]) this.mesh(nt, new THREE.CylinderGeometry(0.011, 0.013, 0.1, 16).translate(0, s * 0.095, 0).translate(0.285, 0, 0), LOOK.accent)

    // Gruppo di appoggio: corpo tubolare a sezione quadra con le due sedi circolari dei cuscinetti.
    const hs = this.piece('cannotto', [0, 0.3, 0], this.axis)
    const sq = new THREE.Shape()
    const q = 0.043
    sq.moveTo(-q, -q); sq.lineTo(q, -q); sq.lineTo(q, q); sq.lineTo(-q, q); sq.closePath()
    const bore = new THREE.Path(); bore.absarc(0, 0, 0.033, 0, Math.PI * 2, true); sq.holes.push(bore)
    this.mesh(hs, new THREE.ExtrudeGeometry(sq, { depth: 0.29, bevelEnabled: false, curveSegments: 32 }).rotateY(Math.PI / 2).translate(-0.32, 0, 0), LOOK.dark)
    this.mesh(hs, revolveX([[0.0401, -0.36], [0.052, -0.36], [0.052, -0.32], [0.033, -0.32], [0.033, -0.34], [0.0401, -0.34]], 48), LOOK.dark)
    this.mesh(hs, revolveX([[0.033, -0.03], [0.05, -0.03], [0.05, 0.12], [0.0401, 0.12], [0.0401, 0.098], [0.033, 0.098]], 48), LOOK.dark)
    // cuscinetti a sfere 40 × 80 × 18, visibili in sezione
    for (const [a, b] of [[-0.359, -0.341], [0.1, 0.118]]) {
      this.mesh(hs, tubeX(0.0202, 0.026, a, b), LOOK.steel)
      this.mesh(hs, tubeX(0.034, 0.04, a, b), LOOK.steel)
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2
        this.mesh(hs, new THREE.SphereGeometry(0.0056, 12, 10).translate((a + b) / 2, Math.cos(ang) * 0.03, Math.sin(ang) * 0.03), LOOK.steel)
      }
    }

    // Encoder: disco con 48 feritoie più una feritoia di zero, letto da forcelle ottiche.
    const xe = -0.386
    const enc = this.piece('encoder', [-0.06, 0.2, 0], this.rotor)
    const es = new THREE.Shape()
    es.absarc(0, 0, 0.056, 0, Math.PI * 2, false)
    const hub = new THREE.Path(); hub.absarc(0, 0, 0.0201, 0, Math.PI * 2, true); es.holes.push(hub)
    const slot = (a0: number, a1: number, r0: number, r1: number) => {
      const h = new THREE.Path()
      h.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0)
      h.lineTo(Math.cos(a0) * r1, Math.sin(a0) * r1)
      h.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1)
      h.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0)
      h.closePath()
      es.holes.push(h)
    }
    for (let i = 0; i < 48; i++) slot((i / 48) * Math.PI * 2, (i / 48) * Math.PI * 2 + Math.PI / 48, 0.045, 0.052)
    slot(0, 0.14, 0.034, 0.041)
    const eg = new THREE.ExtrudeGeometry(es, { depth: 0.002, bevelEnabled: false, curveSegments: 48 })
    eg.rotateY(Math.PI / 2).translate(xe - 0.001, 0, 0)
    this.mesh(enc, eg, LOOK.dark)
    this.mesh(enc, tubeX(0.0201, 0.03, xe - 0.009, xe + 0.003), LOOK.steel)
    const fork = this.piece('encoder', [-0.06, 0.2, 0], this.axis)
    // due forcelle sulla corona (posizione e verso) e una sulla feritoia di zero
    for (const z of [-0.008, 0.008]) {
      this.mesh(fork, box(0.007, 0.024, 0.012, xe - 0.011, 0.05, z), LOOK.chip)
      this.mesh(fork, box(0.007, 0.024, 0.012, xe + 0.011, 0.05, z), LOOK.chip)
    }
    for (const dx of [-0.011, 0.011]) this.mesh(fork, box(0.007, 0.012, 0.036, xe + dx, 0, 0.048), LOOK.chip)
    this.mesh(fork, box(0.03, 0.012, 0.008, xe, 0, 0.068), LOOK.chip)
    this.mesh(fork, box(0.03, 0.012, 0.03, xe, 0.068, 0), LOOK.chip)
    this.mesh(fork, box(0.05, 0.004, 0.04, xe, 0.076, 0), LOOK.board)
  }

  private drive() {
    const xp = -0.47
    // puleggia poly-V sullo sbalzo dell'albero dal lato opposto alla ruota
    const pul = this.piece('cinghia', [-0.14, 0, 0], this.rotor)
    this.mesh(pul, revolveX([[0.0201, xp - 0.016], [0.081, xp - 0.016], [0.081, xp - 0.011], [0.0765, xp - 0.0095], [0.0765, xp + 0.0095], [0.081, xp + 0.011], [0.081, xp + 0.016], [0.035, xp + 0.016], [0.035, xp + 0.026], [0.0201, xp + 0.026]], 64), LOOK.alu)

    // Motore asincrono monofase con condensatore, fissato al basamento sotto la basetta.
    const my = 0.3, mz = 0.03
    const mot = this.piece('motore', [0, -0.02, 0.42])
    const body: RX[] = [[0, -0.44], [0.052, -0.44], [0.058, -0.435]]
    for (let x = -0.42; x < -0.23; x += 0.016) body.push([0.058, x], [0.067, x + 0.002], [0.067, x + 0.006], [0.058, x + 0.008])
    body.push([0.058, -0.205], [0.052, -0.2], [0, -0.2])
    // carcassa cava: statore in rame e rotore visibili in sezione
    this.mesh(mot, revolveX(body, 48).translate(0, my, mz), LOOK.paint)
    this.mesh(mot, tubeX(0.03, 0.05, -0.42, -0.22).translate(0, my, mz + 0.0001), LOOK.copper)
    this.mesh(mot, cylX(0.028, -0.42, -0.22).translate(0, my, mz), LOOK.steel)
    this.mesh(mot, cylX(0.008, -0.49, -0.44).translate(0, my, mz), LOOK.steel)
    this.mesh(mot, revolveX([[0.008, xp - 0.014], [0.03, xp - 0.014], [0.03, xp - 0.011], [0.0265, xp - 0.0095], [0.0265, xp + 0.0095], [0.03, xp + 0.011], [0.03, xp + 0.014], [0.008, xp + 0.014]], 40).translate(0, my, mz), LOOK.alu)
    // calotta della ventola, morsettiera, condensatore di marcia, piedi e piastra
    this.mesh(mot, revolveX([[0, -0.165], [0.05, -0.165], [0.062, -0.172], [0.062, -0.2], [0, -0.2]], 40).translate(0, my, mz), LOOK.plastic)
    this.mesh(mot, new RoundedBoxGeometry(0.075, 0.035, 0.07, 2, 0.005).translate(-0.33, my + 0.08, mz), LOOK.plastic)
    this.mesh(mot, cylX(0.019, -0.36, -0.28, 24).translate(0, my + 0.045, mz + 0.078), LOOK.ceramic)
    for (const x of [-0.4, -0.24]) this.mesh(mot, box(0.03, 0.115, 0.13, x, 0.1795, mz), LOOK.dark)
    this.mesh(mot, box(0.22, 0.012, 0.17, -0.32, 0.116, mz), LOOK.dark)

    // Cinghia piatta a costine (poly-V) con una trama che scorre: velocità = ω · raggio della puleggia.
    const cv = document.createElement('canvas')
    cv.width = 64; cv.height = 8
    const c = cv.getContext('2d')!
    c.fillStyle = '#1a1b1e'; c.fillRect(0, 0, 64, 8)
    c.fillStyle = '#34373d'; c.fillRect(0, 0, 8, 8)
    const map = new THREE.CanvasTexture(cv)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(70, 1)
    map.colorSpace = THREE.SRGBColorSpace
    const curve = beltPath(new THREE.Vector2(AXIS_Y, 0), 0.078, new THREE.Vector2(my, mz), 0.028, xp)
    const belt = this.piece('cinghia', [-0.14, 0, 0])
    const bm = this.custom('cinghia', new THREE.MeshStandardMaterial({ map, roughness: 0.85 }), LOOK.rubber.h)
    belt.add(new THREE.Mesh(ribbon(curve, 240, 0.017, 0.003), bm))
    belt.userData.length = curve.getLength()
    return map
  }

  /**
   * Freno a pedale: il pedale alza l'asta, l'asta alza la leva e il ceppo preme sul
   * tamburo calettato sull'albero. Una molla riporta tutto a riposo.
   */
  private brake() {
    const xb = -0.4275
    const drum = this.piece('freno', [-0.1, 0, 0], this.rotor)
    this.mesh(drum, tubeX(0.0201, 0.04, -0.44, -0.415, 48), LOOK.steel)
    const g = this.piece('freno', [-0.1, -0.1, 0.1])
    // staffa saldata alla basetta, perno, leva e ceppo con la guarnizione d'attrito
    this.mesh(g, box(0.05, 0.012, 0.03, -0.42, 0.554, -0.07), LOOK.dark)
    this.mesh(g, box(0.006, 0.19, 0.03, -0.442, 0.655, -0.07), LOOK.dark)
    this.mesh(g, cylX(0.005, -0.445, -0.418, 16).translate(0, AXIS_Y - 0.058, -0.07), LOOK.steel)
    this.mesh(g, box(0.012, 0.012, 0.2, xb, AXIS_Y - 0.058, 0.025), LOOK.dark)
    this.mesh(g, box(0.02, 0.008, 0.04, xb, AXIS_Y - 0.05, 0), LOOK.dark)
    this.mesh(g, box(0.02, 0.003, 0.04, xb, AXIS_Y - 0.0445, 0), LOOK.rubber)
    // asta zincata e molla di richiamo
    this.mesh(g, new THREE.CylinderGeometry(0.004, 0.004, 0.65, 12).translate(xb, 0.392, 0.115), LOOK.steel)
    this.mesh(g, spring(new THREE.Vector3(xb, 0.125, 0.115), new THREE.Vector3(xb, 0.215, 0.115), 0.009, 8, 0.0012), LOOK.steel)
    this.mesh(g, box(0.03, 0.004, 0.03, xb, 0.219, 0.115), LOOK.dark)

    const pedal = this.piece('pedale', [0, 0, 0.25])
    this.mesh(pedal, box(0.02, 0.012, 0.32, xb, 0.062, 0.265), LOOK.dark)
    this.mesh(pedal, new RoundedBoxGeometry(0.11, 0.018, 0.08, 2, 0.006).translate(xb, 0.074, 0.4), LOOK.dark)
    this.mesh(pedal, box(0.044, 0.03, 0.02, xb, 0.052, 0.25), LOOK.dark)
    this.mesh(pedal, cylX(0.005, xb - 0.026, xb + 0.026, 12).translate(0, 0.058, 0.25), LOOK.steel)
  }

  private electronics() {
    // Scheda elaboratore
    const g = this.piece('scheda', [0, 0.02, -0.32])
    const z = -0.284
    this.mesh(g, box(0.24, 0.16, 0.004, -0.33, 0.44, z), LOOK.board)
    for (const [x, y, w, h] of [[-0.38, 0.47, 0.04, 0.04], [-0.31, 0.47, 0.03, 0.02], [-0.27, 0.42, 0.05, 0.03], [-0.37, 0.4, 0.025, 0.015], [-0.32, 0.4, 0.02, 0.02]])
      this.mesh(g, box(w, h, 0.004, x, y, z + 0.004), LOOK.chip)
    for (let i = 0; i < 3; i++) this.mesh(g, new THREE.CylinderGeometry(0.007, 0.007, 0.02, 14).rotateX(Math.PI / 2).translate(-0.26 + i * 0.018, 0.49, z + 0.012), LOOK.dark)
    this.mesh(g, box(0.06, 0.012, 0.012, -0.33, 0.512, z + 0.008), LOOK.grey)

    // Parte di potenza: trasformatore, scheda con i due relè del motore, interruttore e pressacavo.
    // prototipo in studio: modulo che legge in sola lettura encoder, sensori e carter e li invia via radio
    const mo = this.piece('modulo', [0, 0.16, -0.36])
    this.mesh(mo, new RoundedBoxGeometry(0.1, 0.06, 0.022, 2, 0.005).translate(-0.33, 0.6, z + 0.012), LOOK.air)
    this.mesh(mo, box(0.03, 0.02, 0.004, -0.35, 0.6, z + 0.025), LOOK.chip)
    this.mesh(mo, new THREE.CylinderGeometry(0.003, 0.003, 0.06, 8).translate(-0.29, 0.655, z + 0.012), LOOK.dark)
    for (const dx of [-0.02, 0, 0.02]) this.mesh(mo, new THREE.CylinderGeometry(0.0025, 0.0025, 0.07, 6).translate(-0.33 + dx, 0.535, z + 0.008), LOOK.copper)
    const e = this.piece('elettrico', [-0.3, 0, -0.2])
    this.mesh(e, box(0.07, 0.058, 0.03, -0.53, 0.149, -0.22), LOOK.dark)
    this.mesh(e, box(0.044, 0.036, 0.052, -0.53, 0.149, -0.22), LOOK.copper)
    this.mesh(e, box(0.09, 0.004, 0.06, -0.53, 0.117, -0.22), LOOK.dark)
    this.mesh(e, box(0.1, 0.1, 0.004, -0.54, 0.42, z), LOOK.board)
    for (const y of [0.4, 0.44]) this.mesh(e, box(0.03, 0.024, 0.022, -0.555, y, z + 0.013), LOOK.air)
    this.mesh(e, box(0.022, 0.05, 0.014, -0.51, 0.42, z + 0.009), LOOK.grey)
    this.mesh(e, box(0.032, 0.024, 0.014, -0.55, 0.3, -0.307), LOOK.accent)
    this.mesh(e, new THREE.CylinderGeometry(0.011, 0.011, 0.03, 6).rotateX(Math.PI / 2).translate(-0.55, 0.22, -0.31), LOOK.plastic)

    // Cavi: sensori → scheda, encoder → scheda, scheda → display.
    this.root.add(this.cablesG)
    const cm = this.custom('scheda', new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6 }), 0x3a7bd5)
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    const A = LAYOUT.sensorA, B = LAYOUT.sensorB
    const paths: [THREE.Vector3[], Cable['kind']][] = [
      [[V(A, AXIS_Y + 0.012, -0.055), V(A + 0.01, AXIS_Y + 0.085, -0.085), V(A, AXIS_Y + 0.07, -0.16), V(-0.33, 0.62, -0.25), V(-0.34, 0.512, -0.275)], 'sensore'],
      [[V(B, AXIS_Y + 0.012, -0.055), V(B - 0.01, AXIS_Y + 0.085, -0.085), V(B - 0.02, AXIS_Y + 0.07, -0.16), V(-0.24, 0.62, -0.25), V(-0.32, 0.512, -0.275)], 'sensore'],
      [[V(-0.386, AXIS_Y + 0.078, 0), V(-0.4, AXIS_Y + 0.1, -0.12), V(-0.42, 0.62, -0.26), V(-0.35, 0.512, -0.275)], 'encoder'],
      [[V(-0.31, 0.515, -0.276), V(-0.3, 0.7, -0.27), V(-0.31, 0.92, -0.25), V(-0.31, 1.06, -0.24)], 'display'],
    ]
    const dotM = new THREE.MeshBasicMaterial({ color: 0x3fe0ff, toneMapped: false })
    const dotG = new THREE.SphereGeometry(0.0065, 10, 8)
    for (const [pts, kind] of paths) {
      const curve = new THREE.CatmullRomCurve3(pts)
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0035, 6), cm)
      m.userData.part = 'scheda'
      this.cablesG.add(m)
      const dots: THREE.Mesh[] = []
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Mesh(dotG, dotM)
        d.userData.noPick = true
        d.visible = false
        this.cablesG.add(d)
        dots.push(d)
      }
      this.cables.push({ curve, dots, kind })
    }
  }

  private gauge() {
    const g = this.piece('calibro', [0, -0.14, 0.26])
    g.add(this.calSlide)
    this.calSlide.userData.part = 'calibro'
    this.calSlide.userData.front = true
    this.mesh(this.calSlide, cylX(0.008, -0.36, 0.03).translate(0, 0.62, 0), LOOK.steel)
    // puntale: stelo che sale dall'asta fino alla sfera, regolato sulla misura del cerchio (buildWheel)
    this.calStem = this.mesh(this.calSlide, new THREE.CylinderGeometry(0.005, 0.004, 1, 12).translate(0.03, -0.5, 0), LOOK.steel)
    this.calStem.position.y = 0.62
    this.calTip = this.mesh(this.calSlide, new THREE.SphereGeometry(0.009, 14, 10).translate(0.03, 0, 0), LOOK.accent)
    // impugnatura vicino al puntale e tacche della scala lungo l'asta: è il pezzo che l'operatore tira a mano
    this.mesh(this.calSlide, cylX(0.014, -0.05, 0.012, 20).translate(0, 0.62, 0), LOOK.accent)
    for (let i = 0; i < 12; i++) this.mesh(this.calSlide, cylX(0.0088, -0.085 - i * 0.02, -0.0835 - i * 0.02, 14).translate(0, 0.62, 0), LOOK.chip)
    this.mesh(g, box(0.05, 0.03, 0.03, -0.36, 0.62, 0), LOOK.chip)
    this.mesh(g, tubeX(0.0085, 0.013, -0.3, -0.02).translate(0, 0.62, 0), LOOK.dark)
    // due potenziometri: uno per la distanza (scorrimento dell'asta), uno per il diametro (rotazione)
    this.mesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.014, 20).rotateX(Math.PI / 2).translate(-0.36, 0.62, 0.022), LOOK.air)
    this.mesh(g, new THREE.CylinderGeometry(0.006, 0.006, 0.006, 16).rotateX(Math.PI / 2).translate(-0.36, 0.62, 0.032), LOOK.steel)
    this.mesh(g, cylX(0.011, -0.399, -0.385, 20).translate(0, 0.62, 0), LOOK.air)
  }

  private cover() {
    // Il carter è un guscio centrato sull'albero, portato da un telaio tubolare incernierato dietro la ruota.
    this.guard.position.set(0, GUARD_PIVOT[0], GUARD_PIVOT[1])
    const g = this.piece('carter', [0.15, 0.12, 0], this.guard)
    const a0 = -Math.PI - 0.15, al = Math.PI + 0.3
    const toAxis = (geo: THREE.BufferGeometry) => geo.translate(0, -GUARD_PIVOT[0], -GUARD_PIVOT[1])
    this.mesh(g, toAxis(revolveX([[0.4, 0.03], [0.41, 0.03], [0.41, 0.45], [0.4, 0.45]], 56, a0, al)), LOOK.plastic)
    this.mesh(g, toAxis(revolveX([[0.33, 0.44], [0.41, 0.44], [0.41, 0.45], [0.33, 0.45]], 56, a0, al)), LOOK.plastic)
    this.mesh(g, toAxis(revolveX([[0.38, 0.12], [0.412, 0.12], [0.412, 0.15], [0.38, 0.15]], 56, a0, al)), LOOK.accent)
    // maniglia sul bordo anteriore del guscio: da qui l'operatore abbassa e alza il carter
    this.mesh(g, box(0.16, 0.022, 0.03, 0.24, -0.03, 0.845), LOOK.dark)
    this.maniglia.position.set(0.24, -0.03, 0.86)
    this.guard.add(this.maniglia)
    // tubo del telaio: gira nelle boccole fissate al mobile
    this.mesh(g, cylX(0.013, -0.26, 0.45, 20), LOOK.dark)
    this.mesh(g, box(0.012, 0.012, 0.03, -0.13, -0.018, 0), LOOK.steel)
    // boccole, staffe, molla e microinterruttore di sicurezza sul retro del mobile
    const st = this.piece('carter', [0.15, 0.12, 0], this.axis)
    const py = GUARD_PIVOT[0], pz = GUARD_PIVOT[1]
    for (const x of [-0.22, -0.04]) {
      this.mesh(st, tubeX(0.0135, 0.021, x - 0.02, x + 0.02, 24).translate(0, py, pz), LOOK.dark)
      this.mesh(st, box(0.04, 0.03, 0.11, x, py - 0.03, pz + 0.075), LOOK.dark)
    }
    this.mesh(st, spring(new THREE.Vector3(-0.195, py, pz), new THREE.Vector3(-0.15, py, pz), 0.018, 6, 0.0015), LOOK.steel)
    this.mesh(st, box(0.03, 0.02, 0.016, -0.13, py - 0.04, pz + 0.012), LOOK.chip)
    this.mesh(st, box(0.036, 0.004, 0.05, -0.13, py - 0.052, pz + 0.04), LOOK.dark)
  }

  // ---------- ruota ----------

  private wheelParts() {
    this.rimG = this.piece('cerchio', [0.4, 0, 0], this.wheel)
    this.tireG = this.piece('pneumatico', [0.6, 0, 0], this.wheel)
    this.weightG = this.piece('pesi', [0.4, 0, 0], this.wheel)
    for (let i = 0; i < 2; i++) {
      const a = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.2, 0xffb21e, 0.05, 0.03)
      a.traverse((o) => (o.userData.noPick = true))
      ;(a.line.material as THREE.LineBasicMaterial).toneMapped = false
      ;(a.cone.material as THREE.MeshBasicMaterial).toneMapped = false
      a.visible = false
      this.wheel.add(a)
      this.arrows.push(a)
    }
  }

  /** Cerchio e pneumatico come solidi per il controllo di compenetrazione. */
  wheelSolids(): Solid[] {
    const e = this.spec.et, R = wheelGeometry(this.spec).rimR
    const disc: RX[] = [[0.0285, e], [R - 0.0055, e], [R - 0.0055, e + 0.016], [0.0285, e + 0.016]]
    return [
      { name: 'cerchio', frame: this.rimG, sections: this.sections(() => [rimSection(this.spec), disc]) },
      { name: 'pneumatico', frame: this.tireG, sections: this.sections(() => [tireShell(this.spec)], 1) },
    ]
  }

  private secs: { spec: WheelSpec; s: RX[][] }[] = []
  /** Sezioni in cache: la griglia delle distanze si calcola una volta per misura di ruota. */
  private sections(make: () => RX[][], i = 0) {
    const c = this.secs[i]
    if (c?.spec === this.spec) return c.s
    this.secs[i] = { spec: this.spec, s: make() }
    return this.secs[i].s
  }

  /** La ruota, i pesi e gli indicatori non si controllano contro la ruota. */
  isWheelOrMarker(o: THREE.Object3D) {
    return o === this.rimG || o === this.tireG || o === this.weightG || !!o.userData.noPick || o.type === 'ArrowHelper'
  }

  /**
   * Prototipo in studio: lama laser sul profilo interno del cerchio. profilo = punti (x lungo l'albero, raggio)
   * della superficie; t = quanto della scansione è stato fatto (0..1); null spegne tutto.
   */
  laser(profilo: [number, number][] | null, t = 0) {
    for (const c of [...this.laserG.children]) { this.laserG.remove(c); (c as THREE.Mesh).geometry?.dispose() }
    if (!profilo) return
    const rosso = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false })
    const velo = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(geo, m); mesh.userData.noPick = true; mesh.renderOrder = 8; this.laserG.add(mesh) }
    // emettitore e telecamera, sul fianco della macchina vicino all'albero
    const E = new THREE.Vector3(profilo[0][0] - 0.085, AXIS_Y - 0.075, 0)
    add(box(0.05, 0.04, 0.05, E.x - 0.025, E.y, 0), new THREE.MeshBasicMaterial({ color: 0x20242a }))
    add(new THREE.SphereGeometry(0.008, 12, 8).translate(E.x, E.y, 0), rosso)
    const P = profilo.map(([x, r]) => new THREE.Vector3(x, AXIS_Y - r, 0))
    const n = Math.max(1, Math.floor((P.length - 1) * t))
    const pos: number[] = []
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[i + 1], d = b.clone().sub(a), l = d.length()
      const g = new THREE.CylinderGeometry(0.0022, 0.0022, l, 6)
      g.translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z)
      add(g, rosso)
      pos.push(E.x, E.y, E.z, a.x, a.y, a.z, b.x, b.y, b.z)
    }
    const fan = new THREE.BufferGeometry()
    fan.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    add(fan, velo)
  }
  private laserG = new THREE.Group()

  /** Ruota in trasparenza: serve a vedere il tastatore, che lavora dietro il cerchio. */
  trasparenza(on: boolean) {
    if (on === this.velata) return false
    this.velata = on
    for (const id of ['pneumatico', 'cerchio']) for (const m of this.parts.get(id)?.mats ?? []) {
      m.transparent = on; m.opacity = on ? 0.22 : 1; m.depthWrite = !on; m.needsUpdate = true
    }
    return true
  }
  private velata = false
  private lega = false

  /** Porta il puntale del tastatore a toccare da dentro una superficie di raggio r. */
  tastatore(r: number) {
    const y = AXIS_Y - (r - 0.0095)
    this.calTip.position.y = y
    this.calStem.scale.y = Math.max(0.62 - y, 0.005)
  }

  /** Ricostruisce cerchio e pneumatico per la misura scelta; lega = cerchio in lega, altrimenti acciaio verniciato. */
  buildWheel(spec: WheelSpec, lega = this.lega) {
    this.lega = lega
    this.spec = spec
    this.wheel.position.x = LAYOUT.flangeFace - spec.et
    this.clear(this.rimG)
    this.clear(this.tireG)
    this.tastatore(wheelGeometry(spec).rimR - 0.005)

    const geo = wheelMeshes(spec)
    // il cerchio in acciaio è verniciato: niente riflessi da alluminio
    for (const r of geo.rim) this.mesh(this.rimG, r.geo, !lega && r.look === 'alu' ? ACCIAIO : LOOK[r.look])
    this.mesh(this.tireG, geo.tire, LOOK.rubber)
    this.setWeights([], spec)
  }

  /**
   * Disegna i pesi applicati: a molla sulle balconate, oppure adesivi dentro il canale
   * (adesivi = quota rispetto al centro del cerchio e raggio della superficie, per ogni piano).
   */
  setWeights(list: Weight[], spec: WheelSpec, adesivi?: Record<'int' | 'est', { xl: number; sup: number }>) {
    this.clear(this.weightG)
    const { rimR: R, width: w } = wheelGeometry(spec)
    const h = w / 2
    for (const wt of list) {
      if (adesivi) {
        // placchette da 5 g su nastro biadesivo, una accanto all'altra, incollate alla superficie interna
        const { xl, sup } = adesivi[wt.plane], n = Math.max(1, Math.round(wt.grams / 5))
        const passo = 0.0155 / sup, mid = wt.angle - Math.PI / 2
        for (let i = 0; i < n; i++) {
          const a = mid + (i - (n - 1) / 2) * passo
          this.mesh(this.weightG, revolveX([[sup - 0.0042, xl - 0.0095], [sup - 0.0003, xl - 0.0095], [sup - 0.0003, xl + 0.0095], [sup - 0.0042, xl + 0.0095], [sup - 0.0042, xl - 0.0095]], 4, a - passo * 0.45, passo * 0.9), LOOK.lead)
        }
        continue
      }
      // Peso a molla: corpo in zinco appoggiato alla faccia esterna della balconata e molla
      // d'acciaio che scavalca il bordo e si aggancia tra balconata e tallone.
      const s = wt.plane === 'int' ? -1 : 1
      const xf = s * (h + 0.009), len = 0.012 + wt.grams * 0.0011
      const arc = len / (R + 0.01), clip = 0.014 / (R + 0.02)
      const mid = wt.angle - Math.PI / 2
      this.mesh(this.weightG, revolveX([[R + 0.001, xf], [R + 0.0165, xf], [R + 0.0165, xf + s * 0.008], [R + 0.012, xf + s * 0.012], [R + 0.001, xf + s * 0.012]], 32, mid - arc / 2, arc), LOOK.lead)
      this.mesh(this.weightG, revolveX([[R + 0.0165, xf + s * 0.006], [R + 0.021, xf + s * 0.004], [R + 0.021, xf - s * 0.009], [R + 0.0195, xf - s * 0.009], [R + 0.0195, xf + s * 0.003], [R + 0.0165, xf + s * 0.004]], 8, mid - clip / 2, clip), LOOK.steel)
    }
  }

  /** Frecce delle forze centrifughe sui due piani (nel sistema della ruota). */
  setArrows(on: boolean, list: { x: number; angle: number; force: number }[]) {
    this.arrows.forEach((a, i) => {
      const d = list[i]
      a.visible = on && !!d && d.force > 0.05
      if (!a.visible) return
      a.position.set(d.x - this.wheel.position.x, 0, 0)
      a.setDirection(new THREE.Vector3(0, Math.cos(d.angle), Math.sin(d.angle)))
      a.setLength(Math.min(0.08 + d.force * 0.045, 0.5), 0.05, 0.03)
    })
  }

  protected afterExplode(t: number) {
    this.cablesG.visible = t < 0.02 && !this.parts.get('scheda')?.hidden
  }

  protected afterHidden(id: string, hidden: boolean) {
    if (id === 'scheda') this.cablesG.visible = !hidden && this.explodeT < 0.02
  }
}
