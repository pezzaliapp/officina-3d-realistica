# Macchina collegata — gemello 3D pilotato dai dati della macchina vera

**Stato: prototipo in studio.** In Officina 3D esiste una dimostrazione con dati simulati. Non esiste ancora un modulo fisico e nessuna macchina vera è mai stata collegata. Questo documento descrive l'idea, come realizzarla e come provarla.

Autore: Alessandro Pezzali. Documento pubblico: l'idea qui descritta è divulgata e resta a disposizione di tutti.

## 1. L'idea

Un piccolo modulo dentro l'equilibratrice legge, **senza modificarli**, i segnali che la macchina ha già e li invia al telefono o al computer. Officina 3D:

1. muove il modello 3D come si sta muovendo la macchina vera;
2. confronta i segnali ricevuti con quelli che la simulazione si aspetta per quella ruota e quella velocità;
3. se non coincidono, evidenzia nel 3D il pezzo da controllare e ne apre la scheda.

## 2. A cosa serve

- **Assistenza a distanza**: il tecnico vede cosa fa la macchina del cliente senza andarci, e arriva con il ricambio giusto.
- **Formazione sulla macchina vera**: l'allievo lavora e intanto vede sullo schermo quello che dentro non si vede (forze, sensori, squilibrio).
- **Diagnosi guidata**: la differenza tra atteso e ricevuto indica dove cercare.

## 3. Segnali letti

| Segnale | Dove si prende | Cosa dice |
|---|---|---|
| Encoder (due canali e zero) | Forcelle ottiche sull'albero | Posizione e velocità della ruota, impulsi per giro |
| Sensore di forza A | Uscita dell'amplificatore, non il sensore direttamente | Forza sull'appoggio vicino al motore |
| Sensore di forza B | Uscita dell'amplificatore | Forza sull'appoggio vicino alla ruota |
| Carter | Interruttore di sicurezza | Aperto o chiuso |

I sensori piezoelettrici hanno un'impedenza altissima: collegarsi direttamente li disturberebbe. Il punto di prelievo corretto è dopo l'amplificatore della scheda, con un ingresso ad alta impedenza.

## 4. Architettura

```
encoder ─┐
sensore A ─┤                        ┌─ modello 3D in movimento
sensore B ─┼─► modulo (sola lettura) ──radio──► Officina 3D ─┼─ atteso / ricevuto
carter  ───┘                        └─ pezzo evidenziato + diagnosi
```

- **Modulo**: scheda a microcontrollore con radio integrata, due ingressi analogici, tre ingressi digitali veloci per l'encoder, uno per il carter. Alimentazione a bassissima tensione, separata dalla potenza.
- **Dati inviati**: una riga di testo per campione, per esempio `{"t":12345,"ang":1.732,"rpm":198,"a":3.21,"b":-5.02,"carter":0}`, più una riga di riepilogo a fine lancio con ampiezza e fase dei due sensori e impulsi contati per giro.
- **App**: una modalità che riceve le righe e le usa al posto della simulazione.

### Vincoli pratici del collegamento

- **Bluetooth dal browser** funziona solo in alcuni browser; su Safari no.
- **Wi-Fi verso una pagina in https**: una pagina sicura non può aprire una connessione non cifrata verso un dispositivo della rete locale. Le soluzioni realistiche sono due: il modulo crea la propria rete e serve lui stesso la pagina, oppure i dati passano da un piccolo programma sul computer.
- Questi vincoli vanno risolti nel prototipo fisico: la dimostrazione nell'app li evita perché i dati sono simulati.

## 5. Regole di diagnosi dimostrate

| Cosa si osserva | Pezzo indicato | Controllo suggerito |
|---|---|---|
| Un sensore manda solo rumore mentre il modello si aspetta un segnale | Sensori piezoelettrici | Connettore e cavo, poi il sensore |
| Impulsi per giro inferiori al numero del disco | Encoder | Pulizia del disco, allineamento delle forcelle |
| Segnali in linea con quelli attesi | Nessuno | Macchina in ordine |

Le soglie usate nella dimostrazione (segnale sotto il 35% dell'atteso; meno di 256 impulsi per giro) sono **indicative** e vanno tarate su una macchina vera. Altre regole possibili, non ancora dimostrate: cinghia che slitta (velocità del motore e dell'albero non coerenti), freno che non tiene (decelerazione più lenta del previsto), cuscinetti rumorosi (componenti del segnale a frequenze diverse da quella di rotazione).

## 6. Cosa c'è già in Officina 3D

Equilibratrice, scheda Misura, riquadro **«Macchina collegata · prototipo in studio»**:

- schema animato dei quattro segnali, del modulo e dell'app;
- scelta dello stato simulato della macchina: in ordine, sensore B che non risponde, encoder che perde impulsi;
- confronto atteso/ricevuto per i due sensori e per l'encoder durante il lancio;
- diagnosi in chiaro e pezzo evidenziato nel modello 3D;
- il guasto cambia davvero il risultato della misura, come succederebbe su una macchina vera: con il sensore muto i grammi sono assurdi, con l'encoder guasto il lancio di controllo non torna mai a zero.

Nel modello 3D il modulo è visibile tra le parti («Modulo di collegamento»), accanto alla scheda elaboratore.

**Limite della dimostrazione**: i dati «ricevuti» sono generati dalla stessa simulazione con il guasto applicato. Dimostra l'idea e l'interfaccia, non il funzionamento di un collegamento reale.

## 7. Componenti

Costi **indicativi**, da verificare all'acquisto.

| Componente | Ordine di costo |
|---|---|
| Scheda a microcontrollore con radio | 5–15 € |
| Adattamento dei segnali (partitori, protezioni, isolamento) | 5–20 € |
| Alimentatore a bassissima tensione, cavi, contenitore | 10–20 € |

## 8. Protocollo di prova

1. **Banco senza macchina**: generare i segnali con un secondo microcontrollore (encoder finto, due sinusoidi) e verificare che l'app li riceva e muova il modello.
2. **Macchina propria, in sola lettura**: collegare il modulo e controllare che la macchina dia gli stessi risultati con e senza modulo, su dieci lanci della stessa ruota.
3. **Coerenza**: confrontare ampiezza e fase lette dal modulo con il risultato mostrato dalla macchina.
4. **Guasti provocati**: scollegare un sensore, coprire una forcella dell'encoder, e verificare che la diagnosi indichi il pezzo giusto.
5. **Registro**: per ogni prova i dati grezzi, il risultato della macchina e la diagnosi dell'app.

## 9. Sicurezza e limiti

- **Sola lettura**: il modulo non deve poter comandare motore, freno o carter.
- **Isolamento**: nessun collegamento alla parte di potenza; ingressi protetti.
- **Garanzia e conformità**: intervenire su una macchina marcata CE può farne decadere la garanzia e la conformità. Il prototipo va fatto su una macchina propria, da personale qualificato.
- **Dati**: i dati di una macchina del cliente vanno trasmessi solo con il suo consenso.

## 10. Novità e proprietà industriale

Una ricerca rapida non ha trovato un gemello 3D nel browser pilotato dai dati di un'equilibratrice per assistenza e formazione. **Questo non prova che non esista**: i gemelli digitali sono diffusi in molti settori e alcune attrezzature hanno già teleassistenza. Con la pubblicazione di questo documento e della dimostrazione nell'app l'idea è divulgata: non è più brevettabile da chi l'ha pubblicata, e la divulgazione vale come anteriorità anche verso terzi. Per un uso commerciale resta necessaria una verifica di libertà di attuazione con un consulente in proprietà industriale.
