"""Las seis gemas: piedra tallada en un engaste de bronce. También son los iconos de la interfaz."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import TAU, mezcla, rgb, suave

BRONCE = rgb("#c08a3c")


def planos(lados):
    """Caras de una talla: corona, cintura y pabellón. Cada una es una normal y su distancia al centro."""
    caras = [((0, 0, 1), 0.62), ((0, 0, -1), 0.98)]
    for k in range(lados):
        a = (k + 0.5) * TAU / lados
        c, s = np.cos(a), np.sin(a)
        caras += [((c, s, 0), 0.86), ((c * 0.72, s * 0.72, 0.69), 0.80), ((c * 0.76, s * 0.76, -0.65), 0.80)]
    n = np.array([c[0] for c in caras], float)
    return n / np.linalg.norm(n, axis=1, keepdims=True), np.array([c[1] for c in caras])


for nombre, base, luz, lados in (
    ("fuego", "#b01c04", "#ff7a10", 8), ("hielo", "#1668b0", "#7fd4ff", 6), ("rayo", "#b87800", "#ffd62e", 5),
    ("sangre", "#5c0212", "#e01830", 8), ("doble", "#0a5c30", "#38d070", 4), ("onda", "#3c1690", "#9a5cf4", 7),
):
    m = Figura()
    N, d = planos(lados)

    def pinta(D):
        cara = np.argmin(d / np.maximum(D @ N.T, 1e-6), axis=-1)
        brillo = ((cara * 0.381) % 1) * 0.55 + 0.45 * suave(-0.4, 0.9, D[..., 2])
        return mezcla(np.broadcast_to(rgb(base), D.shape), np.broadcast_to(rgb(luz), D.shape), brillo)

    m.esfera((0, 0, 0.23), (0.19, 0.19, 0.2), pinta, n=30, m=48, brillo=0.55, deforma=lambda D: np.min(d / np.maximum(D @ N.T, 1e-3), axis=-1))
    m.aro((0, 0, 0.215), 0.185, 0.185, 0.02, BRONCE, seg=20)
    for k in range(4):  # garras
        a = k * TAU / 4 + 0.4
        c, s = np.cos(a), np.sin(a)
        m.tubo([(0.06 * c, 0.06 * s, 0.0), (0.17 * c, 0.17 * s, 0.09), (0.195 * c, 0.195 * s, 0.22), (0.15 * c, 0.15 * s, 0.315)], [0.018, 0.02, 0.019, 0.011], BRONCE, seg=7)
    m.aro((0, 0, 0.012), 0.07, 0.07, 0.018, BRONCE, seg=20)
    m.objeto(f"item_{nombre}", ao=0.3, alcance=0.08, lejos=0)
