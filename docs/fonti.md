# Fonti e risorse — Officina 3D · Realistica (copia di prova)

Tutto a costo zero e con licenze che permettono l'uso, anche commerciale.

## File esterni usati

| File | Che cos'è | Origine | Licenza |
|---|---|---|---|
| `src/assets/aircraft_workshop_01_512.hdr` (e la sua copia in testo `officina-hdr.ts`, quella che l'app carica) | Fotografia a 360° di un'officina vera, ridotta a 512 × 256 px (0,45 MB). Dà la luce e i riflessi sui metalli; non si vede come sfondo. | Poly Haven, «Aircraft Workshop 01» — https://polyhaven.com/a/aircraft_workshop_01 (copia presa dal repository pubblico `google/model-viewer`, cartella `packages/shared-assets/environments`) | CC0 1.0: pubblico dominio, nessun obbligo |

| `src/assets/operatore.glb` | L'operatore: corpo maschile adulto con scheletro (schiena, braccia, gambe, dita), tuta, scarpe e berretto, 0,8 MB. Costruito con `tools/operatore/build.py` da mesh base, forme «uomo adulto», scheletro e pesi delle articolazioni di MakeHuman; la tuta è la calzamaglia di riferimento della stessa mesh, allargata; scarpe e berretto sono ricavati dalla forma di piedi e testa. | MakeHuman — https://github.com/makehumancommunity/makehuman (cartella `makehuman/data`: `3dobjs/base.obj`, `targets/macrodetails`, `rigs/default.mhskel`, `rigs/default_weights.mhw`) | CC0 1.0 (vedi `LICENSE.ASSETS.md` del progetto MakeHuman) |

Nient'altro viene da fuori: pavimento, pareti e plafoniere sono generati dal codice (`src/scene.ts`), e la geometria delle macchine resta procedurale.

## Come è fatta dentro l'equilibratrice: da dove viene ogni scelta

Il modello **non riproduce una macchina di marca**: è uno schema generico costruito con soluzioni descritte in documenti pubblici. I brevetti sono pubblici per legge; se ne usa l'idea costruttiva, non i disegni.

| Parte del modello | Fonte | Cosa se ne è preso |
|---|---|---|
| Basetta rigida, struttura flessibile a U (una piastra orizzontale e due verticali parallele all'albero), corpo tubolare a sezione quadra con le due sedi dei cuscinetti, parete rigida con viti orizzontali che serrano i sensori sul piano dell'asse, puleggia sullo sbalzo opposto alla ruota | Brevetto italiano MO2012A000324, «Macchina equilibratrice per l'equilibratura di ruote di veicoli» — https://patents.google.com/patent/ITMO20120324A1/it | Disposizione dei pezzi. Il brevetto preferisce celle di carico vicine tra loro; qui ci sono due sensori piezoelettrici distanti 200 mm, come nella «arte nota» dello stesso brevetto (due trasduttori ai due appoggi), perché è lo schema della trave su due appoggi usato dalla simulazione. |
| Pila del sensore: cristallo tra due dischi conduttori, disco di spinta, sfera d'acciaio, vite di precarico. Encoder: disco con feritoie, due forcelle ottiche per posizione e verso, una per lo zero | Brevetto US 4,480,472, «Electronic wheel balancer for vehicle wheels» — https://patents.google.com/patent/US4480472 | Composizione della pila e dell'encoder (il brevetto ha 96 feritoie, il modello 48). |
| Elenco dei componenti che una macchina vera contiene: albero da 40 mm con terminale filettato e vite assiale, cinghia poly-V, motore 230 V monofase con condensatore, datore di fase, due piezo, freno a pedale con asta e molla, calibro con potenziometri di distanza e diametro, scheda elaboratore, scheda di potenza a 2 relè, trasformatore 80 VA, interruttore, pressacavo, protezione ruota in ABS su telaio tubolare con molla e microinterruttore | Catalogo ricambi pubblico di un'equilibratrice in commercio (ed. 01/2018) — https://www.bumat.net/wp-content/uploads/2024/08/spareparts_s830-1.pdf | Solo **quali** pezzi esistono. Forme, misure e posizioni nel modello sono generiche; nessun disegno del catalogo è stato copiato. |

## Cosa resta indicativo

Misure, spessori, coppie, velocità e posizioni non presenti nelle fonti restano **valori indicativi**, marcati così nell'app (spessore delle piastre, misura dei cuscinetti, passo del filetto, rapporto delle pulegge, 48 feritoie…). Lunghezza della cinghia e diametri reali delle pulegge del catalogo non sono stati riprodotti.

## Risorse libere per andare oltre (non incluse)

- **Poly Haven** (polyhaven.com) e **ambientCG** (ambientcg.com): fotografie a 360°, texture di calcestruzzo, metallo verniciato e gomma, tutte CC0.
- Modelli 3D di equilibratrici con licenza davvero libera non ne ho trovati: quelli su GrabCAD e simili hanno licenze che non permettono di ripubblicarli. Per una macchina di marca fedele serve il CAD del costruttore, con il suo permesso.
