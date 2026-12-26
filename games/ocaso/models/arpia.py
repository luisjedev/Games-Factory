"""Arpía: cuerpo de mujer cubierto de plumas, alas en lugar de brazos y garras de rapaz."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, humano
from malla import mezcla, rgb, suave

PIEL, PIEL2 = rgb("#d3b49a"), rgb("#8d6a60")
PLUMA, PLUMA2, PUNTA = rgb("#6a4a5e"), rgb("#3b2a40"), rgb("#241a2a")
PECHO, PECHO2, OCRE = rgb("#d9bd92"), rgb("#a87c58"), rgb("#c0703a")
PATA, GARRA, PELO = rgb("#c9953f"), rgb("#1d1716"), rgb("#2a1c26")
m = Figura()
rng = np.random.default_rng(5)
lleno = lambda c, P: np.broadcast_to(c, P.shape)

# --- Torso ---
m.regla = tronco = lambda P: [("hips", 1 - suave(0.82, 0.98, P[:, 2])), ("chest", suave(0.82, 0.98, P[:, 2]))]
m.torno([(1.29, 0.05, 0.055), (1.23, 0.09, 0.15), (1.13, 0.135, 0.19), (1.0, 0.115, 0.145), (0.88, 0.105, 0.13), (0.76, 0.14, 0.165), (0.64, 0.1, 0.12)],
        lambda t, a, P: mezcla(lleno(PLUMA, P), lleno(PECHO2, P), suave(-0.02, 0.08, P[..., 0])), seg=32, anillos=26)
# Plumón en escamas: claro por delante, oscuro por la espalda.
for fila, z in enumerate(np.linspace(1.24, 0.66, 11)):
    rx, ry = np.interp(z, [0.64, 0.76, 0.88, 1.0, 1.13, 1.23], [0.1, 0.14, 0.105, 0.115, 0.135, 0.1]), np.interp(z, [0.64, 0.76, 0.88, 1.0, 1.13, 1.23], [0.12, 0.165, 0.13, 0.145, 0.19, 0.16])
    for i in range(17):
        a = (i + 0.5 * (fila % 2)) / 17 * 2 * np.pi
        d = np.array([np.cos(a), np.sin(a), 0])
        c = PECHO * rng.uniform(0.88, 1.08) if d[0] > 0.25 else mezcla(PLUMA, PLUMA2, np.array(rng.uniform(0, 0.8)))
        m.mechon((d[0] * rx * 0.93, d[1] * ry * 0.93, z), d * 0.35 + [0, 0, -1], rng.uniform(0.11, 0.14), 0.04, c, c * (0.7 if d[0] > 0.25 else 1.5), cae=0.02, plano=0.35, seg=6)
# Gola de plumas largas.
m.hueso("chest")
for fila in range(2):
    for i in range(18):
        a = (i + 0.5 * fila) / 18 * 2 * np.pi
        d = np.array([np.cos(a), np.sin(a), 0])
        m.mechon(d * [0.06, 0.075, 0] + [0, 0, 1.275 - 0.03 * fila], d + [0, 0, -0.45 - 0.3 * fila], rng.uniform(0.14, 0.19), 0.04, PLUMA2 if i % 2 else OCRE, cae=0.45, plano=0.35, seg=6)
# Cola en abanico.
m.hueso("hips")
for i in range(9):
    k = (i - 4) / 4
    m.mechon((-0.1, k * 0.06, 0.72), (-1, k * 0.55, -0.35), 0.52 - 0.1 * abs(k), 0.062, PLUMA if i % 2 else PLUMA2, PUNTA, cae=0.12, plano=0.2)

# --- Cabeza ---
m.hueso("head")
m.torno([(1.38, 0.055, 0.055), (1.2, 0.07, 0.08)], PIEL, anillos=6, seg=18)


def cara(D):
    c = mezcla(lleno(PIEL, D), lleno(PIEL2, D), suave(-0.2, -0.9, D[..., 2]) * 0.6)
    ojo = np.exp(-(((np.abs(D[..., 1]) - 0.38) / 0.24) ** 2 + ((D[..., 2] - 0.05) / 0.2) ** 2)) * (D[..., 0] > 0)  # antifaz oscuro
    return mezcla(c, lleno(PUNTA, D), np.clip(ojo * 1.2, 0, 0.9))


m.esfera((0.02, 0, 1.48), (0.175, 0.16, 0.19), cara, n=30, m=40)
m.mechon((0.17, 0, 1.485), (1, 0, -0.35), 0.13, 0.034, PATA, GARRA, cae=0.75, plano=0.9, seg=9)  # pico
m.tubo([(0.17, 0.042, 1.405), (0.187, 0, 1.4), (0.17, -0.042, 1.405)], 0.007, rgb("#5c2630"), seg=6)
for s in (1, -1):
    m.mechon((0.165, s * 0.03, 1.55), (0.15, s * 1, 0.55), 0.17, 0.024, PELO, cae=-0.1, plano=0.6)  # ceja en punta
# Melena y cresta hacia atrás.
for fila in range(5):
    for i in range(11):
        a = np.pi + (i / 10 - 0.5) * (3.7 - fila * 0.15) + 0.14 * (fila % 2)
        z = 1.65 - fila * 0.07
        r = np.sqrt(max(0.02, 1 - ((z - 1.48) / 0.2) ** 2)) * 0.165
        m.mechon((0.02 + r * np.cos(a), r * np.sin(a), z), (np.cos(a) * 0.9, np.sin(a) * 0.7, -0.35), rng.uniform(0.2, 0.3), 0.042, PELO if i % 3 else OCRE * 0.8, cae=0.5, plano=0.5, seg=6)
for i in range(11):
    k = (i - 5) / 5
    m.mechon((0.05 - 0.05 * abs(k), k * 0.1, 1.645), (-0.55 + 0.3 * (1 - abs(k)), k * 0.8, 1), 0.27 - 0.07 * abs(k), 0.036, OCRE if i % 2 else PLUMA2, PUNTA, cae=0.35, plano=0.3)

# --- Alas: en T, con las plumas hacia atrás. Sin usar la mano, que gira por su cuenta ---
for lado, s in (("L", 1), ("R", -1)):
    U, L = f"armU{lado}", f"armL{lado}"
    m.hueso(U, L, 1, s * 0.49, 0.05)
    y = np.linspace(0.14, 0.76, 20)
    m.tubo([(0.0, s * a, 1.17) for a in y], np.interp(y, [0.14, 0.27, 0.45, 0.6, 0.76], [0.07, 0.066, 0.046, 0.04, 0.02]), PLUMA2, seg=14)
    # Tres capas: remeras largas abajo, coberteras medias y plumón junto al hueso.
    for n, z, largo, ancho, base, fin in ((15, 1.155, 0.56, 0.06, PLUMA, PUNTA), (15, 1.178, 0.36, 0.055, OCRE * 0.85, PLUMA2), (17, 1.2, 0.2, 0.045, PLUMA2 * 1.5, PLUMA)):
        for i in range(n):
            k = i / (n - 1)
            yy = 0.2 + 0.56 * k
            abre = suave(0.45, 1.0, np.array(k)) * 1.25  # hacia la punta, las plumas se abren en abanico
            m.hueso(U if yy < 0.46 else L)
            l = largo * (0.72 + 0.5 * k)
            m.mechon((0.01, s * yy, z), (-np.cos(abre), s * np.sin(abre), 0.02), l, ancho, base if i % 2 else base * 0.8, fin, cae=0.08, plano=0.16, seg=7)
    m.hueso(L)
    m.mechon((0.03, s * 0.7, 1.18), (0.8, s * 0.7, 0), 0.12, 0.018, GARRA, cae=0.4, plano=1, seg=6)

# --- Patas ---
for lado, s in (("L", 1), ("R", -1)):
    y = s * 0.115
    m.hueso(f"legU{lado}", f"legL{lado}", 2, 0.39, 0.04)
    z = np.linspace(0.72, 0.09, 22)
    m.tubo([(0.0, y, a) for a in z], np.interp(z, [0.09, 0.2, 0.34, 0.45, 0.58, 0.72], [0.026, 0.024, 0.03, 0.065, 0.1, 0.09]),
           mezcla(np.broadcast_to(PATA, (22, 3)), np.broadcast_to(PLUMA, (22, 3)), suave(0.34, 0.42, z)), seg=16)
    m.hueso(f"legU{lado}")
    for fila, zz in enumerate((0.66, 0.58, 0.5, 0.43)):
        R = np.interp(zz, [0.34, 0.45, 0.58, 0.72], [0.03, 0.065, 0.1, 0.09])
        for i in range(9):
            a = (i + 0.5 * (fila % 2)) / 9 * 2 * np.pi
            d = np.array([np.cos(a), np.sin(a), 0])
            m.mechon(np.array([0, y, zz]) + d * R * 0.85, d * 0.35 + [0, 0, -1], 0.13, 0.036, PECHO2 if d[0] > 0.3 else PLUMA, cae=0.03, plano=0.4, seg=6)
    m.hueso(f"foot{lado}")
    m.esfera((0.0, y, 0.07), (0.04, 0.036, 0.036), PATA, n=10, m=14)
    for a in (-0.55, 0, 0.55, np.pi):
        d = np.array([np.cos(a), np.sin(a), 0])
        l = 0.13 if a < 3 else 0.09
        c = np.array([0, y, 0.0])
        m.tubo([c + d * 0.02 + [0, 0, 0.07], c + d * l * 0.6 + [0, 0, 0.062], c + d * l + [0, 0, 0.032]], [0.026, 0.024, 0.02], PATA, seg=8)
        m.mechon(c + d * l * 0.95 + [0, 0, 0.036], d + [0, 0, -0.1], 0.1, 0.017, GARRA, cae=0.4, plano=1, seg=6)
huesos = humano()
rig = m.terminar("arpia", huesos, detalle=0.5)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.166, s * 0.062, 1.492), (0.018, 0.027, 0.019), rgb("#ffffff"), n=8, m=12)
ojos.terminar("arpia_ojos", huesos, ao=0, rig=rig)
