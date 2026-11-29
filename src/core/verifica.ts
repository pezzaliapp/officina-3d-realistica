/** Una domanda a risposta multipla con la spiegazione della risposta giusta. */
export interface Domanda { d: string; r: string[]; ok: number; perche: string }

/** Parte didattica di una macchina: cosa si impara, come seguire la lezione e le domande di verifica. */
export interface Lezione {
  obiettivi: string[]
  /** Come si segue la lezione in questa macchina (es. quale pulsante avvia il ciclo commentato). */
  come: string
  domande: Domanda[]
}

/**
 * Aggiunge in fondo al pannello di lavoro la sezione per la formazione: obiettivi, lezione e verifica.
 * Le risposte date restano in risposte (un valore per domanda, null = non risposta) finché la pagina è aperta;
 * non vengono salvate né inviate da nessuna parte.
 */
export function montaLezione(pane: HTMLElement, lez: Lezione, risposte: (number | null)[]) {
  const box = document.createElement('div')
  box.className = 'lezione'
  box.innerHTML = `
    <h3>Lezione</h3>
    <p class="legenda" style="font-size:13px;margin:0 0 6px">Cosa impari:</p>
    <ul style="margin:0 0 8px;padding-left:20px;font-size:14px">${lez.obiettivi.map((o) => `<li>${o}</li>`).join('')}</ul>
    <p class="legenda" style="font-size:13px;margin:0 0 10px">${lez.come}</p>
    <h3>Verifica</h3>
    ${lez.domande.map((q, i) => `
    <fieldset style="border:1px solid var(--linea);border-radius:var(--r);margin:0 0 10px;padding:8px 12px">
      <legend style="font-size:13px;padding:0 6px">Domanda ${i + 1} di ${lez.domande.length}</legend>
      <p style="margin:4px 0 8px;font-size:14px">${q.d}</p>
      ${q.r.map((t, k) => `<label class="spunta" style="margin:6px 0"><input type="radio" name="q${i}" data-q="${i}" data-k="${k}" ${risposte[i] === k ? 'checked' : ''}/> ${t}</label>`).join('')}
      <p data-esito="${i}" class="legenda" style="font-size:13px;min-height:1.2em"></p>
    </fieldset>`).join('')}
    <p data-voto class="messaggio"></p>`
  const esiti = () => {
    lez.domande.forEach((q, i) => {
      const p = box.querySelector<HTMLElement>(`[data-esito="${i}"]`)!
      const r = risposte[i]
      p.textContent = r === null ? '' : (r === q.ok ? '✓ Giusto. ' : '✗ Non è questa. ') + q.perche
      p.style.color = r === null ? '' : r === q.ok ? 'var(--ok)' : '#ff8d7a'
    })
    const fatte = risposte.filter((r) => r !== null).length
    const giuste = risposte.filter((r, i) => r === lez.domande[i].ok).length
    box.querySelector<HTMLElement>('[data-voto]')!.textContent = fatte === lez.domande.length ? `Risposte giuste: ${giuste} su ${lez.domande.length}.` : ''
  }
  box.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.q === undefined) return
    risposte[+t.dataset.q] = +t.dataset.k!
    esiti()
  })
  esiti()
  pane.appendChild(box)
}

export const LEZIONI: Record<string, Lezione> = {
  equilibratrice: {
    obiettivi: ['perché una ruota squilibrata vibra', 'la differenza tra squilibrio statico e dinamico', 'dove vanno applicati i pesi e perché'],
    come: 'Premi «Avvia misura», poi «Applica pesi»: i messaggi in alto spiegano ogni passaggio. La scheda Fisica mostra i numeri mentre la macchina lavora.',
    domande: [
      { d: 'Una ruota sta ferma in qualsiasi posizione sull\'albero (statica a posto), ma in marcia il volante vibra. Quale squilibrio resta?', r: ['Statico', 'Dinamico', 'Nessuno: è colpa della strada'], ok: 1, perche: 'Due masse su piani diversi e da parti opposte si compensano da ferme, ma in rotazione formano una coppia che fa oscillare la ruota: è lo squilibrio dinamico, e servono pesi su due piani.' },
      { d: 'Rispetto al punto pesante della ruota, dove si mette il contrappeso?', r: ['Sullo stesso punto', 'A 90°', 'Dalla parte opposta, a 180°'], ok: 2, perche: 'Il peso deve creare una forza centrifuga uguale e contraria a quella del punto pesante: quindi dalla parte opposta rispetto all\'asse.' },
      { d: 'Perché la ruota va centrata con il cono adatto e serrata bene sulla flangia?', r: ['Perché un centraggio sbagliato viene letto come uno squilibrio che non c\'è', 'Solo per non rovinare il cerchio', 'Per far girare la ruota più veloce'], ok: 0, perche: 'Se l\'asse di rotazione sulla macchina non coincide con quello sul mozzo, la macchina misura e fa correggere uno squilibrio che sull\'auto non esiste.' },
    ],
  },
  smontagomme: {
    obiettivi: ['le fasi del lavoro: stallonatura, bloccaggio, smontaggio, montaggio, gonfiaggio', 'a cosa serve il canale del cerchio', 'le regole di sicurezza nel gonfiaggio'],
    come: 'Premi «Ciclo completo»: la macchina esegue tutte le fasi e i messaggi in alto le spiegano una per una. Con «Ferma» ti soffermi su un passaggio.',
    domande: [
      { d: 'Qual è la prima cosa da fare prima di stallonare?', r: ['Lubrificare il battistrada', 'Sgonfiare del tutto il pneumatico togliendo il meccanismo della valvola', 'Bloccare il cerchio sul piatto'], ok: 1, perche: 'Con aria dentro la lama non stacca il tallone e il pneumatico può reagire con violenza: si sgonfia sempre completamente prima.' },
      { d: 'Perché, mentre l\'utensile fa scavalcare il bordo al tallone, la parte opposta del tallone deve stare nel canale del cerchio?', r: ['Per non sporcare il cerchio', 'Perché nel canale il diametro è minore e il tallone guadagna il gioco che serve dall\'altra parte', 'Per far girare il piatto più piano'], ok: 1, perche: 'Il tallone ha un cerchietto d\'acciaio che non si allunga: solo scendendo nel canale, più stretto, lascia abbastanza gioco per passare sopra il bordo senza strapparsi.' },
      { d: 'Gonfiando, i talloni non vanno in sede. Cosa fai?', r: ['Aumento la pressione finché scattano', 'Sgonfio, lubrifico i talloni, riposiziono e riprovo senza superare la pressione massima di tallonamento', 'Batto sul fianco con un martello'], ok: 1, perche: 'Superare la pressione massima indicata dal costruttore può far scoppiare il pneumatico. Si sgonfia, si cerca la causa e si riprova.' },
    ],
  },
  sollevatore: {
    obiettivi: ['come si posizionano bracci e tamponi sui diversi veicoli', 'come si ripartisce il peso sui quattro bracci', 'le sicurezze: uomo presente, madrevite di sicurezza, blocco dei bracci'],
    come: 'Scegli il veicolo e premi «Ciclo completo»: l\'auto entra, i bracci vanno sotto i punti di sollevamento e il ponte sale. Prova poi a spostare l\'auto e a cambiare il carico per vedere gli avvisi.',
    domande: [
      { d: 'Dove vanno messi i tamponi?', r: ['Dove capita, purché siano quattro', 'Sotto i punti di sollevamento indicati dal costruttore del veicolo', 'Sotto il motore e sotto il serbatoio'], ok: 1, perche: 'Solo i punti previsti dal costruttore reggono il peso senza deformare la scocca e tengono il veicolo stabile.' },
      { d: 'Cosa vuol dire «comando a uomo presente»?', r: ['Che serve un secondo operatore', 'Che il ponte si muove solo finché il pulsante resta premuto', 'Che il ponte sale da solo fino in cima'], ok: 1, perche: 'Appena si lascia il pulsante il movimento si ferma: chi comanda deve guardare il carico per tutto il tempo.' },
      { d: 'Perché il baricentro del veicolo va tenuto vicino alla linea delle colonne?', r: ['Per consumare meno corrente', 'Perché altrimenti un braccio può superare il suo carico e cresce il momento ribaltante', 'Per far salire il ponte più in fretta'], ok: 1, perche: 'Il peso si divide tra i bracci in proporzione inversa alla distanza dal baricentro: se è troppo avanti o troppo indietro, due bracci portano quasi tutto.' },
    ],
  },
  assetto: {
    obiettivi: ['riconoscere convergenza, campanatura e incidenza', 'che effetto ha ogni angolo su guida e consumo dei pneumatici', 'con cosa si regola la convergenza'],
    come: 'Premi «Lezione guidata»: la vista passa da un angolo all\'altro e i messaggi in alto spiegano cosa succede. Si può fermare in ogni momento.',
    domande: [
      { d: 'I pneumatici anteriori sono consumati «a piuma» sui bordi esterni. Quale angolo controlli per primo?', r: ['La convergenza', 'L\'incidenza', 'La pressione del pneumatico di scorta'], ok: 0, perche: 'Con troppa convergenza le ruote strisciano di lato a ogni metro: il battistrada si consuma a piuma, di solito partendo dai bordi esterni.' },
      { d: 'Visto di fronte, il pneumatico ha la sommità che rientra verso l\'auto. Che campanatura è?', r: ['Positiva', 'Negativa', 'Nulla'], ok: 1, perche: 'Sommità verso l\'interno = campanatura negativa. Aiuta in curva, ma se è troppa consuma la spalla interna.' },
      { d: 'Dopo una curva il volante non torna dritto da solo. Quale angolo è probabilmente scarso?', r: ['La campanatura', 'La convergenza', 'L\'incidenza'], ok: 2, perche: 'L\'incidenza crea il braccio a terra: l\'impronta del pneumatico resta dietro al punto in cui l\'asse di sterzo tocca terra e viene «trascinata» dritta. Poca incidenza, poco ritorno.' },
    ],
  },
  matching: {
    obiettivi: ['perché lo squilibrio della ruota è la somma di cerchio e pneumatico', 'come due misure e mezzo giro separano i due contributi', 'cosa resta da correggere con i pesi'],
    come: 'Segui le indicazioni del pannello: prima misura, mezzo giro del pneumatico sul cerchio, seconda misura, rotazione finale. I messaggi in alto spiegano ogni passo.',
    domande: [
      { d: 'A cosa serve il matching?', r: ['A gonfiare meglio il pneumatico', 'A mettere il punto pesante del pneumatico dalla parte opposta a quello del cerchio, così servono meno pesi', 'A sostituire del tutto l\'equilibratura'], ok: 1, perche: 'I due squilibri sono vettori: opposti si sottraggono. Quel che resta si corregge comunque con i pesi.' },
      { d: 'Perché tra le due misure il pneumatico viene girato di 180° sul cerchio?', r: ['Per pulire i talloni', 'Perché così il suo contributo cambia verso e si può separare da quello del cerchio', 'Per controllare la valvola'], ok: 1, perche: 'Prima si legge cerchio più pneumatico, poi cerchio meno pneumatico: dalla somma e dalla differenza si ricavano i due vettori.' },
      { d: 'Dopo il matching la ruota è a posto?', r: ['Sì, non servono più pesi', 'No: il matching riduce lo squilibrio statico, il resto si corregge con i pesi', 'Dipende dal colore del cerchio'], ok: 1, perche: 'Resta la differenza tra i due squilibri e resta la parte dinamica: per questo dopo si fa sempre il lancio di equilibratura.' },
    ],
  },
}
