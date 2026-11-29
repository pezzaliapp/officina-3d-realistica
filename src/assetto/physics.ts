/** Geometria dell'avantreno usata nel modello: valori plausibili per un'auto media, non di un veicolo preciso. */
export const SPEC = {
  /** Carreggiata anteriore, m (indicativa). */
  carreggiata: 1.52,
  /** Diametro del cerchio su cui si misura la convergenza in millimetri, m (16 pollici). */
  cerchio: 16 * 0.0254,
  /** Inclinazione trasversale dell'asse di sterzo, gradi (indicativa). */
  kpi: 12,
  /** Distanza tra asse di sterzo e attacco del tirante sul montante, m (indicativa). */
  levaSterzo: 0.14,
}

/** Campi di tolleranza tipici di un'auto stradale: variano da modello a modello (indicativi). */
export const TIPICI = {
  convergenza: [-0.1, 0.3] as [number, number], // totale, gradi
  campanatura: [-1.2, 0.2] as [number, number],
  incidenza: [3, 7.5] as [number, number],
}

const rad = (g: number) => (g * Math.PI) / 180

/** Convergenza totale in millimetri: differenza tra dietro e davanti misurata sul bordo dei cerchi. */
export const convergenzaMm = (totaleGradi: number) => SPEC.cerchio * Math.sin(rad(totaleGradi)) * 1000

/** Strisciamento laterale di una ruota che non punta dove va l'auto: metri di lato per ogni chilometro. */
export const strisciamento = (ruotaGradi: number) => Math.abs(Math.tan(rad(ruotaGradi))) * 1000

/** Braccio a terra longitudinale (avancorsa): distanza tra il punto dove l'asse di sterzo tocca terra e il centro dell'impronta, mm. */
export const braccioATerra = (raggioRuota: number, incidenzaGradi: number) => raggioRuota * Math.tan(rad(incidenzaGradi)) * 1000

/** Di quanto cambia la lunghezza di un tirante per dare a una ruota un certo angolo, mm. */
export const tirante = (ruotaGradi: number) => SPEC.levaSterzo * Math.sin(rad(ruotaGradi)) * 1000

export const dentro = (v: number, [a, b]: [number, number]) => v >= a - 1e-9 && v <= b + 1e-9
