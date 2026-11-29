import { Section } from '../core/section'
import { Machine, View, IND } from '../core/machine'
import { nav } from '../core/nav'
import { num, setText } from '../ui'
import { PARTS, ORDER } from './parts'
import { AssettoModel, RAGGIO, Angolo } from './model'
import { SPEC, TIPICI, convergenzaMm, strisciamento, braccioATerra, tirante, dentro } from './physics'

type Co = Generator<void, void, number>

/** Di quante volte convergenza e campanatura sono ingrandite nel disegno quando la spunta è attiva. */
const GUADAGNO = 8

const VISTE: Record<Exclude<Angolo, 'nessuno'>, View> = {
  convergenza: { target: [0, 0.3, -0.22], halfWidth: 1.2, dir: [0, 1, 0.03] },
  campanatura: { target: [0, 0.46, 0], halfWidth: 1.08, dir: [0, 0.1, -1] },
  incidenza: { target: [-0.8, 0.46, 0], halfWidth: 0.78, dir: [-1, 0.07, -0.02] },
}
const CASA: View = { target: [0, 0.4, 0.1], halfWidth: 1.15, dir: [0.9, 0.75, -1.25] }

const QUIZ: { d: string; r: string[]; ok: number; perche: string }[] = [
  {
    d: 'I pneumatici anteriori sono consumati «a piuma» sui bordi esterni. Quale angolo controlli per primo?',
    r: ['La convergenza', 'L\'incidenza', 'La pressione del pneumatico di scorta'],
    ok: 0,
    perche: 'Con troppa convergenza le ruote strisciano di lato a ogni metro: il battistrada si consuma a piuma, di solito partendo dai bordi esterni.',
  },
  {
    d: 'Visto di fronte, il pneumatico ha la sommità che rientra verso l\'auto. Che campanatura è?',
    r: ['Positiva', 'Negativa', 'Nulla'],
    ok: 1,
    perche: 'Sommità verso l\'interno = campanatura negativa. Aiuta in curva, ma se è troppa consuma la spalla interna.',
  },
  {
    d: 'Dopo una curva il volante non torna dritto da solo. Quale angolo è probabilmente scarso?',
    r: ['La campanatura', 'La convergenza', 'L\'incidenza'],
    ok: 2,
    perche: 'L\'incidenza crea il braccio a terra: l\'impronta del pneumatico resta dietro al punto in cui l\'asse di sterzo tocca terra e viene «trascinata» dritta. Poca incidenza, poco ritorno.',
  },
]

const PANE = `
  <p data-id="messaggio" class="messaggio"></p>
  <div class="manometro">
    <div><small>Convergenza</small><b data-id="m-conv"></b></div>
    <div><small>Campanatura</small><b data-id="m-camp"></b></div>
    <div><small>Incidenza</small><b data-id="m-inc"></b></div>
  </div>
  <div class="riga">
    <button data-id="v-conv" style="padding:6px 2px;min-width:0;font-size:13px">Convergenza<br><small>dall'alto</small></button>
    <button data-id="v-camp" style="padding:6px 2px;min-width:0;font-size:13px">Campanatura<br><small>di fronte</small></button>
    <button data-id="v-inc" style="padding:6px 2px;min-width:0;font-size:13px">Incidenza<br><small>di lato</small></button>
  </div>
  <label class="campo">Convergenza totale <output data-id="o-conv"></output>
    <input data-id="conv" type="range" min="-100" max="100" step="5" /></label>
  <label class="campo">Campanatura <output data-id="o-camp"></output>
    <input data-id="camp" type="range" min="-300" max="300" step="10" /></label>
  <label class="campo">Incidenza <output data-id="o-inc"></output>
    <input data-id="inc" type="range" min="0" max="1000" step="25" /></label>
  <label class="spunta"><input data-id="amplifica" type="checkbox" checked /> Disegno ingrandito ${GUADAGNO} volte per convergenza e campanatura: i numeri restano quelli veri</label>
  <label class="spunta"><input data-id="marcia" type="checkbox" /> Ruote in marcia</label>
  <div class="riga">
    <button data-id="lezione" class="primario">▶ Lezione guidata</button>
    <button data-id="azzera">Riporta in tolleranza</button>
  </div>
  <div data-id="avvisi" class="avvisi" role="status"></div>
  <h3>Verifica</h3>
  <div data-id="quiz"></div>`

const TEXT = `
  <h3>Tre angoli, tre effetti</h3>
  <p>L'assetto ruote è la posizione delle ruote rispetto all'auto e alla strada. Gli angoli principali dell'avantreno sono tre: <b>convergenza</b> (vista dall'alto), <b>campanatura</b> (vista di fronte) e <b>incidenza</b> (vista di lato). Sono angoli piccoli, spesso meno di un grado: per questo nel disegno convergenza e campanatura si possono ingrandire.</p>
  <h3>Convergenza</h3>
  <p>È l'angolo tra la direzione in cui punta la ruota e la direzione in cui va l'auto. Convergenti: i davanti delle ruote si avvicinano. Divergenti: si allontanano. Una ruota che non punta dove va l'auto è costretta a strisciare di lato: per un angolo <code>δ</code> lo strisciamento è <code>tan δ</code> metri per ogni metro percorso. Si misura anche in millimetri sul bordo dei cerchi: <code>c = D · sin(δ<sub>tot</sub>)</code>. Si regola con la lunghezza dei tiranti dello sterzo.</p>
  <h3>Campanatura</h3>
  <p>È l'inclinazione della ruota rispetto alla verticale. Negativa se la sommità rientra verso l'auto, positiva se sporge. In curva la scocca si corica e una leggera campanatura negativa tiene il battistrada della ruota esterna ben appoggiato; se è troppa, in rettilineo lavora solo la spalla interna.</p>
  <h3>Incidenza</h3>
  <p>È l'inclinazione all'indietro dell'asse di sterzo vista di lato. L'asse tocca terra davanti al centro dell'impronta del pneumatico: la distanza è il braccio a terra longitudinale, <code>b = R · tan(incidenza)</code>. L'impronta viene trascinata dietro quel punto, come la ruota di un carrello: è ciò che riporta il volante al centro e dà stabilità in rettilineo. Più incidenza vuol dire più ritorno ma sterzo più pesante.</p>
  <h3>Tolleranze</h3>
  <p>Ogni veicolo ha i suoi valori, dati dal costruttore con una tolleranza. Quelli usati qui sono campi tipici di un'auto stradale ${IND}: convergenza totale da ${num(TIPICI.convergenza[0], 1)}° a ${num(TIPICI.convergenza[1], 1)}°, campanatura da ${num(TIPICI.campanatura[0], 1)}° a ${num(TIPICI.campanatura[1], 1)}°, incidenza da ${num(TIPICI.incidenza[0], 1)}° a ${num(TIPICI.incidenza[1], 1)}°.</p>`

const segno = (v: number, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d)

export function createAssetto(section: Section): Machine {
  const model = new AssettoModel(section)
  const a = { conv: 0.1, camp: -0.5, inc: 5 }
  let amplifica = true, marcia = false
  let mostra: Angolo = 'convergenza'
  let job: Co | null = null
  let messaggio = 'Scegli un angolo, muovi i cursori e guarda cosa cambia. Oppure avvia la lezione guidata.'
  let cambiato = true, tempo = 0
  const risposte: (number | null)[] = QUIZ.map(() => null)
  let el: Record<string, HTMLElement> = {}

  const statoDi = (): string => {
    if (mostra === 'convergenza') return Math.abs(a.conv) < 0.025 ? 'ALLINEATE' : a.conv > 0 ? 'CONVERGENTI' : 'DIVERGENTI'
    if (mostra === 'campanatura') return Math.abs(a.camp) < 0.05 ? 'CAMPANATURA NULLA' : a.camp < 0 ? 'CAMPANATURA NEGATIVA' : 'CAMPANATURA POSITIVA'
    if (mostra === 'incidenza') return `INCIDENZA ${segno(a.inc, 1)}°`
    return ''
  }
  const disegna = () => {
    model.applica({ ...a, guadagno: amplifica ? GUADAGNO : 1, mostra, stato: statoDi() })
    cambiato = true
  }
  const guarda = (m: Exclude<Angolo, 'nessuno'>) => { mostra = m; nav.frame(VISTE[m]); disegna() }

  // ---------- lezione guidata ----------
  function* attesa(s: number): Co { let t = 0; while (t < s) t += yield }
  function* verso(k: 'conv' | 'camp' | 'inc', a1: number, s: number): Co {
    const a0 = a[k]
    let t = 0
    while (t < s) {
      t += yield
      const u = Math.min(1, t / s), e = u * u * (3 - 2 * u)
      a[k] = a0 + (a1 - a0) * e
      disegna()
    }
  }
  function* lezione(): Co {
    a.conv = 0; a.camp = 0; a.inc = 5
    guarda('convergenza')
    messaggio = '1 di 3 · Convergenza, vista dall\'alto. Ruote allineate: puntano esattamente dove va l\'auto.'
    yield* attesa(3)
    messaggio = 'Convergenti: i davanti delle ruote si avvicinano. Il pneumatico striscia di lato e si consuma a piuma dai bordi esterni.'
    yield* verso('conv', 0.9, 2.2); yield* attesa(3)
    messaggio = 'Divergenti: i davanti si allontanano. Lo strisciamento c\'è lo stesso, ma consuma i bordi interni.'
    yield* verso('conv', -0.9, 3); yield* attesa(3)
    messaggio = 'Si corregge allungando o accorciando i tiranti dello sterzo, in modo uguale sui due lati, fino a rientrare in tolleranza.'
    yield* verso('conv', 0.1, 2.2); yield* attesa(2.6)
    guarda('campanatura')
    messaggio = '2 di 3 · Campanatura, vista di fronte: quanto la ruota è inclinata rispetto alla verticale.'
    yield* attesa(3)
    messaggio = 'Negativa: la sommità rientra. Un poco aiuta in curva; troppa fa lavorare solo la spalla interna.'
    yield* verso('camp', -2.6, 2.4); yield* attesa(3)
    messaggio = 'Positiva: la sommità sporge. Il peso va sulla spalla esterna.'
    yield* verso('camp', 2.2, 3); yield* attesa(3)
    messaggio = 'In tolleranza: il battistrada appoggia su tutta la larghezza.'
    yield* verso('camp', -0.5, 2.2); yield* attesa(2.4)
    guarda('incidenza')
    messaggio = '3 di 3 · Incidenza, vista di lato: l\'asse di sterzo è inclinato all\'indietro e tocca terra davanti all\'impronta.'
    yield* attesa(3.4)
    messaggio = 'Più incidenza: il braccio a terra si allunga. Lo sterzo torna al centro con più forza, ma è più pesante.'
    yield* verso('inc', 9, 2.4); yield* attesa(3)
    messaggio = 'Poca incidenza: sterzo leggero, ma il volante non torna dritto e l\'auto è nervosa in rettilineo.'
    yield* verso('inc', 1, 3); yield* attesa(3)
    yield* verso('inc', 5, 2)
    messaggio = 'Lezione finita. Prova tu con i cursori, poi rispondi alle tre domande della verifica qui sotto.'
  }

  // ---------- pannello ----------
  const avvisi = () => {
    const r: string[] = []
    const perRuota = a.conv / 2
    if (!dentro(a.conv, TIPICI.convergenza)) r.push(`Convergenza fuori tolleranza: ogni ruota striscia di lato ${num(strisciamento(perRuota), 1)} m per ogni chilometro. Consumo a piuma sui bordi ${a.conv > 0 ? 'esterni' : 'interni'}.`)
    if (!dentro(a.camp, TIPICI.campanatura)) r.push(`Campanatura fuori tolleranza: lavora di più la spalla ${a.camp < 0 ? 'interna' : 'esterna'} del pneumatico.`)
    if (!dentro(a.inc, TIPICI.incidenza)) r.push(a.inc < TIPICI.incidenza[0] ? 'Incidenza scarsa: poco ritorno del volante, auto meno stabile in rettilineo.' : 'Incidenza abbondante: sterzo pesante in manovra.')
    return r
  }
  const quizHtml = () => QUIZ.map((q, i) => `
    <fieldset class="domanda" style="border:1px solid var(--linea);border-radius:var(--r);margin:0 0 10px;padding:8px 12px">
      <legend style="font-size:13px;padding:0 6px">Domanda ${i + 1} di ${QUIZ.length}</legend>
      <p style="margin:4px 0 8px;font-size:14px">${q.d}</p>
      ${q.r.map((t, k) => `<label class="spunta" style="margin:6px 0"><input type="radio" name="q${i}" data-q="${i}" data-k="${k}" ${risposte[i] === k ? 'checked' : ''}/> ${t}</label>`).join('')}
      <p data-esito="${i}" class="legenda" style="font-size:13px;min-height:1.2em"></p>
    </fieldset>`).join('') + '<p data-id="voto" class="messaggio"></p>'
  const esiti = () => {
    QUIZ.forEach((q, i) => {
      const p = el.quiz.querySelector<HTMLElement>(`[data-esito="${i}"]`)
      if (!p) return
      const r = risposte[i]
      p.textContent = r === null ? '' : (r === q.ok ? '✓ Giusto. ' : '✗ Non è questa. ') + q.perche
      p.style.color = r === null ? '' : r === q.ok ? 'var(--ok)' : '#ff8d7a'
    })
    const fatte = risposte.filter((r) => r !== null).length
    const giuste = risposte.filter((r, i) => r === QUIZ[i].ok).length
    const voto = el.quiz.querySelector<HTMLElement>('[data-id=voto]')
    if (voto) voto.textContent = fatte === QUIZ.length ? `Risposte giuste: ${giuste} su ${QUIZ.length}.` : ''
  }

  return {
    id: 'assetto',
    name: 'Assetto ruote',
    subtitle: 'Convergenza, campanatura, incidenza',
    workTab: 'Assetto',
    model,
    parts: PARTS,
    order: ORDER,
    view: CASA,
    physicsText: TEXT,
    get busy() { return job !== null },

    mount(pane) {
      pane.innerHTML = PANE
      el = {}
      for (const e of pane.querySelectorAll<HTMLElement>('[data-id]')) el[e.dataset.id!] = e
      const inp = (k: 'conv' | 'camp' | 'inc') => el[k] as HTMLInputElement
      const sync = () => { for (const k of ['conv', 'camp', 'inc'] as const) inp(k).value = String(Math.round(a[k] * 100)) }
      sync()
      for (const k of ['conv', 'camp', 'inc'] as const) {
        inp(k).addEventListener('input', () => {
          job = null
          a[k] = +inp(k).value / 100
          const m = k === 'conv' ? 'convergenza' : k === 'camp' ? 'campanatura' : 'incidenza'
          if (mostra !== m) guarda(m)
          else disegna()
        })
      }
      el['v-conv'].addEventListener('click', () => { job = null; guarda('convergenza') })
      el['v-camp'].addEventListener('click', () => { job = null; guarda('campanatura') })
      el['v-inc'].addEventListener('click', () => { job = null; guarda('incidenza') })
      el.amplifica.addEventListener('change', () => { amplifica = (el.amplifica as HTMLInputElement).checked; disegna() })
      el.marcia.addEventListener('change', () => { marcia = (el.marcia as HTMLInputElement).checked; if (!marcia) model.marcia(false, 0, 0); cambiato = true })
      el.lezione.addEventListener('click', () => {
        if (job) { job = null; messaggio = 'Lezione fermata: puoi continuare con i cursori.' }
        else job = lezione()
        cambiato = true
      })
      el.azzera.addEventListener('click', () => { job = null; a.conv = 0.1; a.camp = -0.5; a.inc = 5; messaggio = 'Angoli riportati in tolleranza.'; disegna() })
      el.quiz.innerHTML = quizHtml()
      el.quiz.addEventListener('change', (e) => {
        const t = e.target as HTMLInputElement
        if (t.dataset.q === undefined) return
        risposte[+t.dataset.q] = +t.dataset.k!
        esiti()
      })
      esiti()
      ;(el.amplifica as HTMLInputElement).checked = amplifica
      ;(el.marcia as HTMLInputElement).checked = marcia
      disegna()
    },

    update(dt, _now, _flows) {
      let mosso = false
      if (job) {
        const r = job.next(dt)
        if (r.done) job = null
        mosso = true
      }
      tempo += dt
      if (model.marcia(marcia, dt, tempo)) mosso = true
      if (cambiato) { cambiato = false; mosso = true }
      return mosso
    },

    refresh() {
      const ok = dentro(a.conv, TIPICI.convergenza) && dentro(a.camp, TIPICI.campanatura) && dentro(a.inc, TIPICI.incidenza)
      if (el.messaggio) {
        setText(el.messaggio, messaggio)
        setText(el['m-conv'], `${segno(a.conv)}°`)
        setText(el['m-camp'], `${segno(a.camp, 1)}°`)
        setText(el['m-inc'], `${segno(a.inc, 1)}°`)
        setText(el['o-conv'], `${segno(a.conv)}° · ${segno(convergenzaMm(a.conv), 1)} mm sul cerchio · ${Math.abs(a.conv) < 0.025 ? 'allineate' : a.conv > 0 ? 'convergenti' : 'divergenti'}`)
        setText(el['o-camp'], `${segno(a.camp, 1)}° · ${Math.abs(a.camp) < 0.05 ? 'nulla' : a.camp < 0 ? 'negativa' : 'positiva'}`)
        setText(el['o-inc'], `${segno(a.inc, 1)}° · braccio a terra ${num(braccioATerra(RAGGIO, a.inc), 0)} mm`)
        setText(el.lezione, job ? '■ Ferma la lezione' : '▶ Lezione guidata')
        for (const k of ['conv', 'camp', 'inc'] as const) {
          const i = el[k] as HTMLInputElement
          if (job && document.activeElement !== i) i.value = String(Math.round(a[k] * 100))
        }
        const html = avvisi().map((t) => `<p>${t} ${IND}</p>`).join('')
        if (el.avvisi.dataset.html !== html) { el.avvisi.innerHTML = html; el.avvisi.dataset.html = html }
      }
      return { status: ok ? 'IN TOLLERANZA' : 'FUORI TOLLERANZA', detail: `conv. ${segno(convergenzaMm(a.conv), 1)} mm` }
    },

    physics() {
      const r = a.conv / 2
      return [
        ['Convergenza totale', `${segno(a.conv)}° (${segno(a.conv * 60, 0)}′)`],
        ['Convergenza per ruota', `${segno(r, 3)}°`],
        ['Convergenza sul cerchio', `${segno(convergenzaMm(a.conv), 1)} mm`],
        ['Strisciamento laterale', `${num(strisciamento(r), 1)} m per km`],
        ['Variazione di ogni tirante', `${segno(tirante(r), 2)} mm ${IND}`],
        ['Campanatura', `${segno(a.camp, 1)}°`],
        ['Incidenza', `${segno(a.inc, 1)}°`],
        ['Braccio a terra longitudinale', `${num(braccioATerra(RAGGIO, a.inc), 0)} mm`],
        ['Inclinazione trasversale dell\'asse', `${num(SPEC.kpi, 0)}° ${IND}`],
      ]
    },
  }
}
