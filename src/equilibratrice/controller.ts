import { Balancer, Demod, MACHINE, Result, WheelSpec, solve } from './physics'
import { DisplayState } from './display'

export type Stato = 'pronto' | 'rilievo' | 'laser' | 'carter' | 'lancio' | 'misura' | 'frenata' | 'risultato' | 'posiziona'

const GUARD_UP = -1.7
const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.round(a / TAU)

/** Ciclo di lavoro dell'equilibratrice: rilievo, lancio, misura, frenata, posizionamento pesi. */
export class Controller {
  readonly b = new Balancer()
  private demod = new Demod()
  stato: Stato = 'pronto'
  messaggio = 'Premi Avvia misura'
  result: Result | null = null
  /** Valore reale simulato al momento della misura, per il confronto. */
  vero: { int: number; est: number } | null = null

  guard = GUARD_UP
  guardTarget = GUARD_UP
  /** Estensione del calibro, m. */
  cal = 0
  private calTarget = 0
  private calHold = 0
  private stable = 0
  private startAngle = 0
  private omegaSum = 0
  private omegaN = 0
  private queue: { plane: 'int' | 'est'; grams: number; angle: number }[] = []
  private posTarget: number | null = null
  private posVel = 0
  /** Piano che si sta posizionando, per l'indicatore del display. */
  posPlane: 'int' | 'est' | null = null

  /** Campioni per l'oscilloscopio (sensore A e B). */
  readonly scopeA = new Float32Array(200)
  readonly scopeB = new Float32Array(200)
  scopeHead = 0
  private scopeTick = 0
  onWeights: () => void = () => {}

  get busy() { return this.stato !== 'pronto' && this.stato !== 'risultato' }
  /**
   * Il gesto in corso durante l'applicazione dei pesi, uno alla volta per ogni piano:
   * tasto (l'operatore chiede la posizione) → ruota (la ruota va a ore 12) → presa (prende il peso
   * dalla vaschetta) → porta (lo porta al cerchio) → applica (lo aggancia).
   */
  private gesto: 'tasto' | 'ruota' | 'presa' | 'porta' | 'applica' | null = null
  private gT = 0
  get mano(): { fase: 'tasto' | 'ruota' | 'presa' | 'porta' | 'applica'; piano: 'int' | 'est' } | null {
    const q = this.gesto === 'applica' ? this.ultimo : this.queue[0]
    if (this.stato !== 'posiziona' || !this.gesto || !q) return null
    return { fase: this.gesto, piano: q.plane }
  }
  /** Il peso è nella mano dell'operatore (preso dalla vaschetta, non ancora agganciato). */
  get inMano() { return this.stato === 'posiziona' && ((this.gesto === 'presa' && this.gT < 0.5) || this.gesto === 'porta') }
  private ultimo: { plane: 'int' | 'est'; grams: number; angle: number } | null = null
  private avvia(g: NonNullable<Controller['gesto']>) {
    const q = g === 'applica' ? this.ultimo : this.queue[0]
    const lato = q?.plane === 'int' ? 'interno' : 'esterno'
    this.gesto = g
    this.gT = { tasto: 1.3, ruota: 0, presa: 1.2, porta: 1.4, applica: 0.9 }[g]
    if (g === 'tasto') this.messaggio = `Tasto di posizione: la ruota va a ore 12 per il peso ${lato}`
    if (g === 'ruota') this.messaggio = `La ruota gira fino alla posizione del peso ${lato}`
    if (g === 'presa') this.messaggio = `Prende dalla vaschetta il peso da ${q?.grams} g`
    const adesivi = this.b.programma === 'adesivi'
    if (g === 'presa' && adesivi) this.messaggio = `Stacca dal rotolo ${Math.round((q?.grams ?? 0) / 5)} placchette adesive: ${q?.grams} g`
    if (g === 'porta') this.messaggio = adesivi ? `Porta il peso da ${q?.grams} g dentro il canale, sul piano ${lato}, a ore 12` : `Porta il peso da ${q?.grams} g sulla balconata ${lato === 'interno' ? 'interna' : 'esterna'}, a ore 12`
    if (g === 'applica') this.messaggio = adesivi ? `Peso ${lato} da ${q?.grams} g incollato sul cerchio pulito` : `Peso ${lato} da ${q?.grams} g agganciato`
  }
  get spinning() { return this.b.omega > 0.01 || this.b.motor !== 'off' }

  setWheel(spec: WheelSpec, xInner: number) {
    if (this.busy) return false
    this.b.setWheel(spec, xInner)
    this.result = null
    this.vero = null
    this.rilievo()
    return true
  }

  newWheel() {
    if (this.busy) return false
    this.b.randomize()
    this.result = null
    this.vero = null
    this.onWeights()
    this.rilievo()
    return true
  }

  /** Il tastatore esce, tocca il bordo interno del cerchio, viene letto e rientra. */
  rileva() {
    if (this.busy) return false
    this.rilievo()
    return true
  }

  /** Cerchio in lega (pesi adesivi) o in acciaio (pesi a molla): cambia programma e rilievo. */
  setCerchio(lega: boolean) {
    if (this.busy) return false
    this.b.programma = lega ? 'adesivi' : 'molla'
    this.b.weights = []
    this.result = null
    this.vero = null
    this.onWeights()
    this.rilievo()
    return true
  }

  /** Punti che il tastatore deve toccare: quota lungo l'albero e raggio della superficie. */
  private punti: { x: number; r: number; testo: string }[] = []
  /** Raggio a cui si trova il puntale del tastatore, m. */
  calR = 0.18

  private rilievo() {
    this.stato = 'rilievo'
    const P = this.b.piani
    if (this.b.programma === 'molla') {
      // un solo punto: il bordo interno, dove andrà il peso a molla. La larghezza si imposta a parte.
      this.punti = [{ x: this.b.xInner + 0.008, r: this.b.geo.rimR - 0.005, testo: 'Cerchio in acciaio: il tastatore tocca il bordo interno e la macchina legge distanza e diametro' }]
    } else {
      // due punti, uno per piano: i pesi adesivi vanno dentro il canale, e ogni piano ha il suo diametro
      this.punti = [
        { x: P.int.x, r: P.int.sup, testo: 'Cerchio in lega, primo punto: il tastatore tocca il piano interno dei pesi adesivi' },
        { x: P.est.x, r: P.est.sup, testo: 'Secondo punto: il piano esterno, dietro le razze. Ogni piano ha la sua distanza e il suo diametro' },
      ]
    }
    this.prossimoPunto()
  }
  private prossimoPunto() {
    const p = this.punti.shift()
    if (!p) { this.calTarget = 0; return }
    this.messaggio = p.testo
    this.calTarget = p.x - 0.03
    this.calR = p.r
    this.calHold = 1.8
  }

  // ---------- prototipo in studio: rilievo senza contatto ----------
  /** Avanzamento della scansione laser, da 0 a 1. */
  laser = 0
  /** Quello che la scansione ha ricostruito; null finché non è stata fatta. */
  letto: { diametro: number; larghezza: number; int: number; est: number; lega: boolean; rapporto: number } | null = null
  /** vero = il cerchio montato è in lega. Lo decide chi monta la ruota; il prototipo lo deve riconoscere. */
  lega = false
  scansione() {
    if (this.busy) return false
    this.stato = 'laser'
    this.laser = 0
    this.letto = null
    this.messaggio = 'Prototipo in studio: una lama laser disegna il profilo interno del cerchio, una telecamera lo legge'
    return true
  }
  private fineScansione() {
    // il materiale: un sensore induttivo normale «vede» l'alluminio a meno di metà distanza rispetto all'acciaio
    const rapporto = this.lega ? 0.38 : 1
    this.b.programma = this.lega ? 'adesivi' : 'molla'
    this.b.weights = []
    this.result = null
    this.vero = null
    this.onWeights()
    const P = this.b.piani
    this.letto = { diametro: this.b.geo.rimR * 2, larghezza: this.b.geo.width, int: P.int.x, est: P.est.x, lega: this.lega, rapporto }
    this.stato = 'pronto'
    this.messaggio = `Profilo ricostruito senza toccare: cerchio in ${this.lega ? 'lega, programma pesi adesivi' : 'acciaio, programma pesi a molla'}. Premi Avvia misura`
  }

  measure() {
    if (this.busy) return
    this.result = null
    this.stato = 'carter'
    // col carter alzato la misura lo abbassa da sola, e lo dice
    this.messaggio = this.guard === 0 ? 'Carter abbassato: avvio' : 'Abbasso il carter per la misura…'
    this.guardTarget = 0
  }

  toggleGuard() {
    if (this.stato === 'lancio' || this.stato === 'misura') {
      // Alzare il carter durante il lancio frena la ruota.
      this.guardTarget = GUARD_UP
      this.b.motor = 'brake'
      this.stato = 'frenata'
      this.messaggio = 'Carter alzato: misura interrotta'
      this.result = null
      return
    }
    if (this.busy) return
    this.guardTarget = this.guardTarget === 0 ? GUARD_UP : 0
  }

  applyWeights() {
    if (!this.result || this.busy) return
    this.queue = []
    for (const plane of ['int', 'est'] as const) {
      const r = this.result[plane]
      if (r.shown > 0) this.queue.push({ plane, grams: r.shown, angle: r.angle })
    }
    if (!this.queue.length) return
    this.guardTarget = GUARD_UP
    this.nextWeight()
  }

  /**
   * Ferma quello che la macchina sta facendo. Durante il lancio frena la ruota e annulla la misura;
   * durante l'applicazione dei pesi lascia quelli già messi e ricalcola al prossimo lancio;
   * durante un rilievo fa rientrare il tastatore o spegne il laser.
   */
  ferma() {
    if (!this.busy) return false
    if (this.stato === 'carter' || this.stato === 'lancio' || this.stato === 'misura' || this.stato === 'frenata') {
      this.b.motor = this.b.omega > 0.05 ? 'brake' : 'off'
      this.result = null
      this.stato = 'frenata'
      this.messaggio = 'Fermata: la ruota frena, la misura è annullata'
    } else if (this.stato === 'posiziona') {
      const messi = this.b.weights.length
      this.queue = []
      this.stato = 'pronto'
      this.posPlane = null
      this.posTarget = null
      this.posVel = 0
      this.gesto = null
      this.ultimo = null
      this.result = null
      this.messaggio = messi ? `Fermata: ${messi === 1 ? 'un peso è già applicato' : 'i pesi messi restano'}. Rilancia la misura per ricalcolare` : 'Fermata: nessun peso applicato'
    } else if (this.stato === 'rilievo') {
      this.punti = []
      this.calTarget = 0
      this.calHold = 0
      this.messaggio = 'Rilievo interrotto: il tastatore rientra'
    } else if (this.stato === 'laser') {
      this.laser = 0
      this.stato = 'pronto'
      this.messaggio = 'Rilievo laser interrotto'
    }
    return true
  }

  private nextWeight() {
    if (!this.queue[0]) {
      this.stato = 'pronto'
      this.posPlane = null
      this.posTarget = null
      this.gesto = null
      this.ultimo = null
      this.result = null
      this.messaggio = 'Pesi applicati: rilancia per verificare'
      return
    }
    this.stato = 'posiziona'
    this.posTarget = null
    this.avvia('tasto')
  }

  /** Avanza la simulazione. Restituisce true se qualcosa si muove. */
  update(dt: number): boolean {
    let moving = false

    // carter
    if (this.guard !== this.guardTarget) {
      const d = this.guardTarget - this.guard
      const s = Math.sign(d) * Math.min(Math.abs(d), dt * 3.2)
      this.guard += s
      moving = true
    } else if (this.stato === 'carter') {
      this.b.motor = 'run'
      this.stato = 'lancio'
      this.messaggio = 'Lancio fino a ' + MACHINE.rpmMeasure + ' giri/min'
      this.stable = 0
    }

    // calibro
    if (this.stato === 'rilievo') {
      moving = true
      const d = this.calTarget - this.cal
      if (Math.abs(d) > 1e-4) this.cal += Math.sign(d) * Math.min(Math.abs(d), dt * 0.12)
      else if (this.calTarget > 0) {
        this.calHold -= dt
        if (this.calHold <= 0) this.prossimoPunto()
      } else {
        this.cal = 0
        this.stato = 'pronto'
        this.messaggio = 'Dati ruota acquisiti: premi Avvia misura'
      }
    }

    if (this.stato === 'laser') {
      moving = true
      this.laser = Math.min(1, this.laser + dt / 3.2)
      if (this.laser >= 1) this.fineScansione()
    }

    // fisica a passo fisso
    if (this.spinning || this.stato === 'lancio') {
      moving = true
      const h = 1 / 600
      const n = Math.min(Math.ceil(dt / h), 60)
      for (let i = 0; i < n; i++) this.physicsStep(h)
    }

    // applicazione dei pesi, un gesto alla volta
    if (this.stato === 'posiziona' && this.gesto) {
      moving = true
      const q = this.queue[0]
      if (this.gesto === 'ruota' && this.posTarget !== null) {
        const e = this.posTarget - this.b.angle
        // molla smorzata criticamente
        const k = 28
        this.posVel += (k * e - 2 * Math.sqrt(k) * this.posVel) * dt
        this.b.angle += this.posVel * dt
        if (Math.abs(e) < 0.003 && Math.abs(this.posVel) < 0.02) {
          this.b.angle = this.posTarget
          this.posVel = 0
          this.avvia('presa')
        }
      } else if (this.gesto === 'tasto' && Math.abs(this.guard - GUARD_UP) > 0.05) {
        // prima il carter deve essere tutto alzato: solo allora l'operatore si avvicina
      } else {
        this.gT -= dt
        if (this.gT <= 0) {
          if (this.gesto === 'tasto' && q) {
            this.posPlane = q.plane
            // Il peso va a ore 12: la ruota deve girare finché il suo angolo non è in alto.
            this.posTarget = this.b.angle + wrap(-q.angle - this.b.angle)
            this.avvia('ruota')
          } else if (this.gesto === 'presa') this.avvia('porta')
          else if (this.gesto === 'porta' && q) {
            this.ultimo = this.queue.shift()!
            this.b.weights.push({ plane: q.plane, grams: q.grams, angle: q.angle })
            this.onWeights()
            this.avvia('applica')
          } else this.nextWeight()
        }
      }
    }
    return moving
  }

  private physicsStep(h: number) {
    const b = this.b
    b.step(h)
    const sig = b.signals()
    if (++this.scopeTick % 4 === 0) {
      this.scopeA[this.scopeHead] = sig.a
      this.scopeB[this.scopeHead] = sig.b
      this.scopeHead = (this.scopeHead + 1) % this.scopeA.length
    }
    const target = (MACHINE.rpmMeasure * Math.PI) / 30
    if (this.stato === 'lancio') {
      this.stable = Math.abs(b.omega - target) / target < 0.02 ? this.stable + h : 0
      if (this.stable > 0.3) {
        this.stato = 'misura'
        this.messaggio = `Misura su ${MACHINE.measureRevs} giri`
        this.demod.reset()
        this.startAngle = b.angle
        this.omegaSum = 0
        this.omegaN = 0
      }
    } else if (this.stato === 'misura') {
      this.demod.push(sig.a, sig.b, b.angoloLetto)
      this.omegaSum += b.omega
      this.omegaN++
      if (b.angle - this.startAngle >= MACHINE.measureRevs * TAU) {
        const { fa, fb } = this.demod.result()
        this.result = solve(b, fa, fb, this.omegaSum / this.omegaN)
        // il valore «reale»: lo stesso calcolo fatto sulle forze esatte, senza rumore
        const om = this.omegaSum / this.omegaN, ex = b.sensorForces(om), v = solve(b, ex.fa, ex.fb, om)
        this.vero = { int: v.int.grams, est: v.est.grams }
        b.motor = 'brake'
        this.stato = 'frenata'
        this.messaggio = 'Frenata'
      }
    } else if (this.stato === 'frenata' && b.omega <= 0) {
      b.motor = 'off'
      this.guardTarget = GUARD_UP
      if (this.result) {
        this.stato = 'risultato'
        const ok = this.result.int.shown === 0 && this.result.est.shown === 0
        this.messaggio = ok ? 'Ruota equilibrata' : 'Applica i pesi indicati'
      } else {
        this.stato = 'pronto'
      }
    }
  }

  display(rimInch: number, widthInch: number): DisplayState {
    const r = this.result
    const fmt = (p: 'int' | 'est') => {
      if (!r) return '---'
      return r[p].shown === 0 ? 'OK' : String(r[p].shown)
    }
    const pos = (p: 'int' | 'est') => {
      if (!r || r[p].shown === 0 || this.spinning) return null
      if (this.stato === 'posiziona' && this.posPlane !== p) return null
      return wrap(this.b.angle + r[p].angle) / Math.PI
    }
    const status: Record<Stato, string> = {
      pronto: 'PRONTO', rilievo: 'RILIEVO DATI', laser: 'RILIEVO LASER', carter: 'AVVIO', lancio: 'LANCIO',
      misura: 'MISURA', frenata: 'FRENATA', risultato: 'RISULTATO', posiziona: 'POSIZIONA',
    }
    return {
      status: status[this.stato],
      int: fmt('int'),
      est: fmt('est'),
      posInt: pos('int'),
      posEst: pos('est'),
      rpm: (this.b.omega * 30) / Math.PI,
      a: this.b.xInner * 1000,
      b: widthInch,
      d: rimInch,
    }
  }
}
