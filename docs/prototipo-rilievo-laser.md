# Rilievo del cerchio senza tastatore — fascicolo tecnico del prototipo

**Stato: prototipo in studio.** Nessuna parte di questo documento è stata provata su hardware. Quello che esiste oggi è: una simulazione dentro Officina 3D, un programma di calcolo con una prova su immagine sintetica, e questo fascicolo. La precisione reale va dimostrata al banco con il protocollo del capitolo 8.

Autore: Alessandro Pezzali.

## 1. Il problema

Per calcolare i pesi l'equilibratrice deve sapere dove stanno i due piani di correzione:

- la **distanza** del piano interno dalla macchina;
- il **diametro** a cui lavora il peso;
- la **larghezza**, cioè la distanza tra i due piani.

Con il tastatore tradizionale l'operatore tira un'asta e la appoggia al cerchio:

- **cerchio in acciaio, pesi a molla**: un tocco sul bordo interno dà distanza e diametro; la larghezza si imposta a parte o si rileva con un secondo braccio;
- **cerchio in lega, pesi adesivi**: servono due tocchi dentro il canale, uno per piano, perché ogni piano ha la sua distanza e il suo diametro;
- **il materiale** lo decide l'operatore, scegliendo il programma.

Limiti: è un'operazione manuale, dipende da dove l'operatore appoggia il puntale, e una scelta sbagliata del programma porta a pesi sbagliati.

## 2. Tecnica nota

Il rilievo senza contatto del cerchio **non è una novità**. Documenti trovati con una ricerca non esaustiva:

| Documento | Contenuto |
|---|---|
| EP 3 679 319 B1 (concesso nel 2024) | Sensori di misura montati sul carter dell'equilibratrice; cita come tecnica nota la triangolazione ottica con emettitore laser e ricevitore |
| US 11,015,920 B2 | Stessa famiglia; descrive i sistemi esistenti, ottici o acustici, che scansionano il profilo del cerchio |
| US 7,738,120 | Triangolazione con lama di luce e rilevatore per le quote geometriche della ruota |
| US 7,064,818 | Rilievo senza contatto di dati geometrici della ruota su almeno due piani |
| US 9,200,976 | Metodo a ultrasuoni; ricorda che il braccio rileva distanza e diametro mentre la larghezza è la quota più difficile |
| US 7,644,616 | Laser per larghezza, diametro e forma del bordo del cerchio, da cui si sceglie il tipo di peso |

**Conseguenze.** Il principio non si può presentare come invenzione. Prima di qualsiasi uso commerciale serve una ricerca di anteriorità e di libertà di attuazione fatta da un consulente in proprietà industriale: questo documento non la sostituisce. Lo spazio di lavoro proprio del prototipo è la realizzazione a basso costo con componenti comuni e il riconoscimento del materiale del capitolo 4.

## 3. Proposta A — profilo con lama laser e telecamera

### Come funziona

1. Un laser a linea, fissato al fianco della macchina vicino all'albero, proietta un piano di luce che taglia il cerchio lungo un raggio. Sulla superficie interna compare una riga rossa che ne segue il profilo.
2. Una telecamera, spostata di lato rispetto al piano del laser, riprende la riga di sbieco.
3. Tutti i punti della riga stanno nel piano del laser. Tra quel piano e l'immagine esiste quindi una **omografia**, una matrice 3×3 `H` tale che `pixel ~ H · (x, r, 1)`.
4. `H` si ricava una volta sola fotografando un bersaglio con punti a quota nota messo nel piano del laser (almeno quattro punti non allineati).
5. Per ogni colonna dell'immagine si trova il centro della riga al decimo di pixel (baricentro della luminosità attorno al massimo) e lo si riporta in millimetri con `H⁻¹`.
6. Dal profilo si leggono la sede del tallone (diametro), l'inizio del cerchio (distanza), il canale e le superfici piane adatte ai pesi adesivi (i due piani).

### Cosa dà e cosa non dà

- **Dà**, in una sola acquisizione e senza toccare: distanza, diametro, forma del canale, posizione dei piani per i pesi adesivi.
- **Non dà** la larghezza completa: dal lato macchina la riga si ferma alle razze. Per la larghezza serve un secondo rilievo dal lato esterno (per esempio dal carter) oppure l'impostazione manuale.

### Risoluzione attesa

Con una telecamera da 1280×720 pixel a circa 30 cm, un pixel copre circa 0,3 mm sul cerchio. La lettura al decimo di pixel porta la risoluzione teorica sotto 0,1 mm; l'errore reale sarà dominato da calibrazione, riflessi e sporco, non dalla risoluzione.

## 4. Proposta B — materiale del cerchio

### Con due sensori induttivi

Un sensore induttivo di prossimità standard ha fattore di correzione 1 sull'acciaio e tra 0,30 e 0,45 sull'alluminio: «vede» l'alluminio a meno di metà della distanza. Esistono anche sensori detti a fattore 1, che vedono tutti i metalli alla stessa distanza.

Idea: montare un sensore analogico standard e uno a fattore 1 affiancati, rivolti al bordo del cerchio. Il rapporto tra le due letture dovrebbe dipendere dal materiale e non dalla distanza:

- rapporto vicino a 1 → acciaio → programma pesi a molla;
- rapporto tra 0,3 e 0,45 → alluminio → programma pesi adesivi.

**Questa è una deduzione dal principio fisico, non un risultato provato.** Vernice, spessore, forma del bordo e leghe diverse possono spostare il rapporto: va misurato.

### Alternativa più semplice

Un magnete permanente con un sensore di Hall: l'acciaio è ferromagnetico e altera il campo, l'alluminio no. Meno elegante, ma con meno incognite.

## 5. Sicurezza

- **Laser**: solo moduli di classe 2 (luce visibile, potenza non superiore a 1 mW) o inferiore; mai puntati verso l'operatore; fascio schermato quando il carter è alzato. La classificazione va verificata sulla norma EN 60825-1 e sulla scheda del modulo scelto.
- **Parti rotanti**: sensori e staffe fuori dall'ingombro della ruota più grande, fissati in modo che non possano cadere nella ruota in rotazione.
- **Impianto elettrico**: bassissima tensione, separata dalla parte di potenza della macchina.

## 6. Componenti

Costi **indicativi**, non presi da un listino: vanno verificati al momento dell'acquisto.

| Componente | Funzione | Ordine di costo |
|---|---|---|
| Modulo laser a linea, rosso, classe 2 | Lama di luce | 5–15 € |
| Webcam USB 720p con fuoco regolabile | Lettura della riga | 15–30 € |
| Sensore induttivo analogico standard | Materiale | 10–30 € |
| Sensore induttivo a fattore 1 (o magnete e sensore di Hall) | Materiale | 5–60 € |
| Scheda a microcontrollore con ingressi analogici | Lettura dei sensori | 5–15 € |
| Staffe, bersaglio di calibrazione stampato | Montaggio e taratura | pochi euro |

Il programma di calcolo usa solo software libero e gratuito (Python, numpy, Pillow).

## 7. Prova di calcolo già fatta

Programma: `tools/prototipo/profilo_laser.py --prova`

La prova genera l'immagine sintetica della riga laser su un profilo noto (cerchio 16 × 6,5, quote indicative), con telecamera ideale, 0,3 pixel di errore sui punti di calibrazione e 3% di rumore sull'immagine; poi la rilegge con lo stesso metodo che si userebbe al banco.

| Grandezza | Risultato |
|---|---|
| Punti letti sulla riga | 385 |
| Errore sul raggio, tratti piani | medio 0,03 mm, massimo 0,11 mm |
| Errore sul raggio, tutto il profilo | medio 0,04 mm, massimo 0,24 mm |
| Diametro della sede | letto 397,53 mm, vero 397,40 mm |
| Profondità del canale | letta 24,08 mm, vera 24,00 mm |

**Cosa dimostra**: che il metodo di calcolo (omografia e lettura al decimo di pixel) è corretto e ha margine.
**Cosa non dimostra**: la precisione di un banco reale. Mancano la distorsione dell'obiettivo, i riflessi su superfici lucide o cromate, lo sporco, la luce ambiente, gli errori di montaggio.

## 8. Protocollo di prova al banco

Criteri di accettazione **proposti**, da confermare con chi conosce le tolleranze della macchina.

1. **Taratura**: bersaglio con almeno sei punti noti nel piano del laser; ripetere tre volte e confrontare le matrici.
2. **Campione**: almeno cinque cerchi in acciaio e cinque in lega, di diametri e larghezze diversi, puliti e sporchi, opachi e lucidi.
3. **Riferimento**: quote rilevate con calibro e con il tastatore della macchina.
4. **Ripetibilità**: dieci acquisizioni per cerchio, smontando e rimontando la ruota a metà.
5. **Accettazione proposta**: distanza e quota dei piani entro ±1 mm dal riferimento; diametro nominale riconosciuto sempre; materiale riconosciuto su tutto il campione.
6. **Prova finale**: equilibrare la stessa ruota con i dati del tastatore e con quelli del prototipo e confrontare lo squilibrio residuo al lancio di controllo.
7. **Registro**: per ogni acquisizione immagine, profilo in CSV, letture dei sensori induttivi, condizioni di luce.

Uso del programma su immagini vere:

```
python3 tools/prototipo/profilo_laser.py --immagine riga.png --calibrazione calib.json --csv profilo.csv
```

`calib.json` contiene i punti del bersaglio: `{"punti": [{"mm": [x, r], "px": [u, v]}, ...]}`.

## 9. Rischi e limiti noti

- **Superfici lucide, cromate o diamantate**: riflessi che spostano o sdoppiano la riga.
- **Cerchi sporchi o con residui di vecchi adesivi**: profilo falsato proprio dove va il peso.
- **Luce ambiente forte**: serve un filtro o la differenza tra immagine a laser acceso e spento.
- **Razze e forma del cerchio**: il piano esterno per gli adesivi sta dietro le razze e può restare in ombra.
- **Larghezza**: richiede un secondo punto di vista.
- **Materiale**: il metodo induttivo è da verificare; cerchi in acciaio inossidabile o con rivestimenti spessi sono casi dubbi.
- **Brevetti**: vedi capitolo 2.

## 10. Cosa c'è già nel progetto

- **In Officina 3D, equilibratrice**:
  - scelta del cerchio montato, acciaio o lega;
  - tastatore con uno o due punti di rilievo secondo il programma;
  - pesi a molla sulle balconate oppure adesivi dentro il canale, con il calcolo sui piani corrispondenti;
  - pulsante «Rilievo laser · prototipo in studio»: mostra la lama laser sul profilo interno, il profilo ricostruito e il programma scelto in automatico. È una simulazione dichiarata come tale.
- **Nel repository**: `tools/prototipo/profilo_laser.py` e questo fascicolo.

## 11. Fonti

- Brevetti elencati nel capitolo 2, consultati su Google Patents e sul sito dell'ufficio brevetti statunitense.
- Fattori di correzione dei sensori induttivi: pagina tecnica «Working principle and technology of inductive sensors» di un costruttore di sensori (tabella dei fattori standard: acciaio 1; alluminio 0,30–0,45).
- Geometria proiettiva e omografia: nozioni di base di visione artificiale.
