"""Minotauro: cabeza de toro, torso enorme, faldar de cuero y bronce. En el juego mide casi el doble que un hombre."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, falda, humano
from malla import mezcla, rgb, ruido, suave

PIEL, PIEL2 = rgb("#7d4a33"), rgb("#4a2a20")
PELO, PELO2, HOCICO = rgb("#3d241b"), rgb("#211410"), rgb("#8a5c4a")
CUERNO, CUERNO2 = rgb("#ead9b0"), rgb("#2c211b")
CUERO, BRONCE, ORO, ROJO = rgb("#4a2a1b"), rgb("#b9803c"), rgb("#f0b64a"), rgb("#8e1d18")
m = Figura()
rng = np.random.default_rng(9)
lleno = lambda c, P: np.broadcast_to(c, P.shape)


def piel(t, ang, P):
    c = mezcla(lleno(PIEL, P), lleno(PIEL2, P), suave(1.0, 0.78, P[..., 2]) * 0.55 + suave(0.02, -0.12, P[..., 0]) * 0.4)
    surco = np.exp(-(P[..., 1] / 0.013) ** 2) * (P[..., 0] > 0) * suave(1.24, 1.1, P[..., 2])
    return mezcla(c, lleno(PIEL2 * 0.7, P), 0.7 * surco)


# --- Torso en V, con músculos encima ---
tronco = lambda P: [("hips", 1 - suave(0.82, 0.98, P[:, 2])), ("chest", suave(0.82, 0.98, P[:, 2]))]
m.regla = tronco
m.torno([(1.33, 0.1, 0.12), (1.26, 0.18, 0.25), (1.14, 0.215, 0.31), (1.0, 0.18, 0.235), (0.88, 0.165, 0.195), (0.74, 0.18, 0.205)], piel, seg=40, anillos=32)
m.hueso("chest")
for s in (1, -1):
    m.esfera((0.125, s * 0.115, 1.145), (0.105, 0.13, 0.092), PIEL * 1.12, n=18, m=26)
    m.esfera((0.225, s * 0.145, 1.11), (0.009, 0.017, 0.017), PIEL2, n=6, m=10)
    m.esfera((-0.02, s * 0.15, 1.3), (0.12, 0.13, 0.085), PIEL * 0.95, n=14, m=20)  # trapecio
    m.esfera((-0.14, s * 0.13, 1.1), (0.09, 0.12, 0.13), PIEL2 * 1.3, n=14, m=20)
for i, z in enumerate((0.88, 0.94, 1.0, 1.055)):
    for s in (1, -1):
        m.regla = tronco
        m.esfera((0.135 + 0.008 * i, s * 0.05, z), (0.048, 0.05, 0.034), PIEL * 1.08, n=10, m=16)
# Correas cruzadas, con un medallón.
m.hueso("chest")
for s in (1, -1):
    a = np.linspace(0, 1, 30) * 2 * np.pi
    m.tubo([(0.232 * np.cos(q) - 0.005, 0.315 * np.sin(q), 1.115 + s * 0.13 * np.sin(q)) for q in a], 0.024, CUERO, seg=8)
m.bloque((0.232, 0, 1.115), (0.022, 0.06, 0.06), BRONCE, forma=0.9, brillo=1.0)
m.bloque((0.25, 0, 1.115), (0.014, 0.03, 0.03), ORO, forma=0.9, brillo=1.0)

# --- Melena de los hombros ---
for fila in range(5):
    for i in range(17):
        a = np.pi + (i / 16 - 0.5) * (5.0 - fila * 0.35)
        z = 1.43 - fila * 0.055
        rx, ry = 0.12 + 0.028 * fila, 0.14 + 0.04 * fila
        m.mechon((0.0 + rx * np.cos(a), ry * np.sin(a), z), (np.cos(a) * 0.7, np.sin(a) * 0.7, -0.75), rng.uniform(0.17, 0.25), 0.05, PELO if (i + fila) % 3 else PELO2 * 1.4, cae=0.35, plano=0.5, seg=6)

# --- Faldar ---
m.hueso("hips")
m.torno([(0.88, 0.17, 0.2), (0.8, 0.19, 0.215), (0.68, 0.19, 0.215), (0.6, 0.14, 0.16)], PELO2 * 1.3, seg=28, anillos=12)
m.aro((0, 0, 0.845), 0.19, 0.218, 0.03, CUERO, alto=0.045)
m.aro((0, 0, 0.845), 0.205, 0.232, 0.016, BRONCE, alto=0.012, brillo=1.0)
m.regla = falda(0.8, 0.46)
for capa, (n, r, z1, w, col) in enumerate(((13, 0.0, 0.44, 0.052, ROJO), (13, 0.022, 0.52, 0.045, CUERO))):
    for i in range(n):
        a = (i + 0.5 * capa) / n * 2 * np.pi
        d, l = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0])
        q = np.linspace(0, 1, 9)
        c = (d * [0.19 + r, 0.22 + r, 0]) + np.outer(q, d * 0.07) + np.outer(0.83 - (0.83 - z1) * q, [0, 0, 1])
        P = np.stack([c - l * w, c - l * w * 0.5 + d * 0.008, c + l * w * 0.5 + d * 0.008, c + l * w], 1)
        m.lamina(P, 0.007, mezcla(np.broadcast_to(col * 0.7, P.shape), np.broadcast_to(col * 1.25, P.shape), q[:, None]))
        if capa:
            for zz in (0.72, 0.62, 0.54):
                k = (0.83 - zz) / (0.83 - z1)
                m.bloque(d * [0.19 + r, 0.22 + r, 0] + d * (0.07 * k + 0.012) + [0, 0, zz], (0.017, 0.022, 0.022), BRONCE, ejes=(d, l, (0, 0, 1)), forma=0.9, brillo=1.0, n=7, m=10)
m.hueso("hips")
m.bloque((0.215, 0, 0.845), (0.03, 0.075, 0.062), BRONCE, forma=0.7, brillo=1.0)
for s in (1, -1):  # cabeza de toro en la hebilla
    m.mechon((0.24, s * 0.03, 0.86), (0.2, s * 1, 0.5), 0.07, 0.013, ORO, cae=-0.5, plano=1, seg=6)
q = np.linspace(0, 1, 12)
m.tubo(np.stack([-0.17 - 0.2 * q, 0.05 * np.sin(q * 4), 0.78 - 0.35 * q ** 1.5], 1), 0.026 - 0.01 * q, PIEL2, seg=8)
for i in range(6):
    a = i / 6 * 2 * np.pi
    m.mechon((-0.36, -0.04, 0.45), (np.cos(a) * 0.3 - 0.3, np.sin(a) * 0.3, -1), 0.17, 0.034, PELO2 * 1.4, cae=0.1, seg=6)

# --- Cabeza de toro ---
m.hueso("head")
m.torno([(1.42, 0.13, 0.13), (1.2, 0.16, 0.18)], PIEL2 * 1.1, anillos=6, seg=22)
m.esfera((0.03, 0, 1.53), (0.19, 0.175, 0.175), lambda D: mezcla(lleno(PIEL, D), lleno(PELO, D), suave(0.0, 0.6, D[..., 2])), n=26, m=34)
# Morro: del cráneo al hocico.
q = np.linspace(0, 1, 14)
m.tubo(np.stack([0.08 + 0.23 * q, 0 * q, 1.505 - 0.115 * q], 1), np.interp(q, [0, 0.4, 0.75, 1], [0.15, 0.125, 0.1, 0.098]),
       mezcla(np.broadcast_to(PIEL, (14, 3)), np.broadcast_to(HOCICO, (14, 3)), suave(0.55, 0.8, q)), seg=24)
m.bloque((0.31, 0, 1.385), (0.058, 0.092, 0.066), HOCICO, forma=0.8, n=14, m=22)
m.bloque((0.352, 0, 1.405), (0.03, 0.062, 0.036), rgb("#2b1a19"), forma=0.8, brillo=0.3, n=12, m=18)
m.bloque((0.24, 0, 1.325), (0.1, 0.066, 0.038), HOCICO * 0.75, forma=0.8, n=12, m=18)
m.tubo([(0.335, 0.07, 1.352), (0.368, 0, 1.345), (0.335, -0.07, 1.352)], 0.009, rgb("#3a1a14"), seg=6)
a = np.linspace(0.25, 2 * np.pi - 0.25, 22)
m.tubo([(0.384 + 0.012 * np.cos(b), 0.043 * np.sin(b), 1.35 + 0.045 * np.cos(b)) for b in a], 0.0095, ORO, seg=8, brillo=1.0)  # argolla
for s in (1, -1):
    m.esfera((0.376, s * 0.034, 1.41), (0.013, 0.016, 0.014), rgb("#090505"), n=8, m=12)
    m.tubo([(0.2, s * 0.03, 1.605), (0.21, s * 0.1, 1.6), (0.14, s * 0.165, 1.585)], [0.026, 0.034, 0.018], PELO2, seg=9)  # ceño
    m.mechon((-0.01, s * 0.15, 1.53), (-0.15, s * 1, -0.05), 0.25, 0.062, PIEL, PELO, cae=0.35, plano=0.4)
    # Cuernos: salen de lado y suben hacia delante.
    k = np.linspace(0, 1, 26)
    eje = np.stack([0.02 + 0.2 * k ** 2.2, s * (0.1 + 0.33 * np.sin(k * 1.75)), 1.63 + 0.02 * k + 0.3 * k ** 2], 1)
    anillo = 0.5 + 0.5 * np.cos(k * 2 * np.pi * 9)
    m.tubo(eje, (0.066 * (1 - k) ** 0.7 + 0.004) * (1 + 0.05 * anillo * (k < 0.5)), mezcla(np.broadcast_to(CUERNO, (26, 3)), np.broadcast_to(CUERNO2, (26, 3)), np.clip(suave(0.62, 0.95, k) + 0.5 * suave(0.14, 0.0, k), 0, 1)), seg=16)
    m.tubo([(0.02 + 0.06 * np.cos(b), s * 0.17, 1.632 + 0.066 * np.sin(b)) for b in np.linspace(0, 2 * np.pi, 20)], 0.013, BRONCE, seg=7, brillo=1.0)
for i in range(26):  # flequillo y crin
    b = i * 2.4
    r = 0.1 * np.sqrt(i / 26)
    m.mechon((0.05 + r * np.cos(b), r * np.sin(b), 1.695 - r * 0.25), (np.cos(b) * 0.7 + 0.25, np.sin(b) * 0.8, 0.15), rng.uniform(0.12, 0.18), 0.045, PELO if i % 3 else PELO2 * 1.5, cae=0.85, seg=6)
for i in range(8):
    b = (i / 7 - 0.5) * 2
    m.mechon((0.17 + 0.05 * np.cos(b), 0.075 * np.sin(b), 1.32), (0.25, 0.3 * np.sin(b), -1), 0.17 + 0.05 * np.cos(b), 0.034, PELO2 * 1.3, cae=0.05, seg=6)

# --- Brazos ---
for lado, s in (("L", 1), ("R", -1)):
    U, L, H = f"armU{lado}", f"armL{lado}", f"hand{lado}"
    m.hueso(U, L, 1, s * 0.49, 0.05)
    y = np.linspace(0.18, 0.735, 24)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.18, 0.28, 0.38, 0.48, 0.56, 0.735], [0.11, 0.135, 0.12, 0.083, 0.105, 0.068]), PIEL, seg=22)
    m.hueso(U)
    m.esfera((0.045, s * 0.375, 1.185), (0.085, 0.09, 0.08), PIEL * 1.1, n=12, m=18)
    m.tubo([(0.123 * np.cos(b), s * 0.425, 1.17 + 0.123 * np.sin(b)) for b in np.linspace(0, 2 * np.pi, 22)], 0.017, BRONCE, seg=8, brillo=1.0)
    m.hueso(L)
    b, w = np.meshgrid(np.arange(20) / 20 * 2 * np.pi, np.linspace(0.555, 0.7, 7), indexing="ij")
    R = np.interp(w, [0.555, 0.7], [0.118, 0.085])
    m.rejilla(np.stack([R * np.cos(b), s * w, 1.17 + R * np.sin(b)], -1)[:, ::int(s)], CUERO)
    for w in (0.555, 0.63, 0.7):
        R = np.interp(w, [0.555, 0.7], [0.12, 0.087])
        m.tubo([(R * np.cos(b), s * w, 1.17 + R * np.sin(b)) for b in np.linspace(0, 2 * np.pi, 22)], 0.012, BRONCE, seg=7, brillo=1.0)
    m.hueso(H)
    m.bloque((0.005, s * 0.775, 1.17), (0.075, 0.07, 0.062), PIEL, forma=0.75, n=10, m=16)
    for k in range(4):
        x = 0.058 - 0.038 * k
        m.tubo([(x, s * 0.8, 1.215), (x, s * 0.862, 1.2), (x, s * 0.87, 1.145), (x, s * 0.815, 1.115)], 0.022, PIEL * 0.92, seg=8)

# --- Patas con pezuña ---
for lado, s in (("L", 1), ("R", -1)):
    y = s * 0.125
    m.hueso(f"legU{lado}", f"legL{lado}", 2, 0.39, 0.05)
    z = np.linspace(0.72, 0.1, 22)
    m.tubo([(0.0, y, a) for a in z], np.interp(z, [0.1, 0.24, 0.38, 0.55, 0.72], [0.06, 0.066, 0.098, 0.145, 0.13]), PELO * 1.2, seg=22)
    for fila, zz in enumerate((0.6, 0.52, 0.44, 0.36, 0.28, 0.2)):
        m.hueso(f"legU{lado}" if zz > 0.4 else f"legL{lado}")
        R = np.interp(zz, [0.1, 0.24, 0.38, 0.55, 0.72], [0.06, 0.066, 0.098, 0.145, 0.13])
        for i in range(10):
            a = (i + 0.5 * (fila % 2)) / 10 * 2 * np.pi
            d = np.array([np.cos(a), np.sin(a), 0])
            m.mechon(np.array([0, y, zz]) + d * R * 0.86, d * 0.4 + [0, 0, -1], 0.15, 0.044, PELO if (i + fila) % 3 else PELO2 * 1.6, cae=0.05, seg=6)
    m.hueso(f"foot{lado}")
    for k in (1, -1):
        m.bloque((0.045, y + k * 0.04, 0.045), (0.105, 0.037, 0.05), rgb("#1b1412"), forma=0.6, brillo=0.25, n=10, m=16)
huesos = humano()
rig = m.terminar("minotauro", huesos, detalle=0.5)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.187, s * 0.095, 1.552), (0.026, 0.026, 0.02), rgb("#ffffff"), n=8, m=12)
ojos.terminar("minotauro_ojos", huesos, ao=0, rig=rig)
