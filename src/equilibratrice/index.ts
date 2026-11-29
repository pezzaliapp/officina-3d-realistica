import { montaLezione, LEZIONI } from '../core/verifica'
import * as THREE from 'three'
import { Section } from '../core/section'
import { Machine, IND } from '../core/machine'
import { InterferenceCheck, Hit } from '../core/interference'
import { num, drawScope, setText } from '../ui'
import { BalancerModel, AXIS_Y } from './model'
import { ConsoleDisplay } from './display'
import { Controller } from './controller'
import { PARTS } from './parts'
import { WHEELS, LAYOUT, MACHINE, wheelGeometry, abs, arg, rimInnerRadius } from './physics'

/** Tolleranza del controllo di compenetrazione, m. */
const CLASH_TOL = 0.002
const CHECK_EVERY = 3

const PANE = `
  <p data-id="messaggio" class="messaggio">Premi Avvia misura</p>
  <div class="risultati">
    <div><small>Interno</small><b data-id="r-int">---</b></div>
    <div><small>Esterno</small><b data-id="r-est">---</b></div>
  </div>
  <div class="riga">
    <button data-id="misura" class="primario">▶ Avvia misura</button>
    <button data-id="pesi" disabled>Applica pesi</button>
  </div>
  <div class="riga">
    <button data-id="pausa" disabled>⏸ Pausa</button>
    <button data-id="ferma" disabled>■ Ferma</button>
  </div>
  <div class="riga">
    <label class="campo">Ruota <select data-id="ruota"></select></label>
    <button data-id="nuova">Nuova ruota</button>
  </div>
  <label class="campo larga">Cerchio montato <select data-id="cerchio">
    <option value="acciaio">Acciaio · pesi a molla sulle balconate</option>
    <option value="lega">Lega · pesi adesivi dentro il canale</option>
  </select></label>
  <div class="riga">
    <button data-id="tasta">Rileva con il tastatore</button>
    <button data-id="laser">Rilievo laser<br><small>prototipo in studio</small></button>
  </div>
  <canvas data-id="profilo" width="560" height="190" style="width:100%;border:1px solid var(--linea);border-radius:var(--r);background:#0a0d11" hidden></canvas>
  <p data-id="nota-laser" class="legenda" hidden>Simulazione di un prototipo in studio: lama laser e telecamera per il profilo, due sensori induttivi per il materiale. Dal lato macchina si leggono distanza, diametro e i due piani; la larghezza completa richiede un secondo rilievo dal lato esterno. Non è la funzione di una macchina esistente: la precisione va dimostrata al banco (vedi docs/prototipo-rilievo-laser.md). ${IND}</p>
  <div class="riga"><button data-id="carter">Alza / abbassa carter</button></div>
  <details data-id="collegata" style="border:1px solid var(--linea);border-radius:var(--r);padding:8px 12px;margin-bottom:10px">
    <summary style="cursor:pointer;font-weight:600">Macchina collegata · prototipo in studio</summary>
    <p class="legenda" style="font-size:13px;margin:8px 0">Un modulo nella macchina legge i segnali che ci sono già e li manda a questa pagina, che li confronta con quelli attesi dalla simulazione. Qui i dati «ricevuti» sono simulati: nessuna macchina vera è collegata. ${IND}</p>
    <svg viewBox="0 0 560 150" style="width:100%;height:auto" role="img" aria-label="Schema: encoder, sensori e carter verso il modulo, poi verso Officina 3D">
      <style>.b{fill:#1d232b;stroke:#3a4350}.t{fill:#e8ebef;font:600 15px system-ui,sans-serif}.f{stroke:#38c6f4;stroke-width:3;stroke-dasharray:7 6;fill:none;animation:scorre 1s linear infinite}@keyframes scorre{to{stroke-dashoffset:-13}}</style>
      <g><rect class="b" x="6" y="6" width="130" height="28" rx="6"/><text class="t" x="16" y="25">Encoder</text>
      <rect class="b" x="6" y="42" width="130" height="28" rx="6"/><text class="t" x="16" y="61">Sensore A</text>
      <rect class="b" x="6" y="78" width="130" height="28" rx="6"/><text class="t" x="16" y="97">Sensore B</text>
      <rect class="b" x="6" y="114" width="130" height="28" rx="6"/><text class="t" x="16" y="133">Carter</text></g>
      <path class="f" d="M136 20 H190 V75 H222 M136 56 H190 M136 92 H190 V75 M136 128 H190 V92"/>
      <rect x="222" y="48" width="128" height="54" rx="8" fill="#2b6fd6"/><text class="t" x="238" y="71">Modulo</text><text class="t" x="238" y="91" style="font-weight:400;font-size:13px">sola lettura</text>
      <path class="f" d="M350 75 H410"/>
      <rect class="b" x="410" y="48" width="144" height="54" rx="8"/><text class="t" x="424" y="71">Officina 3D</text><text class="t" x="424" y="91" style="font-weight:400;font-size:13px">atteso / ricevuto</text>
    </svg>
    <label class="campo larga" style="margin-top:8px">Stato della macchina (simulato) <select data-id="guasto">
      <option value="nessuno">In ordine</option>
      <option value="sensoreB">Guasto: il sensore B non risponde</option>
      <option value="encoder">Guasto: l'encoder perde impulsi</option>
    </select></label>
    <div class="manometro">
      <div><small>Sensore A · atteso / ricevuto</small><b data-id="c-a">—</b></div>
      <div><small>Sensore B · atteso / ricevuto</small><b data-id="c-b">—</b></div>
      <div><small>Encoder · impulsi per giro</small><b data-id="c-e">—</b></div>
    </div>
    <p data-id="diagnosi" class="messaggio">Avvia la misura: durante il lancio arrivano i dati.</p>
  </details>
  <canvas data-id="scope" class="scope" aria-label="Segnali dei sensori A e B"></canvas>
  <p class="legenda"><i class="a"></i> sensore A <i class="b"></i> sensore B · forza orizzontale (N)</p>`

const TEXT = `
  <h3>Perché una ruota vibra</h3>
  <p>Se la massa non è distribuita in modo uniforme attorno all'asse, il punto pesante tira verso l'esterno con la forza centrifuga <code>F = m · r · ω²</code>. La forza cresce col quadrato della velocità: 10 g sul bordo di un cerchio da 16" a 100 km/h tirano con circa 17 N, e la direzione gira con la ruota.</p>
  <h3>Statico e dinamico</h3>
  <p>Lo squilibrio statico fa sobbalzare la ruota; quello dinamico (una coppia di masse su lati opposti) la fa sbandierare anche se staticamente è a posto. Per correggerli entrambi servono due pesi, uno per piano.</p>
  <h3>Come misura la macchina</h3>
  <p>L'albero è una trave su due appoggi: i sensori A e B. Con le equazioni di equilibrio di forze e momenti, dalle due forze lette e dalle distanze dei piani (calibro <i>a</i>, larghezza <i>b</i>) si ricavano i due squilibri. L'encoder dà la fase, quindi l'angolo in cui mettere ciascun peso, dalla parte opposta allo squilibrio.</p>`

/** Equilibratrice con gli agganci per la verifica automatica (tools/verifica.ts). */
export interface Balancer extends Machine {
  readonly test: {
    setWheel(id: string): boolean
    measure(): void
    applyWeights(): void
    toggleGuard(): void
    readonly stato: string
    /** Corsa attuale dell'asta del calibro, m. */
    readonly calibro: number
    checkEveryFrame(): void
    readonly clashes: (Hit & { step: string })[]
    /** Prova del controllo: sposta il calibro di dy (m, verso il basso se negativo) e riporta cosa tocca. */
    probeCaliper(dy: number): Hit[]
  }
}

/** Risposte date alla verifica, finché la pagina resta aperta. */
const risposteVerifica: (number | null)[] = LEZIONI.equilibratrice.domande.map(() => null)


export function createBalancer(section: Section): Balancer {
  const lcd = new ConsoleDisplay()
  const model = new BalancerModel(section, lcd.texture)
  const ctrl = new Controller()
  let spec = WHEELS[1]
  const xInnerOf = (s = spec) => LAYOUT.flangeFace - s.et - wheelGeometry(s).width / 2
  ctrl.b.setWheel(spec, xInnerOf())
  model.buildWheel(spec)
  /** Piani dei pesi adesivi riferiti al centro del cerchio, per disegnarli; undefined con i pesi a molla. */
  const adesivi = () => {
    if (ctrl.b.programma !== 'adesivi') return undefined
    const P = ctrl.b.piani, c = xInnerOf() + wheelGeometry(spec).width / 2
    return { int: { xl: P.int.x - c, sup: P.int.sup }, est: { xl: P.est.x - c, sup: P.est.sup } }
  }
  ctrl.onWeights = () => model.setWeights(ctrl.b.weights, spec, adesivi())
  /** Profilo interno del cerchio visto dal fianco della macchina: quota lungo l'albero e raggio. */
  const profilo = (): [number, number][] => {
    const h = wheelGeometry(spec).width / 2, c = xInnerOf() + h, out: [number, number][] = []
    for (let i = 0; i <= 28; i++) { const xl = -h + 0.002 + ((spec.et - 0.006 + h - 0.002) * i) / 28; out.push([c + xl, rimInnerRadius(spec, xl)]) }
    return out
  }
  let laserAcceso = false
  /** Macchina collegata: ampiezze attese (dal modello) e ricevute (dai segnali) nell'ultimo lancio, N. */
  let picchi = { a: 0, b: 0, ea: 0, eb: 0 }
  let evidenziato: string | null = null
  function collegata() {
    const aperto = (el.collegata as HTMLDetailsElement | undefined)?.open
    if (!aperto) { if (evidenziato) { model.highlight(null); evidenziato = null; changed = true } return }
    const b = ctrl.b
    if (b.omega > 15) {
      // atteso: ampiezza che il modello prevede a questa velocità; ricevuto: il picco del segnale arrivato
      const { fa, fb } = b.sensorForces()
      const sig = b.signals()
      picchi.ea = Math.max(picchi.ea, abs(fa)); picchi.eb = Math.max(picchi.eb, abs(fb))
      picchi.a = Math.max(picchi.a, Math.abs(sig.a)); picchi.b = Math.max(picchi.b, Math.abs(sig.b))
    } else if (ctrl.stato === 'carter') picchi = { a: 0, b: 0, ea: 0, eb: 0 } // nuovo lancio: si riparte da zero
    const visto = picchi.ea > 0
    const impulsi = Math.round(256 * (b.guasto === 'encoder' ? 1 - 0.03 : 1))
    setText(el['c-a'], visto ? `${num(picchi.ea, 1)} / ${num(picchi.a, 1)} N` : '—')
    setText(el['c-b'], visto ? `${num(picchi.eb, 1)} / ${num(picchi.b, 1)} N` : '—')
    setText(el['c-e'], visto ? `256 / ${impulsi}` : '—')
    let pezzo: string | null = null, testo = 'Avvia la misura: durante il lancio arrivano i dati.'
    if (visto) {
      if (picchi.eb > 0.3 && picchi.b < picchi.eb * 0.35) { pezzo = 'sensori'; testo = 'Il sensore B manda solo rumore mentre il modello si aspetta un segnale: controlla connettore e cavo del sensore B, poi il sensore. Il risultato di questa misura non è affidabile.' }
      else if (impulsi < 256) { pezzo = 'encoder'; testo = 'L\'encoder conta meno impulsi di quelli di un giro: l\'angolo letto scivola e i pesi finiscono nel punto sbagliato. Pulisci il disco e controlla le forcelle ottiche.' }
      else testo = 'Segnali ricevuti in linea con quelli attesi (la differenza è il rumore di fondo): la macchina è in ordine.'
    }
    setText(el.diagnosi, testo)
    if (pezzo !== evidenziato) { model.highlight(pezzo); evidenziato = pezzo; changed = true }
  }

  /** Pausa della simulazione: tutto resta com'è finché non si riprende. */
  let inPausa = false
  function disegnaProfilo() {
    const cv = el.profilo as HTMLCanvasElement | undefined, L = ctrl.letto
    if (!cv) return
    cv.hidden = !L && ctrl.stato !== 'laser'
    ;(el['nota-laser'] as HTMLElement).hidden = cv.hidden
    if (cv.hidden) return
    const g = cv.getContext('2d')!, P = profilo(), W = cv.width, H = cv.height
    g.clearRect(0, 0, W, H)
    const x0 = P[0][0] - 0.01, x1 = P[P.length - 1][0] + 0.02, r0 = Math.min(...P.map((q) => q[1])) - 0.012, r1 = Math.max(...P.map((q) => q[1])) + 0.008
    const X = (x: number) => 20 + ((x - x0) / (x1 - x0)) * (W - 40), Y = (r: number) => 34 + ((r - r0) / (r1 - r0)) * (H - 96)
    const n = Math.max(1, Math.floor((P.length - 1) * (L ? 1 : ctrl.laser)))
    g.strokeStyle = '#ff4a36'; g.lineWidth = 3; g.beginPath()
    P.slice(0, n + 1).forEach(([x, r], i) => (i ? g.lineTo(X(x), Y(r)) : g.moveTo(X(x), Y(r))))
    g.stroke()
    g.fillStyle = '#9aa3ad'; g.font = '13px system-ui, sans-serif'
    g.fillText('profilo interno del cerchio (lato macchina → razze)', 20, 18)
    if (!L) return
    const piani = ctrl.b.piani
    for (const [k, nome] of [['int', 'piano interno'], ['est', 'piano esterno']] as const) {
      const x = X(piani[k].x)
      g.strokeStyle = '#38c6f4'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x, 26); g.lineTo(x, H - 54); g.stroke(); g.setLineDash([])
      g.fillStyle = '#38c6f4'; g.textAlign = 'center'; g.fillText(nome, Math.min(W - 60, Math.max(60, x)), H - 40); g.textAlign = 'left'
    }
    g.fillStyle = '#f2f4f6'; g.font = '600 14px system-ui, sans-serif'
    g.fillText(`Ø ${num(L.diametro / 0.0254, 0)}″ · larghezza ${num(L.larghezza / 0.0254, 1)}″ · ${L.lega ? 'lega' : 'acciaio'} (rapporto induttivo ${num(L.rapporto, 2)})`, 20, H - 14)
  }

  let el: Record<string, HTMLElement> = {}
  let beltLen = 1
  model.root.traverse((o) => { if (o.userData.length) beltLen = o.userData.length })
  let pulse = 0
  let lastLcd = 0
  let changed = true

  // ---------- controllo di compenetrazione ----------

  const checker = new InterferenceCheck(model.root, (o) => model.isWheelOrMarker(o))
  const clashes: (Hit & { step: string })[] = []
  const seen = new Set<string>()
  let frame = 0, checkEvery = CHECK_EVERY
  function checkClash() {
    for (const h of checker.run(model.wheelSolids(), () => CLASH_TOL)) {
      const key = spec.id + '|' + ctrl.stato + '|' + h.part + '|' + h.solid
      if (seen.has(key)) continue
      seen.add(key)
      clashes.push({ ...h, step: ctrl.stato })
      console.warn(`[compenetrazione] Equilibratrice ${spec.label} · ${ctrl.stato} · ${PARTS[h.part]?.name ?? h.part} dentro ${h.solid} di ${num(h.depth * 1000, 1)} mm`)
    }
  }
  const setWheel = (id: string) => {
    const next = WHEELS.find((w) => w.id === id)!
    if (!ctrl.setWheel(next, xInnerOf(next))) return false
    spec = next
    ctrl.letto = null
    model.buildWheel(spec, ctrl.lega)
    changed = true
    return true
  }

  return {
    id: 'equilibratrice',
    name: 'Equilibratrice',
    subtitle: 'per ruote auto',
    workTab: 'Misura',
    model,
    parts: PARTS,
    order: ['pneumatico', 'cerchio', 'pesi', 'ghiera', 'cono', 'accessori', 'flangia', 'albero', 'cannotto', 'struttura', 'sensori', 'encoder', 'freno', 'cinghia', 'motore', 'scheda', 'modulo', 'elettrico', 'calibro', 'carter', 'console', 'vaschetta', 'telaio', 'mobile', 'pedale'],
    view: { target: [0.0, 0.85, 0.15], halfWidth: 1.15, dir: [1.5, 0.55, 0.55] },
    // L'operatore lavora davanti alla ruota: abbassa e alza il carter dalla maniglia, prende i pesi
    // dalla vaschetta e li aggancia a ore 12 sulla balconata indicata, tenendo ferma la ruota.
    operatore: () => {
      const geo = wheelGeometry(spec), cx = LAYOUT.flangeFace - spec.et, h = geo.width / 2
      const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
      let dx: THREE.Vector3 | null = null, sx: THREE.Vector3 | null = null, busto = 0.06
      const mano = ctrl.mano
      model.pesoMano.visible = ctrl.inMano
      if (mano) {
        const pa = ctrl.b.piani[mano.piano]
        // pesi a molla: sul bordo della balconata; adesivi: dentro il canale, entrando dal lato della macchina
        const cerchio = ctrl.b.programma === 'adesivi' ? V(pa.x - 0.03, AXIS_Y + pa.sup - 0.045, 0.03) : V(cx + (mano.piano === 'int' ? -1 : 1) * (h + 0.016), AXIS_Y + geo.rimR + 0.035, 0.03)
        const gomma = V(cx - 0.03, AXIS_Y + geo.tireR * 0.78, geo.tireR * 0.64)
        // un gesto alla volta: tasto di posizione con la sinistra, poi il peso dalla vaschetta al cerchio con la destra
        if (mano.fase === 'tasto') sx = model.tasto.getWorldPosition(V(0, 0, 0))
        else if (mano.fase === 'presa') dx = V(-0.1, 1.04, 0.2)
        else if (mano.fase === 'porta' || mano.fase === 'applica') { dx = cerchio; sx = gomma }
        busto = 0.1
      } else if (ctrl.guard !== ctrl.guardTarget || ctrl.stato === 'carter') {
        dx = model.maniglia.getWorldPosition(V(0, 0, 0))
        busto = 0.18
      }
      // la ruota: mani, braccia e busto le girano attorno
      const ostacoli = [{ c: V(cx, AXIS_Y, 0), asse: V(1, 0, 0), r: geo.tireR, h: geo.tireW / 2 }]
      // Il carter, quando scende, arriva a 43 cm dall'asse verso l'operatore: finché non è tutto alzato
      // l'operatore sta un passo indietro, e si avvicina alla ruota solo a carter aperto.
      const aperto = ctrl.guardTarget !== 0 && Math.abs(ctrl.guard - ctrl.guardTarget) < 0.08
      if (ctrl.guard > -1.0) ostacoli.push({ c: V(0.24, AXIS_Y, 0), asse: V(1, 0, 0), r: 0.42, h: 0.22 })
      return { x: 0.07, z: aperto ? 0.58 : 0.86, ry: 0, dx, sx, busto, ostacoli, inMano: model.pesoMano }
    },
    physicsText: TEXT,
    get busy() { return ctrl.busy },
    // mentre il tastatore lavora la vista si avvicina e la ruota diventa trasparente: altrimenti resterebbe nascosto
    cameraView() {
      return ctrl.stato === 'rilievo' || ctrl.stato === 'laser' ? { target: [xInnerOf() - 0.05, AXIS_Y - 0.1, 0], halfWidth: 0.44, dir: [0.25, 0.15, 1] } : null
    },

    test: {
      setWheel,
      measure() { ctrl.measure() },
      applyWeights() { ctrl.applyWeights() },
      toggleGuard() { ctrl.toggleGuard() },
      get stato() { return ctrl.stato },
      get calibro() { return model.calSlide.position.x },
      checkEveryFrame() { checkEvery = 1 },
      clashes,
      probeCaliper(dy) {
        const y = model.calSlide.position.y
        model.calSlide.position.y = y + dy
        const hits = checker.run(model.wheelSolids(), () => CLASH_TOL).filter((h) => h.part === 'calibro')
        model.calSlide.position.y = y
        return hits
      },
    },

    mount(pane) {
      pane.innerHTML = PANE
      montaLezione(pane, LEZIONI.equilibratrice, risposteVerifica)
      el = {}
      pane.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (el[e.dataset.id!] = e))
      const sel = el.ruota as HTMLSelectElement
      for (const w of WHEELS) sel.append(new Option(w.label, w.id))
      sel.value = spec.id
      sel.addEventListener('change', () => { if (!setWheel(sel.value)) sel.value = spec.id })
      el.misura.addEventListener('click', () => ctrl.measure())
      el.pesi.addEventListener('click', () => ctrl.applyWeights())
      el.nuova.addEventListener('click', () => ctrl.newWheel())
      el.tasta.addEventListener('click', () => ctrl.rileva())
      const gu = el.guasto as HTMLSelectElement
      gu.value = ctrl.b.guasto
      gu.addEventListener('change', () => { ctrl.b.guasto = gu.value as typeof ctrl.b.guasto; ctrl.b.perso = 0; picchi = { a: 0, b: 0, ea: 0, eb: 0 }; changed = true })
      el.pausa.addEventListener('click', () => { if (ctrl.busy || inPausa) { inPausa = !inPausa; changed = true } })
      el.ferma.addEventListener('click', () => { inPausa = false; ctrl.ferma(); changed = true })
      const cer = el.cerchio as HTMLSelectElement
      cer.value = ctrl.lega ? 'lega' : 'acciaio'
      cer.addEventListener('change', () => {
        const lega = cer.value === 'lega'
        if (!ctrl.setCerchio(lega)) { cer.value = ctrl.lega ? 'lega' : 'acciaio'; return }
        ctrl.lega = lega
        ctrl.letto = null
        model.buildWheel(spec, lega)
        changed = true
      })
      el.laser.addEventListener('click', () => ctrl.scansione())
      disegnaProfilo()
      el.carter.addEventListener('click', () => ctrl.toggleGuard())
      requestAnimationFrame(() => drawScope(el.scope as HTMLCanvasElement, ctrl.scopeA, ctrl.scopeB, ctrl.scopeHead))
    },

    update(dt, now, flows) {
      // in pausa il tempo della macchina è fermo: si può girare attorno, sezionare e leggere i valori
      if (inPausa) { if (changed) { changed = false; return true } return false }
      let moving = ctrl.update(dt)
      const b = ctrl.b
      model.rotor.rotation.x = b.angle
      model.guard.rotation.x = ctrl.guard
      model.calSlide.position.x = ctrl.cal
      if (model.trasparenza(ctrl.stato === 'rilievo' || ctrl.stato === 'laser')) moving = true
      if (ctrl.stato === 'rilievo') model.tastatore(ctrl.calR)
      if (ctrl.stato === 'laser') { model.laser(profilo(), ctrl.laser); laserAcceso = true; disegnaProfilo() }
      else if (laserAcceso) { model.laser(null); laserAcceso = false; moving = true; disegnaProfilo() }

      // cinghia: la trama scorre alla velocità periferica della puleggia
      model.beltMap.offset.x -= ((b.omega * 0.078 * dt) / beltLen) * model.beltMap.repeat.x

      // forze centrifughe sui due piani e sensori che si illuminano con la forza
      const w2 = b.omega ** 2
      const ui = b.total('int'), uo = b.total('est')
      model.setArrows(flows && b.omega > 1, [
        { x: b.xInner, angle: arg(ui), force: abs(ui) * w2 },
        { x: b.xOuter, angle: arg(uo), force: abs(uo) * w2 },
      ])
      const { fa, fb } = b.sensorForces()
      const s = Math.sin(b.angle), c = Math.cos(b.angle)
      const inst = [fa.re * s + fa.im * c, fb.re * s + fb.im * c]
      model.piezo.forEach((m, i) => (m.emissiveIntensity = flows ? Math.min(Math.abs(inst[i]) * 0.5, 1.6) : 0))

      // segnali che corrono nei cavi durante la misura
      const live = flows && (ctrl.stato === 'lancio' || ctrl.stato === 'misura' || ctrl.stato === 'frenata')
      pulse += dt * 0.9
      for (const cab of model.cables) {
        const on = live && (cab.kind !== 'display' || ctrl.stato === 'misura')
        cab.dots.forEach((d, i) => {
          d.visible = on
          if (on) cab.curve.getPointAt((((pulse * (cab.kind === 'encoder' ? 1.6 : 1) + i / cab.dots.length) % 1) + 1) % 1, d.position)
        })
      }
      if ((moving || changed) && ++frame % checkEvery === 0) checkClash()

      let redraw = moving || live || changed
      changed = false
      if (!moving || now - lastLcd > 66) {
        lastLcd = now
        if (lcd.draw(ctrl.display(spec.rimInch, spec.rimWidthInch))) redraw = true
        if (ctrl.spinning && el.scope) drawScope(el.scope as HTMLCanvasElement, ctrl.scopeA, ctrl.scopeB, ctrl.scopeHead)
      }
      return redraw
    },

    refresh() {
      const ds = ctrl.display(spec.rimInch, spec.rimWidthInch)
      if (el.messaggio) {
        setText(el.messaggio, inPausa ? 'In pausa: la simulazione è ferma. Puoi girare la vista, sezionare e leggere la scheda Fisica. ' + ctrl.messaggio : ctrl.messaggio)
        collegata()
        ;(el.pausa as HTMLButtonElement).disabled = !ctrl.busy && !inPausa
        setText(el.pausa, inPausa ? '▶ Riprendi' : '⏸ Pausa')
        ;(el.ferma as HTMLButtonElement).disabled = !ctrl.busy
        for (const [e, v] of [[el['r-int'], ds.int], [el['r-est'], ds.est]] as const) {
          setText(e, v === 'OK' || v === '---' ? v : v + ' g')
          e.classList.toggle('ok', v === 'OK')
        }
        const apart = model.exploded > 0.01
        const misura = el.misura as HTMLButtonElement
        misura.disabled = ctrl.busy || apart
        setText(misura, apart ? 'Rimonta per misurare' : '▶ Avvia misura')
        ;(el.pesi as HTMLButtonElement).disabled = ctrl.stato !== 'risultato' || !ctrl.result || (ctrl.result.int.shown === 0 && ctrl.result.est.shown === 0)
        ;(el.nuova as HTMLButtonElement).disabled = ctrl.busy
        ;(el.tasta as HTMLButtonElement).disabled = ctrl.busy
        ;(el.laser as HTMLButtonElement).disabled = ctrl.busy
        ;(el.cerchio as HTMLSelectElement).disabled = ctrl.busy
        ;(el.ruota as HTMLSelectElement).disabled = ctrl.busy
      }
      return { status: ds.status, detail: `${Math.round(ds.rpm)} giri/min` }
    },

    physics() {
      const b = ctrl.b
      const { fa, fb } = b.sensorForces()
      const r = ctrl.result, v = ctrl.vero
      const rows: [string, string][] = [
        ['Velocità', `${num((b.omega * 30) / Math.PI, 0)} giri/min · ${num(b.omega)} rad/s`],
        ['Velocità di misura', `${MACHINE.rpmMeasure} giri/min ${IND}`],
        ['Forza sensore A', `${num(abs(fa), 2)} N`],
        ['Forza sensore B', `${num(abs(fb), 2)} N`],
        ['Coppia alla ruota', `${num(b.torque, 1)} N·m ${IND}`],
        ['Massa ruota', `${num(spec.mass, 0)} kg ${IND}`],
        ['Inerzia rotante', `${num(b.inertia, 2)} kg·m² ${IND}`],
        ['Energia cinetica', `${num(0.5 * b.inertia * b.omega ** 2, 0)} J`],
        ['Distanza a', `${num(b.xInner * 1000, 0)} mm`],
        ['Larghezza b', `${num(b.geo.width * 1000, 0)} mm`],
        ['Programma', b.programma === 'adesivi' ? 'pesi adesivi (cerchio in lega)' : 'pesi a molla (cerchio in acciaio)'],
        ['Piano interno: distanza / raggio', `${num(b.piani.int.x * 1000, 0)} / ${num(b.piani.int.r * 1000, 0)} mm`],
        ['Piano esterno: distanza / raggio', `${num(b.piani.est.x * 1000, 0)} / ${num(b.piani.est.r * 1000, 0)} mm`],
        ['Compenetrazioni con la ruota', `${clashes.length}`],
      ]
      if (r && v) {
        rows.push(
          ['Interno: misurato / reale', `${num(r.int.grams)} / ${num(v.int)} g`],
          ['Esterno: misurato / reale', `${num(r.est.grams)} / ${num(v.est)} g`],
          ['Squilibrio statico', `${num(r.staticG)} g`],
        )
      }
      return rows
    },
  }
}
