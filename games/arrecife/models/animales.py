"""Animales que no son peces de arrecife. Tamaño real de juego en metros (el pez payaso mide 1)."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _malla import TAU, Malla, cuerpo, curva, mezcla, rgb, ruido, suave, unit

BLANCO, NEGRO = rgb("#fbf6ea"), rgb("#10121c")


def liso(c, forma):
    return np.broadcast_to(c, (*forma, 3)).copy()


def ojos(m, sup, t, ang, r, iris, parpado, mira=(0.45, 0.88, 0.08), hundido=0.4, n=11):
    for lado in (1, -1):
        p = sup(t, ang)
        m.ojo((p[0], (p[1] - r * hundido) * lado, p[2]), r, (mira[0], mira[1] * lado, mira[2]), iris, parpado, n=n)


def boca(m, sup, t, ang, color, r, n=21):
    a = np.linspace(-1, 1, n)
    m.tubo(sup(t * (0.3 + 0.7 * np.abs(a) ** 1.4), math.pi - ang * a), r * (1.05 - 0.6 * a * a), color, seg=6)


def tortuga():
    m = Malla()
    verde, claro, crema = rgb("#5fae4e"), rgb("#a8d873"), rgb("#f3e2a4")
    marron, miel = rgb("#6e3f1c"), rgb("#d08a3a")
    # Escudos: celdas de Voronoi sobre una rejilla hexagonal.
    centros = np.array([(x, y) for x, y in [(1.0, 0), (0.42, 0), (-0.2, 0), (-0.8, 0)]] +
                       [(x, s * 0.62) for s in (1, -1) for x in (0.78, 0.12, -0.52)] +
                       [(1.25 * math.cos(a), 1.02 * math.sin(a)) for a in np.arange(14) / 14 * TAU + 0.22])
    def capa(D):
        P = D * [1.25, 1.0, 1]
        d = np.sort(np.linalg.norm(P[..., None, :2] - centros, axis=-1), axis=-1)
        junta = suave(0.02, 0.11, d[..., 1] - d[..., 0])
        c = mezcla(liso(marron, d.shape[:-1]), liso(miel, d.shape[:-1]), suave(0.45, 0.0, d[..., 0]))
        return mezcla(liso(crema * 0.75, d.shape[:-1]), c, junta)
    def bulto(D):
        P = D * [1.25, 1.0, 1]
        d = np.sort(np.linalg.norm(P[..., None, :2] - centros, axis=-1), axis=-1)
        return 1 + 0.035 * suave(0.0, 0.14, d[..., 1] - d[..., 0])
    m.esfera((0, 0, 0.02), (1.25, 1.0, 0.56), capa, n=44, m=96, brillo=0.5, corte=1.62, deforma=bulto)
    a = np.linspace(0, TAU, 65)
    m.tubo(np.stack([1.24 * np.cos(a), 0.99 * np.sin(a), 0 * a], 1), 0.065, crema * 0.8, seg=8, redondo=False)
    m.esfera((0, 0, 0.0), (1.2, 0.95, 0.27), lambda D: mezcla(liso(crema, D.shape[:-1]), liso(crema * 0.6, D.shape[:-1]), suave(0.9, 1, np.cos(D[..., 0] * 14))), n=14, m=40, eje=(0, 0, -1), corte=1.65)
    def piel(P, esc=5.0):
        d = np.abs(np.sin(P[..., 0] * esc * 2.3 + ruido(P, 3, 2)) * np.sin(P[..., 1] * esc * 2.3 + ruido(P, 3, 2, 5)))
        return mezcla(liso(claro, d.shape), liso(verde, d.shape), suave(0.08, 0.3, d))
    # Cuello y cabeza.
    m.tubo([(0.95, 0, 0.02), (1.2, 0, 0.06), (1.45, 0, 0.14), (1.6, 0, 0.18)], [0.24, 0.22, 0.21, 0.2], claro, seg=20, brillo=0.3)
    m.esfera((1.72, 0, 0.22), (0.40, 0.30, 0.29), lambda D: mezcla(piel(D * 0.9), liso(crema, D.shape[:-1]), suave(-0.15, -0.6, D[..., 2])), n=26, m=36, brillo=0.4, eje=(1, 0, 0))
    m.esfera((2.0, 0, 0.13), (0.17, 0.17, 0.14), crema, n=12, m=20, brillo=0.4)
    for s in (1, -1):
        m.ojo((1.84, 0.205 * s, 0.31), 0.115, (0.6, 0.8 * s, 0.1), "#6a4a1a", verde, n=13)
    a = np.linspace(-1.35, 1.35, 21)
    m.tubo(np.stack([1.96 + 0.215 * np.cos(a), 0.235 * np.sin(a), 0.085 + 0.09 * np.abs(a / 1.35) ** 2.2], 1), 0.013, rgb("#4a5a20"), seg=6)
    def aleta_c(u, v):
        d = np.abs(np.sin(u * 13 + 2 * np.sin(v * 5)) * np.sin(v * 17))
        return mezcla(liso(claro, u.shape), liso(verde * 0.8, u.shape), suave(0.1, 0.35, d))
    for s in (1, -1):
        m.aleta([(0.95, 0.62 * s, -0.02), (0.75, 0.74 * s, -0.04), (0.45, 0.80 * s, -0.04)],
                [(1.02, 1.25 * s, -0.06), (0.85, 1.75 * s, -0.1), (0.42, 2.15 * s, -0.16), (0.05, 2.32 * s, -0.18), (-0.1, 2.2 * s, -0.18), (0.0, 1.85 * s, -0.14), (0.2, 1.35 * s, -0.08)], aleta_c, 0.085, 26, 18, peso=1.0, brillo=0.35)
        m.aleta([(-0.75, 0.55 * s, -0.04), (-0.9, 0.42 * s, -0.04), (-1.02, 0.25 * s, -0.04)],
                [(-1.15, 0.95 * s, -0.1), (-1.5, 0.85 * s, -0.12), (-1.45, 0.5 * s, -0.1)], aleta_c, 0.06, 18, 10, peso=0.35, brillo=0.35)
    m.tubo([(-1.15, 0, -0.02), (-1.5, 0, -0.06)], [0.1, 0.02], claro)
    m.objeto("tortuga", (0, 0, 0), ao=0.55, alcance=0.5)


def raya(nombre, lugar, envergadura, delante, detras, grueso, col_arriba, col_abajo, cuernos, cola_larga):
    """Mantas y rayas: un ala continua con peso de animación hacia las puntas."""
    m = Malla()
    s, q = np.meshgrid(np.linspace(-1, 1, 121), np.linspace(0, 1, 40), indexing="ij")
    a = np.abs(s)
    ini, fin = curva(delante, a), curva(detras, a)
    x = ini + (fin - ini) * (0.5 - 0.5 * np.cos(q * math.pi))
    g = grueso * (1 - a ** 1.5 * 0.96) * np.sin(math.pi * np.clip(0.5 - 0.5 * np.cos(q * math.pi), 0, 1) ** 0.62) * (0.35 + 0.65 * np.exp(-(s * 3.2) ** 2))
    y = s * envergadura
    for signo, col in ((1, col_arriba), (-0.62, col_abajo)):
        P = np.stack([x, y, g * signo], -1)
        m.rejilla(P, col(P, a, q), 0.4, a ** 1.6)
    dorso = lambda px, py: np.array([px, py, grueso * 0.9])
    lc = col_arriba(np.zeros((1, 1, 3)), np.ones((1, 1)) * 0.2, np.ones((1, 1)) * 0.5)[0, 0]
    x0 = curva(detras, 0.0)
    n = 24
    t = np.linspace(0, 1, n)
    m.tubo(np.stack([x0 + 0.15 - t * cola_larga, 0 * t, 0.02 + 0.03 * np.sin(t * 3)], 1), 0.075 * grueso / 0.3 * (1 - 0.88 * t), lc, seg=8)
    if cuernos:
        for sg in (1, -1):
            m.aleta([(curva(delante, 0.2) - 0.05, 0.42 * sg, 0.10), (curva(delante, 0.2) - 0.05, 0.44 * sg, 0), (curva(delante, 0.2) - 0.05, 0.42 * sg, -0.12)],
                    [(1.75, 0.40 * sg, 0.02), (1.85, 0.36 * sg, -0.06), (1.72, 0.36 * sg, -0.18)], lc, 0.06, 12, 10)
            m.ojo((curva(delante, 0.26) - 0.14, 0.53 * sg, 0.10), 0.105, (0.55, 0.8 * sg, 0.15), "#5b3a1e", None, n=12)
        a = np.linspace(-1, 1, 17)
        m.tubo(np.stack([1.17 - 0.08 * a * a, a * 0.36, -0.05 + 0.05 * a * a], 1), 0.018, NEGRO, seg=6)
    else:
        for sg in (1, -1):
            m.ojo(dorso(0.42, 0.17 * sg), 0.085, (0.4, 0.75 * sg, 0.45), "#d9a12a", lc, n=11)
    m.objeto(nombre, lugar, ao=0.35, alcance=0.4)


def manta():
    osc, med = rgb("#1c2f5c"), rgb("#3f6db5")
    def arriba(P, a, q):
        c = mezcla(liso(osc, a.shape), liso(med, a.shape), suave(0.5, 1, a) * 0.6)
        hombro = (1 - suave(0.09, 0.15, np.hypot((P[..., 0] - 0.55 - 0.1 * a) / 1.1, (np.abs(P[..., 1]) - 0.75) / 2.6)))
        return mezcla(c, liso(rgb("#dfeaf5"), a.shape), hombro * 0.9)
    def abajo(P, a, q):
        c = mezcla(liso(BLANCO, a.shape), liso(med, a.shape), suave(0.72, 1, a))
        agallas = suave(0.6, 0.9, np.sin(P[..., 0] * 34)) * (np.abs(np.abs(P[..., 1]) - 0.35) < 0.14) * (P[..., 0] > 0.0) * (P[..., 0] < 0.75)
        return mezcla(c, liso(osc, a.shape), agallas * 0.8)
    raya("manta", (5, 0, 0), 2.7, [(0, 1.15), (0.2, 1.1), (0.45, 0.72), (0.75, 0.05), (1, -0.75)],
         [(0, -1.15), (0.2, -0.95), (0.5, -0.62), (0.8, -0.65), (1, -0.8)], 0.34, arriba, abajo, True, 2.0)


def raya_azul():
    base, azul = rgb("#d9a65a"), rgb("#1e8dff")
    pts = np.array([(math.cos(k * 2.4) * math.sqrt(k / 34) * 0.8, math.sin(k * 2.4) * math.sqrt(k / 34) * 0.85) for k in range(1, 34)])
    def arriba(P, a, q):
        d = np.linalg.norm(P[..., None, :2] - pts, axis=-1).min(-1)
        return mezcla(mezcla(liso(base, a.shape), liso(rgb("#8f5a2a"), a.shape), suave(0.5, 1, a) * 0.5), liso(azul, a.shape), 1 - suave(0.05, 0.075, d))
    raya("raya", (10, 0, 0), 0.95, [(0, 0.9), (0.4, 0.8), (0.75, 0.48), (1, 0.0)], [(0, -0.75), (0.4, -0.68), (0.75, -0.42), (1, -0.05)],
         0.2, arriba, lambda P, a, q: liso(BLANCO, a.shape), False, 1.6)


def tiburon():
    m = Malla()
    gris, claro = rgb("#5d7f9e"), rgb("#eef4f6")
    def pinta(t, z, P):
        c = mezcla(liso(claro, t.shape), liso(gris, t.shape), suave(-0.28, -0.05, z + 0.12 * np.sin(t * 9)))
        c = mezcla(c, liso(gris * 0.65, t.shape), suave(0.5, 1, z) * 0.6)
        for g in range(5):
            c = mezcla(c, liso(gris * 0.25, t.shape), (1 - suave(0.0025, 0.005, np.abs(t - 0.245 - g * 0.017 + 0.012 * z))) * (np.abs(z) < 0.42))
        return c
    sup = cuerpo(m, [(0, 0.0), (0.04, 0.12), (0.15, 0.32), (0.36, 0.48), (0.6, 0.34), (0.85, 0.14), (1, 0.09)],
                 [(0, 0.0), (0.04, -0.09), (0.15, -0.27), (0.38, -0.42), (0.6, -0.3), (0.85, -0.11), (1, -0.08)],
                 [(0, 0.0), (0.04, 0.16), (0.15, 0.34), (0.36, 0.42), (0.6, 0.27), (0.85, 0.09), (1, 0.045)], pinta, largo=(2.4, -1.75), anillos=170, seg=44, brillo=0.5)
    ojos(m, sup, 0.10, 1.12, 0.105, "#2d6f8f", gris)
    boca(m, sup, 0.115, 0.95, rgb("#1c2836"), 0.022)
    punta = lambda u, v: mezcla(liso(gris, u.shape), liso(NEGRO * 2, u.shape), suave(0.76, 0.84, v))
    m.aleta([(0.75, 0, 0.42), (0.4, 0, 0.42), (0.02, 0, 0.36)], [(0.12, 0, 1.0), (-0.08, 0, 1.12), (-0.14, 0, 0.98), (-0.12, 0, 0.5)], punta, 0.06, 18, 12)
    m.aleta([(-0.95, 0, 0.12), (-1.2, 0, 0.07)], [(-1.25, 0, 0.4), (-1.34, 0, 0.36), (-1.32, 0, 0.2)], punta, 0.03, 10, 6)
    m.aleta([(-0.95, 0, -0.09), (-1.2, 0, -0.06)], [(-1.25, 0, -0.36), (-1.34, 0, -0.32), (-1.32, 0, -0.18)], punta, 0.03, 10, 6)
    for s in (1, -1):
        m.aleta([(1.0, 0.32 * s, -0.2), (0.75, 0.34 * s, -0.22), (0.48, 0.32 * s, -0.22)], [(0.4, 1.15 * s, -0.5), (0.1, 1.4 * s, -0.6), (0.02, 1.25 * s, -0.55), (0.18, 0.6 * s, -0.32)], punta, 0.05, 18, 12, peso=0.25)
        m.aleta([(-0.5, 0.08 * s, -0.17), (-0.8, 0.05 * s, -0.12)], [(-0.85, 0.42 * s, -0.42), (-1.0, 0.42 * s, -0.42), (-1.0, 0.2 * s, -0.28)], punta, 0.03, 10, 6)
    m.aleta([(-1.62, 0, 0.09), (-1.74, 0, 0), (-1.66, 0, -0.08)], [(-2.2, 0, 0.72), (-2.52, 0, 0.98), (-2.42, 0, 0.7), (-2.08, 0, 0.06), (-2.18, 0, -0.38), (-2.12, 0, -0.52), (-1.9, 0, -0.32)], punta, 0.05, 40, 10)
    m.objeto("tiburon", (0, 0, 6), ao=0.45, alcance=0.5)


def fluke(m, x, z, ancho, col, grosor):
    """Aleta caudal horizontal de los cetáceos."""
    a = ancho
    m.aleta([(x + 0.12 * a, 0.10 * a, z), (x, 0, z), (x + 0.12 * a, -0.10 * a, z)],
            [(x - 0.22 * a, 0.75 * a, z), (x - 0.55 * a, 1.0 * a, z), (x - 0.5 * a, 0.5 * a, z), (x - 0.34 * a, 0, z), (x - 0.5 * a, -0.5 * a, z), (x - 0.55 * a, -1.0 * a, z), (x - 0.22 * a, -0.75 * a, z)], col, grosor, 45, 10)


def delfin():
    m = Malla()
    lomo_c, med, cl = rgb("#4a7ca6"), rgb("#8ab6d6"), rgb("#f7f4ee")
    def pinta(t, z, P):
        c = mezcla(liso(cl, t.shape), liso(med, t.shape), suave(-0.5, -0.25, z + 0.15 * np.sin(t * 7)))
        return mezcla(c, liso(lomo_c, t.shape), suave(0.1, 0.4, z + 0.2 * np.sin(t * 7 + 1)))
    sup = cuerpo(m, [(0, -0.03), (0.03, 0.04), (0.10, 0.07), (0.15, 0.24), (0.24, 0.38), (0.42, 0.46), (0.7, 0.27), (1, 0.08)],
                 [(0, -0.07), (0.03, -0.12), (0.10, -0.14), (0.16, -0.23), (0.28, -0.35), (0.45, -0.39), (0.7, -0.22), (1, -0.07)],
                 [(0, 0.0), (0.03, 0.08), (0.10, 0.11), (0.16, 0.25), (0.28, 0.36), (0.45, 0.38), (0.7, 0.2), (1, 0.05)], pinta, largo=(1.75, -1.5), anillos=110, seg=40, brillo=0.75)
    ojos(m, sup, 0.19, 1.5, 0.095, "#2b4a6a", med)
    a = np.linspace(-1, 1, 25)
    m.tubo(sup(0.012 + 0.13 * np.abs(a) ** 1.3, 1.62 * np.sign(a) * (1 - np.exp(-np.abs(a) * 9)) + math.pi * (a == 0)), 0.012, rgb("#27445e"), seg=6)
    c = lambda u, v: liso(lomo_c, u.shape)
    m.aleta([(0.35, 0, 0.42), (0.1, 0, 0.43), (-0.15, 0, 0.36)], [(0.0, 0, 0.72), (-0.22, 0, 0.85), (-0.3, 0, 0.78), (-0.25, 0, 0.42)], c, 0.045, 16, 10, brillo=0.7)
    for s in (1, -1):
        m.aleta([(0.85, 0.29 * s, -0.2), (0.7, 0.3 * s, -0.22), (0.52, 0.29 * s, -0.24)], [(0.55, 0.72 * s, -0.48), (0.35, 0.85 * s, -0.56), (0.27, 0.78 * s, -0.54), (0.35, 0.45 * s, -0.36)], c, 0.045, 14, 10, peso=0.3, brillo=0.7)
    fluke(m, -1.45, 0, 0.62, c, 0.045)
    m.objeto("delfin", (6, 0, 6), ao=0.45, alcance=0.5)


def ballena():
    m = Malla()
    az, cl = rgb("#33567f"), rgb("#dfe8ee")
    def pinta(t, z, P):
        c = mezcla(liso(cl, t.shape), liso(az, t.shape), suave(-0.42, -0.2, z + 0.12 * np.sin(t * 6)))
        surco = suave(0.2, 0.75, np.cos(np.arctan2(P[..., 1], -P[..., 2] + 0.4) * 44)) * suave(-0.28, -0.4, z) * (1 - suave(0.48, 0.58, t)) * suave(0.02, 0.05, t)
        c = mezcla(c, liso(az * 0.7, t.shape), surco * 0.75)
        motas = suave(0.28, 0.42, ruido(P, 1.6, 2, 7)) * suave(-0.1, 0.4, z)
        return mezcla(c, liso(rgb("#7fa6c9"), t.shape), motas * 0.55)
    sup = cuerpo(m, [(0, 0.0), (0.03, 0.42), (0.12, 0.85), (0.3, 1.35), (0.45, 1.4), (0.7, 0.8), (0.9, 0.36), (1, 0.24)],
                 [(0, -0.2), (0.03, -0.75), (0.12, -1.3), (0.3, -1.75), (0.45, -1.55), (0.7, -0.75), (0.9, -0.3), (1, -0.2)],
                 [(0, 0.0), (0.03, 0.65), (0.12, 1.2), (0.3, 1.6), (0.45, 1.5), (0.7, 0.72), (0.9, 0.24), (1, 0.13)], pinta, largo=(7.2, -5.6), anillos=150, seg=120, brillo=0.45)
    ojos(m, sup, 0.175, 1.75, 0.25, "#3a2a1c", az, n=13)
    a = np.linspace(-1, 1, 41)
    m.tubo(sup(0.004 + 0.165 * np.abs(a) ** 1.25, 1.95 * np.sign(a) * (1 - np.exp(-np.abs(a) * 8)) + math.pi * (a == 0)), 0.045, az * 0.4, seg=6)
    c = lambda u, v: mezcla(liso(az, u.shape), liso(cl, u.shape), suave(0.25, 0.8, v + 0.15 * np.sin(u * 30)) * 0.7)
    for s in (1, -1):
        m.aleta([(4.0, 1.35 * s, -0.8), (3.5, 1.42 * s, -0.9), (2.9, 1.4 * s, -0.95)], [(2.9, 3.3 * s, -1.9), (1.6, 4.4 * s, -2.4), (1.1, 4.3 * s, -2.4), (1.6, 2.8 * s, -1.6)], c, 0.2, 30, 18, radios=6, peso=1.0)
    m.aleta([(-1.4, 0, 0.95), (-1.8, 0, 0.85), (-2.3, 0, 0.68)], [(-2.1, 0, 1.3), (-2.45, 0, 1.35), (-2.6, 0, 0.8)], az, 0.12, 14, 8)
    fluke(m, -5.3, 0.02, 2.3, c, 0.16)
    m.objeto("ballena", (0, 0, 14), ao=0.4, alcance=1.5)


def medusa():
    m = Malla()
    rosa, viol, cl = rgb("#ff9ad5"), rgb("#9a5cff"), rgb("#ffe6f7")
    n, k = 26, 64
    th, ph = np.meshgrid(np.linspace(0, 1, n), np.arange(k) / k * TAU, indexing="ij")
    r = np.sin(th * 1.9) * 0.75 * (1 + 0.035 * np.cos(ph * 16) * th ** 3)
    z = 0.62 * np.cos(th * 1.72) + 0.03 * np.cos(ph * 16) * th ** 3
    P = np.stack([r * np.cos(ph), r * np.sin(ph), z], -1)
    c = mezcla(liso(cl, th.shape), liso(rosa, th.shape), suave(0.2, 0.75, th))
    c = mezcla(c, liso(viol, th.shape), np.maximum(suave(0.88, 0.98, th), suave(0.75, 0.95, np.cos(ph * 8)) * suave(0.15, 0.4, th) * 0.6))
    interior = P[::-1] * [0.93, 0.93, 0.86]
    m.rejilla(np.concatenate([P, interior]), np.concatenate([c, liso(viol * 0.8, th.shape)]), 0.7, 0.0, cerrar=True)
    for i in range(4):  # brazos orales rizados
        a = i / 4 * TAU + 0.4
        q = np.linspace(0, 1, 14)
        c0 = np.array([math.cos(a), math.sin(a), 0]) * 0.13
        p = c0 + np.stack([0.06 * np.sin(q * 9 + i), 0.06 * np.cos(q * 8 + i), 0.28 - 1.7 * q], 1)
        d = np.array([math.cos(a), math.sin(a), 0]) * 0.15
        m.aleta([tuple(x) for x in p[:]], [tuple(x + d * (1 - 0.7 * w)) for x, w in zip(p, q)], lambda u, v: mezcla(liso(cl, u.shape), liso(rosa, u.shape), v), 0.02, 34, 5, onda=0.07, peso=0)
        m.tubo(p, 0.055 * (1 - 0.8 * q), rosa, seg=6, peso=q)
    for i in range(18):
        a = i / 18 * TAU
        q = np.linspace(0, 1, 14)
        L = 1.6 + 0.7 * math.sin(i * 5.1)
        m.tubo(np.stack([0.68 * math.cos(a) * (1 - 0.25 * q), 0.68 * math.sin(a) * (1 - 0.25 * q), -0.06 - L * q], 1), 0.014 * (1 - 0.6 * q), viol, seg=4, peso=q)
    m.objeto("medusa", (8, 0, 14), ao=0.25, alcance=0.4)


def pulpo():
    m = Malla()
    nar, osc, cl = rgb("#e8503a"), rgb("#a3243f"), rgb("#ffc2a0")
    def pinta(D):
        c = mezcla(liso(nar, D.shape[:-1]), liso(osc, D.shape[:-1]), suave(0.05, 0.3, ruido(D, 3.4, 2, 4)))
        return mezcla(c, liso(cl, D.shape[:-1]), suave(-0.2, -0.8, D[..., 2]))
    m.esfera((-0.42, 0, 0.95), (0.62, 0.5, 0.56), pinta, n=30, m=40, brillo=0.65, eje=(0, 0, 1), deforma=lambda D: 1 - 0.2 * np.clip(D[..., 0], 0, 1))
    m.esfera((0.08, 0, 0.58), (0.36, 0.36, 0.40), pinta, n=22, m=30, brillo=0.65)
    for s in (1, -1):
        m.ojo((0.24, 0.2 * s, 0.84), 0.145, (0.75, 0.55 * s, 0.05), "#ffb52e", nar, n=14)
    a = np.linspace(-0.6, 0.6, 13)
    m.tubo(np.stack([0.08 + 0.37 * np.cos(a), 0.37 * np.sin(a), 0.53 + 0.16 * a * a], 1), 0.014, osc * 0.6, seg=6)
    q = np.linspace(0, 1, 34)
    for i in range(8):
        a = (i + 0.5) / 8 * TAU
        giro = 1.5 * (1 if i % 2 else -1)
        ang = a + giro * q ** 2.2 * 2.2
        paso = 1.55 / 33
        x = 0.16 * math.cos(a) + np.cumsum(np.cos(ang) * paso * (1 - 0.35 * q))
        y = 0.16 * math.sin(a) + np.cumsum(np.sin(ang) * paso * (1 - 0.35 * q))
        z = 0.42 * np.exp(-(q * 3.4) ** 1.6) + 0.07 + 0.22 * suave(0.6, 1, q) * (0.5 + 0.5 * math.sin(i * 2.3))
        m.tubo(np.stack([x, y, z], 1), 0.15 * (1 - q) ** 0.8 + 0.012, mezcla(liso(nar, q.shape), liso(osc, q.shape), 0.5 + 0.5 * np.sin(q * 26)), seg=10, brillo=0.6, peso=q ** 1.5)
    m.objeto("pulpo", (12, 0, 14), ao=0.6, alcance=0.4)


def caballito():
    m = Malla()
    am, nar, cl = rgb("#ffb21f"), rgb("#ff7a1f"), rgb("#ffe9a0")
    k = np.linspace(0, 1, 90)
    x = curva([(0, 0.02), (0.12, -0.06), (0.35, 0.12), (0.55, 0.02), (0.7, -0.10), (0.82, -0.02), (0.9, 0.10), (0.96, 0.06), (1, 0.0)], k)
    z = curva([(0, 0.62), (0.12, 0.46), (0.35, 0.12), (0.55, -0.2), (0.7, -0.46), (0.82, -0.62), (0.9, -0.56), (0.96, -0.46), (1, -0.49)], k)
    r = curva([(0, 0.085), (0.12, 0.09), (0.33, 0.165), (0.5, 0.11), (0.65, 0.06), (0.85, 0.035), (1, 0.014)], k) * (1 + 0.07 * np.cos(k * TAU * 26))
    m.tubo(np.stack([x, 0 * k, z], 1), r, mezcla(liso(am, k.shape), liso(nar, k.shape), 0.5 - 0.5 * np.cos(k * TAU * 26)), seg=18, brillo=0.45)
    m.esfera((0.06, 0, 0.68), (0.15, 0.115, 0.125), am, n=16, m=24, brillo=0.45)
    m.tubo([(0.14, 0, 0.665), (0.27, 0, 0.62), (0.37, 0, 0.585), (0.40, 0, 0.575)], [0.07, 0.045, 0.042, 0.058], mezcla(liso(am, (4,)), liso(cl, (4,)), np.linspace(0, 1, 4)), seg=14, brillo=0.45)
    for s in (1, -1):
        m.ojo((0.10, 0.078 * s, 0.715), 0.06, (0.55, 0.8 * s, 0.05), "#6a3a12", nar, n=10)
        m.aleta([(-0.02, 0.09 * s, 0.6), (-0.04, 0.09 * s, 0.54)], [(-0.12, 0.15 * s, 0.68), (-0.17, 0.17 * s, 0.6), (-0.13, 0.15 * s, 0.52)], cl, 0.008, 10, 5, peso=0.5, radios=4)
    for i in range(5):
        a = -0.5 + i * 0.25
        m.tubo([(0.02, 0, 0.77), (0.02 + 0.12 * math.sin(a), 0, 0.77 + 0.12 * math.cos(a))], [0.022, 0.012], nar, seg=6)
    m.aleta([(-0.03, 0, 0.16), (-0.08, 0, 0.0), (-0.08, 0, -0.12)], [(-0.22, 0, 0.24), (-0.32, 0, 0.04), (-0.22, 0, -0.14)], lambda u, v: mezcla(liso(am, u.shape), liso(cl, u.shape), v), 0.012, 22, 6, radios=8, peso=0.6)
    m.objeto("caballito", (15, 0, 14), ao=0.5, alcance=0.25)


def cangrejo():
    m = Malla()
    rojo, osc, cl = rgb("#f2452b"), rgb("#b3201c"), rgb("#ffd9b0")
    m.esfera((0, 0, 0.36), (0.36, 0.5, 0.23), lambda D: mezcla(mezcla(liso(rojo, D.shape[:-1]), liso(osc, D.shape[:-1]), suave(0.12, 0.35, ruido(D, 4, 2, 2)) * 0.7), liso(cl, D.shape[:-1]), suave(0, -0.5, D[..., 2])), n=22, m=36, brillo=0.6)
    for s in (1, -1):
        m.tubo([(0.24, 0.15 * s, 0.5), (0.3, 0.17 * s, 0.68)], [0.04, 0.035], rojo)
        m.ojo((0.31, 0.17 * s, 0.76), 0.105, (0.85, 0.25 * s, 0.1), "#2a5a3a", rojo, n=11)
        for i in range(3):
            x, d = 0.12 - i * 0.17, 0.12 - i * 0.16
            m.tubo([(x, 0.42 * s, 0.34), (x + d * 0.5, 0.68 * s, 0.5), (x + d, 0.86 * s, 0.3), (x + d * 1.2, 0.95 * s, 0.0)], [0.06, 0.055, 0.045, 0.012], mezcla(liso(rojo, (4,)), liso(osc, (4,)), np.linspace(0, 1, 4)), seg=8, brillo=0.5, peso=[0, 0.5, 0.8, 0.8])
        m.tubo([(0.22, 0.36 * s, 0.36), (0.42, 0.6 * s, 0.42), (0.6, 0.55 * s, 0.46)], [0.075, 0.08, 0.09], rojo, seg=10, brillo=0.5)
        m.esfera((0.7, 0.5 * s, 0.48), (0.17, 0.14, 0.15), rojo, n=14, m=20, brillo=0.6)
        for z, ab in ((0.09, 0.05), (-0.06, -0.05)):
            m.tubo([(0.78, 0.48 * s, 0.48 + z), (0.92, 0.42 * s, 0.5 + z + ab), (1.02, 0.34 * s, 0.49 + z * 0.4)], [0.075, 0.06, 0.012], mezcla(liso(rojo, (3,)), liso(cl, (3,)), np.linspace(0, 1, 3)), seg=8, brillo=0.6)
    a = np.linspace(-0.55, 0.55, 11)
    m.tubo(np.stack([0.355 * np.cos(a), 0.47 * np.sin(a), 0.32 + 0.12 * a * a], 1), 0.013, osc * 0.5, seg=6)
    m.objeto("cangrejo", (18, 0, 14), ao=0.6, alcance=0.4)


def estrella():
    m = Malla()
    c1, c2 = rgb("#ff7f50"), rgb("#ffd9a0")
    q, ph = np.meshgrid(np.linspace(0, 1, 26), np.arange(120) / 120 * TAU, indexing="ij")
    brazo = np.abs((ph * 5 / TAU) % 1 - 0.5) * 2  # 1 en el eje del brazo
    r = q * (0.24 + 0.46 * brazo ** 2.6)
    z = 0.17 * np.sqrt(np.clip(1 - q ** 2.2, 0, 1)) * (0.75 + 0.25 * brazo)
    P = np.stack([r * np.cos(ph), r * np.sin(ph), z + 0.02], -1)
    granos = suave(0.55, 0.9, np.sin(q * 34) * np.cos((brazo - 1) * q * 16))
    P[..., 2] += granos * 0.016 * (q < 0.97)
    m.rejilla(P, mezcla(liso(c1, q.shape), liso(c2, q.shape), granos), 0.35, 0.0, cerrar=True)
    m.objeto("estrella", (21, 0, 14), ao=0.4, alcance=0.2)


def anguila():
    m = Malla()
    cl, osc = rgb("#fff2d6"), rgb("#3a3340")
    k = np.linspace(0, 1, 60)
    z = curva([(0, -0.6), (0.75, 1.0), (0.9, 1.2), (1, 1.2)], k)
    x = curva([(0, 0), (0.6, -0.05), (0.8, 0.0), (0.92, 0.12), (1, 0.27)], k)
    c = mezcla(liso(cl, k.shape), liso(osc, k.shape), suave(0.2, 0.5, np.sin(k * 60)))
    m.tubo(np.stack([x, 0 * k, z], 1), curva([(0, 0.06), (0.85, 0.062), (0.95, 0.075), (1, 0.05)], k), c, seg=12, brillo=0.4, peso=np.clip(z, 0, 1.2) / 1.2)
    for s in (1, -1):
        m.ojo((0.2, 0.05 * s, 1.235), 0.036, (0.5, 0.85 * s, 0.1), "#2a2020", None, n=7)
    for uv in m.uv[1:]:  # los ojos se mueven con la cabeza: mismo peso que la punta
        uv[:, 1] = 1.0
    m.objeto("anguila", (23, 0, 14), ao=0.3, alcance=0.2)


tortuga()
manta()
raya_azul()
tiburon()
delfin()
ballena()
medusa()
pulpo()
caballito()
cangrejo()
estrella()
anguila()
