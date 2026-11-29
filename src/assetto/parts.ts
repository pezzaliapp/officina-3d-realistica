import type { PartInfo } from '../core/machine'

/** Schede delle parti dell'avantreno. */
export const PARTS: Record<string, PartInfo> = {
  pneumatico: {
    name: 'Pneumatico',
    text: 'È l\'unico punto di contatto con la strada. Se la ruota non è allineata l\'impronta a terra lavora storta: striscia di lato o appoggia su una spalla sola, e il battistrada si consuma in modo irregolare.',
  },
  cerchio: {
    name: 'Cerchio',
    text: 'Sul bordo del cerchio si misura la convergenza in millimetri: la differenza tra la distanza dei bordi dietro e davanti all\'asse.',
    data: [{ k: 'Diametro di misura', v: '16 pollici (406 mm)', indicativo: true }],
  },
  mozzo: {
    name: 'Montante, mozzo e freno',
    text: 'Il montante porta il mozzo su cui gira la ruota, il disco e la pinza del freno. Ruota attorno all\'asse di sterzo: sotto è tenuto dal giunto sferico del braccio, sopra dall\'ammortizzatore.',
  },
  ammortizzatore: {
    name: 'Gruppo molla-ammortizzatore',
    text: 'Nella sospensione a montante telescopico l\'ammortizzatore fa anche da guida della ruota. Il suo attacco superiore alla scocca, insieme al giunto del braccio in basso, definisce l\'asse di sterzo: spostandolo cambiano campanatura e incidenza.',
    data: [{ k: 'Inclinazione trasversale dell\'asse', v: '12°', indicativo: true }],
  },
  braccio: {
    name: 'Braccio oscillante',
    text: 'Collega il montante al telaietto e lascia salire e scendere la ruota. Il giunto sferico all\'estremità è il punto basso dell\'asse di sterzo.',
  },
  tirante: {
    name: 'Tiranti dello sterzo',
    text: 'Trasmettono il movimento della cremagliera ai montanti. Hanno un tratto filettato: allungandoli o accorciandoli si regola la convergenza di ogni ruota. Vanno regolati in modo uguale sui due lati, altrimenti il volante resta storto.',
    data: [{ k: 'Leva sul montante', v: '140 mm', indicativo: true }],
  },
  sterzo: {
    name: 'Scatola dello sterzo',
    text: 'La cremagliera scorre di lato quando si gira il volante e spinge i due tiranti. Per la regolazione della convergenza il volante si blocca dritto.',
  },
  telaio: {
    name: 'Telaietto e longheroni',
    text: 'Il telaietto porta i bracci e la scatola dello sterzo ed è fissato alla scocca. Se è spostato dopo un urto, gli angoli non rientrano in tolleranza nemmeno regolando i tiranti.',
    data: [{ k: 'Carreggiata anteriore', v: '1520 mm', indicativo: true }],
  },
}

export const ORDER = ['pneumatico', 'cerchio', 'mozzo', 'ammortizzatore', 'braccio', 'tirante', 'sterzo', 'telaio']
