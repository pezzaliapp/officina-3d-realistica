#!/usr/bin/env python3
"""
Prototipo in studio: profilo interno di un cerchio con lama laser e telecamera.

Principio. Un laser a linea proietta un piano di luce che taglia il cerchio lungo un raggio: sulla
superficie compare una riga che ne segue il profilo. Una telecamera la guarda di sbieco. Tutti i punti
della riga stanno nel piano del laser, quindi tra il piano e l'immagine c'è una omografia (matrice 3x3):
la si ricava una volta fotografando un bersaglio con punti noti messo nel piano del laser, e poi ogni
pixel della riga si riporta in millimetri nel piano.

Uso:
  python3 profilo_laser.py --prova
      Prova di calcolo senza hardware: genera un'immagine sintetica da un profilo noto, la rilegge e
      dice di quanto sbaglia. Dimostra il metodo, NON la precisione di un banco vero.
  python3 profilo_laser.py --immagine riga.png --calibrazione calib.json [--csv profilo.csv]
      Immagine vera (riga laser su fondo scuro) e file di calibrazione con i punti del bersaglio:
      {"punti": [{"mm": [x, r], "px": [u, v]}, ...]}  (almeno 4 punti, non allineati)

Servono solo numpy e Pillow (liberi e gratuiti). Autore: Alessandro Pezzali.
"""
import argparse
import json
import sys

import numpy as np


# ---------- omografia tra piano del laser (mm) e immagine (pixel) ----------

def omografia(mm, px):
    """Matrice H tale che px ~ H * mm (coordinate omogenee), ai minimi quadrati (DLT normalizzato)."""
    mm, px = np.asarray(mm, float), np.asarray(px, float)

    def norm(p):
        c = p.mean(0)
        s = np.sqrt(2) / np.mean(np.linalg.norm(p - c, axis=1))
        T = np.array([[s, 0, -s * c[0]], [0, s, -s * c[1]], [0, 0, 1]])
        return (p - c) * s, T

    a, Ta = norm(mm)
    b, Tb = norm(px)
    A = []
    for (x, y), (u, v) in zip(a, b):
        A.append([-x, -y, -1, 0, 0, 0, u * x, u * y, u])
        A.append([0, 0, 0, -x, -y, -1, v * x, v * y, v])
    h = np.linalg.svd(np.asarray(A))[2][-1].reshape(3, 3)
    H = np.linalg.inv(Tb) @ h @ Ta
    return H / H[2, 2]


def applica(H, p):
    p = np.asarray(p, float)
    q = np.c_[p, np.ones(len(p))] @ H.T
    return q[:, :2] / q[:, 2:3]


# ---------- lettura della riga laser ----------

def riga_laser(img, soglia=0.25):
    """
    Per ogni colonna dell'immagine il centro della riga, al decimo di pixel: baricentro della luminosità
    attorno al massimo. Restituisce i pixel (u, v) delle colonne in cui la riga c'è.
    """
    img = np.asarray(img, float)
    img = img / max(img.max(), 1e-9)
    out = []
    for u in range(img.shape[1]):
        col = img[:, u]
        k = int(col.argmax())
        if col[k] < soglia:
            continue
        a, b = max(0, k - 6), min(len(col), k + 7)
        w = np.clip(col[a:b] - 0.5 * soglia, 0, None)
        out.append((u, float((np.arange(a, b) * w).sum() / w.sum())))
    return np.asarray(out)


def quote(profilo):
    """Dal profilo (x lungo l'albero, r dal centro) le quote utili: sede del tallone, canale, diametro."""
    x, r = profilo[:, 0], profilo[:, 1]
    sede = np.percentile(r, 85)          # tratto più largo: sede del tallone
    canale = np.percentile(r, 10)        # tratto più stretto: canale
    return {"diametro_sede_mm": 2 * sede, "diametro_canale_mm": 2 * canale,
            "profondita_canale_mm": sede - canale, "x_inizio_mm": float(x.min()), "x_fine_mm": float(x.max())}


# ---------- prova senza hardware ----------

def profilo_noto(n=400):
    """Profilo interno di un cerchio 16 x 6,5 (quote indicative): x lungo l'albero, r dal centro, in mm."""
    R, w = 203.2 - 4.5, 165.1
    P = np.array([[0, R], [0.18 * w, R], [0.26 * w, R - 24], [0.55 * w, R - 24], [0.65 * w, R], [0.78 * w, R]])
    x = np.linspace(P[0, 0], P[-1, 0], n)
    return np.c_[x, np.interp(x, P[:, 0], P[:, 1])]


def camera(f=900.0, larg=1280, alt=720):
    """Telecamera ideale che guarda il piano del laser di sbieco: restituisce la funzione di proiezione."""
    C = np.array([20.0, 60.0, 260.0])                  # posizione, mm: spostata di 260 mm dal piano del laser
    mira = np.array([65.0, 190.0, 0.0])                # punto guardato, nel piano del laser
    z = (mira - C) / np.linalg.norm(mira - C)
    x = np.cross(z, [0.0, 1.0, 0.0]); x /= np.linalg.norm(x)
    y = np.cross(z, x)
    Rm = np.vstack([x, y, z])

    def proietta(p2):
        p = np.c_[p2, np.zeros(len(p2))] - C
        q = p @ Rm.T
        return np.c_[f * q[:, 0] / q[:, 2] + larg / 2, f * q[:, 1] / q[:, 2] + alt / 2]

    return proietta, (alt, larg)


def prova(seme=1, rumore_px=0.3, rumore_img=0.03):
    rng = np.random.default_rng(seme)
    vero = profilo_noto()
    proietta, (alt, larg) = camera()

    # 1) calibrazione: sei punti noti di un bersaglio nel piano del laser, letti con un po' di errore
    bersaglio = np.array([[0, 150], [130, 150], [0, 210], [130, 210], [65, 165], [65, 200]], float)
    H = omografia(bersaglio, proietta(bersaglio) + rng.normal(0, rumore_px, (6, 2)))

    # 2) immagine sintetica della riga: larga qualche pixel, con rumore
    px = proietta(vero)
    img = np.zeros((alt, larg))
    vv = np.arange(alt)[:, None]
    for u in range(larg):
        vicini = np.abs(px[:, 0] - u) < 0.75
        if vicini.any():
            img[:, u] = np.exp(-0.5 * ((vv[:, 0] - px[vicini, 1].mean()) / 1.6) ** 2)
    img = np.clip(img + rng.normal(0, rumore_img, img.shape), 0, 1)

    # 3) lettura e ritorno in millimetri
    letto = applica(np.linalg.inv(H), riga_laser(img))
    err = letto[:, 1] - np.interp(letto[:, 0], vero[:, 0], vero[:, 1])
    piano = np.abs(np.gradient(np.interp(letto[:, 0], vero[:, 0], vero[:, 1]), letto[:, 0])) < 0.05
    q, qv = quote(letto), quote(vero)
    print("Prova di calcolo (immagine sintetica, nessun hardware)")
    print(f"  punti letti sulla riga: {len(letto)}")
    print(f"  errore sul raggio, tratti piani:      medio {abs(err[piano]).mean():.3f} mm, massimo {abs(err[piano]).max():.3f} mm")
    print(f"  errore sul raggio, tutto il profilo:  medio {abs(err).mean():.3f} mm, massimo {abs(err).max():.3f} mm")
    print(f"  diametro sede: letto {q['diametro_sede_mm']:.2f} mm, vero {qv['diametro_sede_mm']:.2f} mm")
    print(f"  profondità canale: letta {q['profondita_canale_mm']:.2f} mm, vera {qv['profondita_canale_mm']:.2f} mm")
    print(f"  ipotesi: {rumore_px} px di errore sui punti di calibrazione, rumore immagine {rumore_img:.0%}, 1 px ≈ {1 / np.abs(np.diff(px[:, 0])).mean() * np.abs(np.diff(vero[:, 0])).mean():.2f} mm")
    return abs(err[piano]).max()


def main():
    ap = argparse.ArgumentParser(description="Profilo di un cerchio con lama laser e telecamera (prototipo in studio)")
    ap.add_argument("--prova", action="store_true", help="prova di calcolo senza hardware")
    ap.add_argument("--immagine"); ap.add_argument("--calibrazione"); ap.add_argument("--csv")
    a = ap.parse_args()
    if a.prova:
        prova()
        return 0
    if not (a.immagine and a.calibrazione):
        ap.print_help()
        return 2
    from PIL import Image
    img = np.asarray(Image.open(a.immagine).convert("RGB"), float)[:, :, 0]   # canale rosso: il laser è rosso
    cal = json.load(open(a.calibrazione, encoding="utf-8"))["punti"]
    H = omografia([p["mm"] for p in cal], [p["px"] for p in cal])
    letto = applica(np.linalg.inv(H), riga_laser(img))
    for k, v in quote(letto).items():
        print(f"{k}: {v:.2f}")
    if a.csv:
        np.savetxt(a.csv, letto, delimiter=";", header="x_mm;r_mm", comments="", fmt="%.3f")
    return 0


if __name__ == "__main__":
    sys.exit(main())
