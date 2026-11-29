import type { PartInfo } from '../core/machine'

/** Schede delle parti dell'equilibratrice. */
export const PARTS: Record<string, PartInfo> = {
  mobile: {
    name: 'Mobile',
    text: 'La carrozzeria in lamiera piegata e verniciata chiude la meccanica e la protegge dalla polvere dell\'officina. Sul fianco esce l\'albero; sui fianchi sono montati i perni portaconi. Sotto, la piastra di base si fissa al pavimento con quattro tasselli: la macchina non deve muoversi durante il lancio.',
    data: [
      { k: 'Ingombro mobile (L×P×H)', v: '620 × 600 × 960 mm', indicativo: true },
      { k: 'Lamiera', v: 'acciaio 1,2 mm', indicativo: true },
    ],
  },
  telaio: {
    name: 'Telaio interno',
    text: 'Piedistallo saldato che porta una basetta orizzontale rigida; dalla basetta sale la parete rigida su cui sono avvitate le viti dei sensori. Deve essere molto rigido: ogni suo cedimento falserebbe la forza letta dai sensori. Schema della basetta e della parete dal brevetto IT MO2012A000324.',
  },
  struttura: {
    name: 'Struttura flessibile a U',
    text: 'Tre piastre a U: una orizzontale imbullonata alla basetta e due verticali, parallele all\'albero, imbullonate alle facce piane del corpo tubolare. Reggono il peso della ruota e, quando la ruota è squilibrata, si deformano di lato quel poco che basta a scaricare la forza sui sensori. Disposizione descritta nel brevetto IT MO2012A000324.',
    data: [{ k: 'Spessore piastre', v: '6 mm', indicativo: true }],
  },
  console: {
    name: 'Console e display',
    text: 'Mostra i grammi da applicare sul piano interno ed esterno e guida il posizionamento: quando la ruota è nella posizione giusta l\'indicatore diventa verde e il peso va messo a ore 12.',
  },
  vaschetta: {
    name: 'Vaschetta portapesi',
    text: 'Scomparti per i pesi a molla e adesivi, in genere a passi di 5 g, più pinza e martello.',
  },
  carter: {
    name: 'Protezione ruota (carter)',
    text: 'Guscio in plastica portato da un telaio tubolare che gira in due boccole sul retro del mobile; una molla lo tiene alzato. Un microinterruttore sente se è abbassato: su molte macchine abbassarlo avvia la misura e alzarlo durante la rotazione ferma la ruota. È un dispositivo di sicurezza, non solo un riparo.',
  },
  pneumatico: {
    name: 'Pneumatico',
    text: 'La sigla sul fianco dà le dimensioni: in 205/55 R16 la larghezza è 205 mm, l\'altezza del fianco è il 55% della larghezza (112,75 mm) e il cerchio è da 16 pollici. Le disuniformità di massa della gomma sono una delle cause principali dello squilibrio.',
  },
  cerchio: {
    name: 'Cerchio',
    text: 'I pesi a molla si agganciano alle balconate interna ed esterna: sono i due piani di correzione. L\'offset ET è la distanza tra il centro del canale e la faccia di appoggio sul mozzo.',
  },
  ghiera: {
    name: 'Ghiera rapida',
    text: 'Serra la ruota contro la flangia. Le ghiere rapide hanno una chiocciola a sgancio che evita di avvitarla per tutta la lunghezza del filetto.',
  },
  cono: {
    name: 'Cono di centraggio',
    text: 'Entra nel foro centrale del cerchio e lo centra sull\'albero. Un centraggio sbagliato di pochi decimi produce uno squilibrio falso: è l\'errore più frequente in officina.',
  },
  accessori: {
    name: 'Coni e corredo per furgoni',
    text: 'I quattro coni di serie coprono i fori centrali da 42 a 140 mm: 42–65, 50–78 (quello montato sull\'albero), 70–108 e 85–140 mm, tutti per albero da 40 mm. Per le ruote dei furgoni, che hanno il foro molto più grande, si usano il cono da 190–223 mm e il distanziale a tazza, che tiene la ruota lontana dalla flangia. Stanno appesi ai portaconi sul fianco della macchina.',
    data: [
      { k: 'Coni di serie', v: '42–65, 50–78, 70–108, 85–140 mm' },
      { k: 'Cono per furgoni', v: '190–223 mm, con distanziale' },
      { k: 'Foro dei coni', v: 'Ø 40 mm' },
    ],
  },
  flangia: {
    name: 'Flangia',
    text: 'Superficie di appoggio della faccia del cerchio. È rettificata e perpendicolare all\'albero, così la ruota gira senza sbandamento.',
  },
  albero: {
    name: 'Albero principale',
    text: 'Albero da 40 mm su due cuscinetti a sfere. Da una parte sporge a sbalzo e porta la ruota, dall\'altra porta encoder, tamburo del freno e puleggia. La punta è un terminale filettato tenuto da una vite assiale: è la parte che si consuma e si sostituisce.',
    data: [
      { k: 'Diametro albero', v: '40 mm' },
      { k: 'Passo del filetto', v: '3 mm', indicativo: true },
    ],
  },
  cannotto: {
    name: 'Gruppo di appoggio (corpo tubolare)',
    text: 'Corpo tubolare a sezione quadra con due sedi circolari alle estremità per i cuscinetti dell\'albero: quello vicino alla ruota e quello lontano. È sostenuto dalle due piastre verticali della struttura a U; di lato appoggia solo sui due sensori, così la forza orizzontale dello squilibrio passa da loro.',
    data: [{ k: 'Cuscinetti', v: 'a sfere 40 × 80 × 18 mm', indicativo: true }],
  },
  sensori: {
    name: 'Sensori piezoelettrici A e B',
    text: 'Un cristallo piezoelettrico compresso produce una carica proporzionale alla forza. Ogni sensore è una pila: cristallo tra due dischi conduttori, disco di spinta, sfera d\'acciaio che porta il carico perpendicolare al cristallo e vite di precarico con controdado (pila descritta nel brevetto US 4,480,472). I due sensori lavorano in orizzontale, sul piano dell\'asse, a distanza nota lungo l\'albero: dal rapporto e dalla fase delle due forze la macchina separa lo squilibrio del piano interno da quello esterno.',
    data: [
      { k: 'Distanza tra i sensori', v: '200 mm', indicativo: true },
    ],
  },
  encoder: {
    name: 'Encoder ottico (datore di fase)',
    text: 'Un disco con feritoie passa nelle forcelle ottiche: due leggono la corona e danno posizione e verso di rotazione, una terza legge la feritoia di zero che fissa il riferimento assoluto (schema del brevetto US 4,480,472, che usa 96 feritoie). Così la macchina conosce l\'angolo della ruota in ogni istante e può dire dove mettere il peso.',
    data: [{ k: 'Feritoie sul disco', v: '48 + zero (nel modello)', indicativo: true }],
  },
  motore: {
    name: 'Motore',
    text: 'Motore asincrono monofase con condensatore di marcia, fissato al basamento. Porta la ruota alla velocità di misura in pochi secondi e poi, invertendo la coppia, la frena. Nella simulazione ha una caratteristica coppia-velocità semplificata.',
    data: [
      { k: 'Alimentazione', v: '230 V monofase' },
      { k: 'Coppia di spunto', v: '3 N·m', indicativo: true },
      { k: 'Velocità a vuoto', v: '1450 giri/min', indicativo: true },
    ],
  },
  cinghia: {
    name: 'Cinghia poly-V e pulegge',
    text: 'Cinghia piatta a costine longitudinali (poly-V): riduce la velocità del motore e ne moltiplica la coppia con il rapporto tra i diametri delle pulegge, e trasmette poche vibrazioni al gruppo di misura.',
    data: [{ k: 'Rapporto', v: '80 / 30 mm ≈ 2,67', indicativo: true }],
  },
  freno: {
    name: 'Freno a pedale',
    text: 'Il pedale alza un\'asta; l\'asta alza una leva e il ceppo preme sul tamburo calettato sull\'albero. Una molla riporta tutto a riposo. Serve a tenere ferma la ruota mentre si stringe la ghiera o si applica il peso.',
  },
  scheda: {
    name: 'Scheda elaboratore',
    text: 'Amplifica i segnali dei sensori, li campiona insieme all\'angolo dell\'encoder e fa la demodulazione sincrona: moltiplica ogni segnale per seno e coseno dell\'angolo e media su più giri. Il rumore si cancella, resta ampiezza e fase della forza.',
  },
  elettrico: {
    name: 'Parte di potenza',
    text: 'Trasformatore che alimenta l\'elettronica, scheda di potenza con i due relè che comandano il motore (lancio e frenatura), interruttore generale e pressacavo del cavo di rete sul retro.',
    data: [{ k: 'Trasformatore', v: '80 VA', indicativo: true }],
  },
  modulo: {
    name: 'Modulo di collegamento (prototipo in studio)',
    text: 'Non fa parte di una macchina esistente: è la proposta di un piccolo modulo con microcontrollore e radio che legge, senza modificarli, i segnali che la macchina ha già (encoder, due sensori di forza, interruttore del carter) e li invia al telefono o al computer. Officina 3D li confronta con quelli che la simulazione si aspetta: se non coincidono, indica il pezzo da controllare. Serve per l\'assistenza a distanza e per la formazione sulla macchina vera.',
    data: [
      { k: 'Segnali letti', v: 'encoder, sensore A, sensore B, carter', indicativo: true },
      { k: 'Collegamento', v: 'radio a corto raggio verso il browser', indicativo: true },
    ],
  },
  calibro: {
    name: 'Tastatore (calibro distanza e diametro)',
    text: 'Asta estraibile con impugnatura rossa e scala graduata: esce dal fianco della macchina, sotto l\'albero, e si appoggia al bordo interno del cerchio. Nella vista normale resta nascosto dietro la ruota: per vederlo premi «Rileva con il tastatore» oppure nascondi pneumatico e cerchio dalla scheda Parti. Due potenziometri la leggono: uno misura di quanto è uscita (distanza "a" dalla macchina), l\'altro di quanto è ruotata (diametro). Insieme alla larghezza "b" servono a calcolare la posizione dei due piani di correzione.',
  },
  pedale: {
    name: 'Pedale del freno',
    text: 'Comanda il freno meccanico: blocca l\'albero mentre si stringe la ghiera o si applica il peso nella posizione indicata.',
  },
  pesi: {
    name: 'Pesi di equilibratura',
    text: 'Pesi a molla agganciati alle balconate, nella posizione opposta allo squilibrio misurato. Il display arrotonda a passi di 5 g e sotto i 5 g mostra OK.',
    data: [
      { k: 'Passo dei pesi', v: '5 g', indicativo: true },
      { k: 'Soglia OK', v: '< 5 g', indicativo: true },
    ],
  },
}
