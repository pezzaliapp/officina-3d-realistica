/**
 * Fisica dell'equilibratrice.
 *
 * Uno squilibrio è un vettore U = m·r (kg·m) che gira con la ruota: a velocità
 * angolare ω genera una forza centrifuga F = U·ω². I vettori sono numeri
 * complessi nel sistema della ruota (parte reale = verso l'alto a ruota ferma,
 * immaginaria = verso l'operatore).
 *
 * L'albero è una trave su due appoggi, i sensori A e B. Dalle due forze misurate
 * la macchina risale a due squilibri, uno per piano di correzione del cerchio
 * (interno ed esterno): è l'equilibratura dinamica su due piani.
 */

export interface C { re: number; im: number }
export const cx = (re = 0, im = 0): C => ({ re, im })
export const add = (a: C, b: C): C => cx(a.re + b.re, a.im + b.im)
export const sub = (a: C, b: C): C => cx(a.re - b.re, a.im - b.im)
export const scale = (a: C, k: number): C => cx(a.re * k, a.im * k)
export const abs = (a: C) => Math.hypot(a.re, a.im)
export const arg = (a: C) => Math.atan2(a.im, a.re)
export const polar = (m: number, a: number): C => cx(m * Math.cos(a), m * Math.sin(a))

import { WheelSpec, WHEELS, wheelGeometry, rimInnerRadius } from '../core/wheel'
export { WHEELS, wheelGeometry, rimInnerRadius }
export type { WheelSpec }

/** Posizioni lungo l'albero (m, x = 0 sul fianco del mobile). */
export const LAYOUT = {
  sensorA: -0.3,
  sensorB: -0.1,
  flangeFace: 0.22,
}

/** Parametri della macchina: tutti valori indicativi, non presi da una scheda tecnica. */
export const MACHINE = {
  rpmMeasure: 200,
  beltRatio: 0.08 / 0.03,
  motorStallTorque: 3.0, // N·m all'albero motore
  motorNoLoadRpm: 1450,
  viscous: 0.02, // N·m·s
  coulomb: 0.15, // N·m
  rotorInertia: 0.03, // kg·m² (albero, flangia, puleggia)
  measureRevs: 8,
  roundTo: 5, // g
  threshold: 5, // g, sotto questo valore il display mostra OK
  noise: 0.015, // N, rumore dei sensori
}

export interface Weight { plane: 'int' | 'est'; grams: number; angle: number }

export class Balancer {
  spec = WHEELS[1]
  geo = wheelGeometry(this.spec)
  /** Squilibrio della ruota sui due piani, kg·m. */
  base = { int: cx(), est: cx() }
  weights: Weight[] = []

  angle = 0 // rad, posizione della ruota (encoder)
  omega = 0 // rad/s
  motor: 'off' | 'run' | 'brake' = 'off'
  torque = 0

  setWheel(spec: WheelSpec, xInner: number) {
    this.spec = spec
    this.geo = wheelGeometry(spec)
    this.xInner = xInner
    this.randomize()
  }
  xInner = 0.09

  get xOuter() { return this.xInner + this.geo.width }
  /** Raggio dei pesi a molla sulle balconate del cerchio. */
  get rWeight() { return this.geo.rimR + 0.012 }
  get inertia() { return this.spec.mass * this.spec.gyration ** 2 + MACHINE.rotorInertia }

  randomize() {
    const g = () => 0.01 + Math.random() * 0.06 // 10..70 g
    this.base.int = polar(g() * this.rWeight, Math.random() * Math.PI * 2)
    this.base.est = polar(g() * this.rWeight, Math.random() * Math.PI * 2)
    this.weights = []
  }

  /**
   * Programma di equilibratura: pesi a molla sulle due balconate (cerchi in acciaio) oppure
   * pesi adesivi su due piani dentro il canale (cerchi in lega).
   */
  programma: 'molla' | 'adesivi' = 'molla'

  /**
   * I due piani di correzione: quota lungo l'albero, raggio a cui lavora il peso e raggio della
   * superficie su cui appoggia. Per i pesi adesivi il piano esterno sta dietro le razze.
   */
  get piani(): Record<'int' | 'est', { x: number; r: number; sup: number }> {
    if (this.programma === 'molla') {
      const sup = this.geo.rimR + 0.004
      return { int: { x: this.xInner, r: this.rWeight, sup }, est: { x: this.xOuter, r: this.rWeight, sup } }
    }
    const c = this.xInner + this.geo.width / 2, h = this.geo.width / 2
    const piano = (xl: number) => { const sup = rimInnerRadius(this.spec, xl); return { x: c + xl, r: sup - 0.002, sup } }
    return { int: piano(-h + 0.034), est: piano(this.spec.et - 0.022) }
  }

  /** Squilibrio totale per piano, compresi i pesi applicati. */
  total(plane: 'int' | 'est') {
    let u = this.base[plane]
    const r = this.piani[plane].r
    for (const w of this.weights) if (w.plane === plane) u = add(u, polar((w.grams / 1000) * r, w.angle))
    return u
  }

  /** Forze trasmesse ai due sensori (fasori nel sistema ruota), N. */
  sensorForces(omega = this.omega) {
    const w2 = omega * omega
    const { sensorA: xa, sensorB: xb } = LAYOUT
    const L = xb - xa
    // lo squilibrio della ruota sta sulle balconate; i pesi applicati stanno sui loro piani
    const P = this.piani
    const masse: { u: C; x: number }[] = [{ u: this.base.int, x: this.xInner }, { u: this.base.est, x: this.xOuter }]
    for (const w of this.weights) masse.push({ u: polar((w.grams / 1000) * P[w.plane].r, w.angle), x: P[w.plane].x })
    let S = cx(), M = cx()
    for (const m of masse) { S = add(S, m.u); M = add(M, scale(m.u, m.x - xa)) }
    const fb = scale(M, w2 / L)
    const fa = sub(scale(S, w2), fb)
    return { fa, fb }
  }

  /** Guasto simulato della macchina, per la dimostrazione di diagnosi: nessuno, un sensore muto, encoder che perde impulsi. */
  guasto: 'nessuno' | 'sensoreB' | 'encoder' = 'nessuno'
  /** Angolo che l'encoder non ha contato, rad (cresce solo con il guasto dell'encoder). */
  perso = 0
  /** Quota di impulsi persi dall'encoder guasto. */
  static readonly PERDITA = 0.03
  /** Angolo come lo legge la scheda: quello vero meno gli impulsi persi. */
  get angoloLetto() { return this.angle - this.perso }

  /** Segnale istantaneo dei sensori: componente orizzontale della forza + rumore. */
  signals() {
    const { fa, fb } = this.sensorForces()
    const c = Math.cos(this.angle), s = Math.sin(this.angle)
    const n = () => (Math.random() + Math.random() + Math.random() - 1.5) * MACHINE.noise * 2
    // sensore B scollegato: resta solo il rumore di fondo
    return { a: fa.re * s + fa.im * c + n(), b: this.guasto === 'sensoreB' ? n() : fb.re * s + fb.im * c + n() }
  }

  /** Coppia del motore asincrono riportata alla ruota (caratteristica lineare semplificata). */
  private motorTorque() {
    const k = MACHINE.beltRatio
    const wm = this.omega * k
    const wm0 = (MACHINE.motorNoLoadRpm * Math.PI) / 30
    const t0 = MACHINE.motorStallTorque
    if (this.motor === 'run') {
      const target = (MACHINE.rpmMeasure * Math.PI) / 30
      const avail = t0 * Math.max(0, 1 - wm / wm0) * k
      // Regolazione: piena coppia fino alla velocità di misura, poi solo quanto basta.
      const hold = MACHINE.coulomb + MACHINE.viscous * this.omega + (target - this.omega) * 40
      return Math.max(0, Math.min(avail, hold))
    }
    if (this.motor === 'brake') return this.omega > 0.05 ? -t0 * k : 0
    return 0
  }

  step(dt: number) {
    this.torque = this.motorTorque()
    const fr = this.omega > 0 ? MACHINE.coulomb + MACHINE.viscous * this.omega : 0
    let a = (this.torque - fr) / this.inertia
    if (this.motor !== 'run' && this.omega <= 0) a = 0
    this.omega = Math.max(0, this.omega + a * dt)
    this.angle += this.omega * dt
    if (this.guasto === 'encoder') this.perso += this.omega * dt * Balancer.PERDITA
  }
}

/** Demodulazione sincrona: ricava ampiezza e fase dei segnali usando l'angolo dell'encoder. */
export class Demod {
  private sa = cx(); private sb = cx(); private n = 0
  reset() { this.sa = cx(); this.sb = cx(); this.n = 0 }
  push(a: number, b: number, angle: number) {
    const s = Math.sin(angle), c = Math.cos(angle)
    this.sa.re += a * s; this.sa.im += a * c
    this.sb.re += b * s; this.sb.im += b * c
    this.n++
  }
  result() {
    const k = this.n ? 2 / this.n : 0
    return { fa: scale(this.sa, k), fb: scale(this.sb, k) }
  }
}

export interface Result {
  int: { grams: number; angle: number; shown: number }
  est: { grams: number; angle: number; shown: number }
  staticG: number
  fa: number
  fb: number
}

/** Dalle forze misurate ai pesi di correzione: si risolve il sistema della trave su due appoggi. */
export function solve(b: Balancer, fa: C, fb: C, omega: number): Result {
  const w2 = omega * omega
  const { sensorA: xa, sensorB: xb } = LAYOUT
  const S = scale(add(fa, fb), 1 / w2)
  const M = scale(add(scale(fa, xa), scale(fb, xb)), 1 / w2)
  const P = b.piani
  const uo = scale(sub(M, scale(S, P.int.x)), 1 / (P.est.x - P.int.x))
  const ui = sub(S, uo)
  const corr = (u: C, rp: number) => {
    const grams = (abs(u) / rp) * 1000
    const r = Math.round(grams / MACHINE.roundTo) * MACHINE.roundTo
    return { grams, angle: arg(u) + Math.PI, shown: grams < MACHINE.threshold ? 0 : Math.max(r, MACHINE.roundTo) }
  }
  return { int: corr(ui, P.int.r), est: corr(uo, P.est.r), staticG: (abs(S) / b.rWeight) * 1000, fa: abs(fa), fb: abs(fb) }
}
