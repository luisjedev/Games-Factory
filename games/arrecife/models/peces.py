"""Peces del arrecife. El protagonista es `heroe`; `payaso` es el mismo pez con menos detalle."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _malla import Malla, cuerpo, mezcla, rgb, ruido, suave, unit

NEGRO, BLANCO = rgb("#0d0d14"), rgb("#fff8ec")


def liso(c, forma):
    return np.broadcast_to(c, (*forma, 3)).copy()


def banda(d, ancho, borde):
    """1 dentro de la franja; el segundo valor incluye su ribete."""
    f = max(borde * 0.35, 0.006)
    return 1 - suave(ancho - f, ancho + f, np.abs(d)), 1 - suave(ancho + borde - f, ancho + borde + f, np.abs(d))


def borde_aleta(color, borde="#0d0d14", desde=0.78, raiz=None):
    c, b = rgb(color), rgb(borde)
    r = rgb(raiz) if raiz else c * 0.85
    def f(u, v):
        return mezcla(mezcla(liso(r, u.shape), liso(c, u.shape), suave(0, 0.5, v)), liso(b, u.shape), suave(desde, desde + 0.08, v))
    return f


def ojos(m, sup, t, ang, r, iris, parpado, mira=(0.5, 0.86, 0.06), hundido=0.35, n=12):
    for lado in (1, -1):
        p = sup(t, ang)
        centro = np.array([p[0], (p[1] - r * hundido) * lado, p[2]])
        m.ojo(centro, r, (mira[0], mira[1] * lado, mira[2]), iris, parpado, n=n)


def pectorales(m, sup, t, ang, largo, alto, col, radios=7, nu=16, nv=6, abre=0.75, cae=0.25, grosor=0.012):
    for lado in (1, -1):
        p = sup(t, ang) * [1, lado * 0.93, 1]
        d = unit([-1, abre * lado, -cae])
        arriba = np.array([0, 0.25 * lado, 1.0])
        base = [p + arriba * alto * k for k in (0.28, 0.1, -0.1, -0.28)]
        punta = [p + arriba * alto * a + d * largo * b for a, b in ((0.55, 0.5), (0.62, 0.95), (0.1, 1.12), (-0.55, 0.9), (-0.6, 0.35))]
        m.aleta(base, punta, col, grosor=grosor, nu=nu, nv=nv, radios=radios, peso=1.0)


def sonrisa(m, sup, t, ang, color, r=0.006, seg=6, n=17):
    """Boca: un surco que rodea el morro y sube en las comisuras."""
    a = np.linspace(-1, 1, n)
    m.tubo(sup(t * (0.35 + 0.65 * np.abs(a) ** 1.5), math.pi - ang * a) + [0.001, 0, 0], r * (1.05 - 0.6 * a * a), color, seg=seg, brillo=0.5)


def payaso(nombre, d, lugar):
    m = Malla()
    naranja, claro, oscuro = rgb("#ff5a0a"), rgb("#ff9a35"), rgb("#e03c02")
    def pinta(t, z, P):
        c = mezcla(liso(naranja, t.shape), liso(claro, t.shape), suave(0.1, -0.9, z) * 0.85)
        c = mezcla(c, liso(oscuro, t.shape), suave(0.55, 1, z) * 0.6)
        c = mezcla(c, liso(claro, t.shape), suave(0.13, 0.0, t) * 0.6)  # morro más claro
        for centro, ancho, curvatura in ((0.345, 0.040, 0.03), (0.645, 0.055, -0.075), (0.955, 0.028, 0)):
            blanco, ribete = banda(t - centro - curvatura * (1 - z * z) + 0.02 * z, ancho * (1 + 0.25 * (1 - z * z)), 0.017)
            c = mezcla(mezcla(c, liso(NEGRO, t.shape), ribete), liso(BLANCO, t.shape), blanco)
        return c
    sup = cuerpo(m, [(0, 0.0), (0.05, 0.095), (0.16, 0.185), (0.34, 0.262), (0.52, 0.275), (0.78, 0.175), (1, 0.082)],
                 [(0, -0.03), (0.05, -0.115), (0.16, -0.185), (0.34, -0.245), (0.55, -0.25), (0.8, -0.155), (1, -0.078)],
                 [(0, 0.0), (0.05, 0.085), (0.16, 0.148), (0.34, 0.178), (0.55, 0.158), (0.8, 0.085), (1, 0.03)],
                 pinta, anillos=int(120 * d) + 40, seg=int(40 * d) + 24, brillo=0.55)
    n = int(16 * d) + 8
    ojos(m, sup, 0.15, 1.08, 0.085, "#c4631a", naranja * 0.92, mira=(0.74, 0.66, 0.08), hundido=0.42, n=n)
    sonrisa(m, sup, 0.075, 1.25, rgb("#6b1505"), r=0.0085, n=int(20 * d) + 9)
    nu, nv = int(44 * d) + 18, int(10 * d) + 6
    aleta = borde_aleta("#ff6d14", desde=0.80, raiz="#ff5a0a")
    # Dorsal en dos lóbulos, anal, pélvicas, pectorales y cola.
    m.aleta([sup(t, 0) - [0, 0, 0.02] for t in (0.33, 0.5, 0.65, 0.8, 0.93)],
            [(0.17, 0, 0.31), (0.08, 0, 0.415), (-0.04, 0, 0.385), (-0.13, 0, 0.36), (-0.25, 0, 0.385), (-0.335, 0, 0.27), (-0.33, 0, 0.15)],
            aleta, 0.015, nu, nv, radios=15)
    m.aleta([sup(t, math.pi) + [0, 0, 0.02] for t in (0.66, 0.78, 0.92)],
            [(-0.08, 0, -0.27), (-0.17, 0, -0.38), (-0.29, 0, -0.36), (-0.33, 0, -0.17)], aleta, 0.014, nu, nv, radios=9)
    for lado in (1, -1):
        m.aleta([(0.15, 0.05 * lado, -0.21), (0.10, 0.05 * lado, -0.225), (0.05, 0.05 * lado, -0.225)],
                [(0.10, 0.10 * lado, -0.33), (0.02, 0.13 * lado, -0.40), (-0.06, 0.11 * lado, -0.33)], aleta, 0.012, nu // 2, nv, radios=5, peso=0.35)
    pectorales(m, sup, 0.42, 1.83, 0.24, 0.21, aleta, nu=nu, nv=nv, radios=9)
    m.aleta([(-0.33, 0, 0.075), (-0.345, 0, 0), (-0.33, 0, -0.07)],
            [(-0.45, 0, 0.19), (-0.585, 0, 0.17), (-0.635, 0, 0.06), (-0.635, 0, -0.06), (-0.585, 0, -0.165), (-0.45, 0, -0.18)], aleta, 0.02, nu, nv, radios=11)
    m.objeto(nombre, lugar, ao=0.5, alcance=0.22, lejos=0 if d == 1 else 0.18)


def cola(m, x0, alto, x1, abre, col, horquilla=0.4, nu=20, nv=6, grosor=0.015, radios=9):
    m.aleta([(x0, 0, alto), (x0 - 0.01, 0, 0), (x0, 0, -alto)],
            [(x1 + 0.05, 0, abre), (x1, 0, abre * 0.75), (x1 + horquilla * 0.2, 0, 0.0), (x1, 0, -abre * 0.75), (x1 + 0.05, 0, -abre)], col, grosor, nu, nv, radios=radios)


def lomo(m, sup, ts, alturas, col, signo=1, atras=0.05, **k):
    """Aleta dorsal (signo 1) o anal (-1) que sigue el perfil del cuerpo."""
    ang = 0 if signo > 0 else math.pi
    base = [sup(t, ang) - [0, 0, 0.02 * signo] for t in ts]
    m.aleta(base, [b + np.array([-atras * (0.3 + i / len(ts)), 0, signo * h]) for i, (b, h) in enumerate(zip(base, alturas))], col, k.pop("grosor", 0.012), k.pop("nu", 26), k.pop("nv", 6), radios=k.pop("radios", 11), **k)


def disco(alto, ancho=0.09, morro=0.0, cola_=0.05):
    """Perfil alto y plano de cirujanos, mariposas e ídolos."""
    return ([(0, morro), (0.06, morro + 0.045), (0.2, alto * 0.62), (0.42, alto), (0.65, alto * 0.88), (0.88, alto * 0.35), (1, cola_)],
            [(0, morro - 0.02), (0.06, morro - 0.06), (0.2, -alto * 0.62), (0.42, -alto * 0.97), (0.65, -alto * 0.85), (0.88, -alto * 0.33), (1, -cola_)],
            [(0, 0.0), (0.06, 0.035), (0.2, ancho * 0.85), (0.4, ancho), (0.7, ancho * 0.65), (1, 0.018)])


def cirujano(lugar):
    m = Malla()
    azul, tinta, sol = rgb("#1457f0"), rgb("#070b2e"), rgb("#ffd21a")
    def pinta(t, z, P):
        c = mezcla(liso(azul, t.shape), liso(rgb("#3d8bff"), t.shape), suave(0, -1, z) * 0.6)
        x, y = t, P[..., 2]
        # Mancha negra en forma de paleta: lomo y cola, con un hueco azul.
        d = np.hypot((x - 0.58) / 0.34, (y - 0.06) / 0.15)
        hueco = np.hypot((x - 0.60) / 0.15, (y - 0.035) / 0.05)
        negro = (1 - suave(0.88, 1.04, d)) * suave(0.7, 1.15, hueco)
        c = mezcla(c, liso(tinta, t.shape), negro)
        return mezcla(c, liso(sol, t.shape), suave(0.93, 0.97, x - 0.08 * np.abs(z)))
    sup = cuerpo(m, *disco(0.235, 0.085), pinta, anillos=96, seg=56)
    ojos(m, sup, 0.13, 1.05, 0.045, "#3b2412", azul * 0.9)
    sonrisa(m, sup, 0.03, 1.3, tinta, r=0.005, n=9)
    al = borde_aleta("#1f66ff", "#070b2e", 0.72)
    lomo(m, sup, (0.2, 0.4, 0.6, 0.8, 0.94), (0.03, 0.07, 0.075, 0.075, 0.05), al)
    lomo(m, sup, (0.42, 0.6, 0.8, 0.94), (0.04, 0.065, 0.07, 0.05), al, -1)
    pectorales(m, sup, 0.33, 1.7, 0.15, 0.12, borde_aleta("#ffd21a", "#1457f0", 0.9), nu=12)
    cola(m, -0.34, 0.045, -0.55, 0.19, lambda u, v: mezcla(liso(sol, u.shape), liso(tinta, u.shape), suave(0.8, 0.9, np.abs(u * 2 - 1))))
    m.objeto("cirujano", lugar, ao=0.45, alcance=0.2)


def amarillo(lugar):
    m = Malla()
    c1, c2 = rgb("#ffd400"), rgb("#fff06a")
    sup = cuerpo(m, *disco(0.25, 0.08, morro=-0.03), lambda t, z, P: mezcla(liso(c1, t.shape), liso(c2, t.shape), suave(0.3, -1, z)), anillos=48, seg=28)
    ojos(m, sup, 0.17, 1.0, 0.043, "#2a1c10", c1 * 0.9)
    sonrisa(m, sup, 0.02, 1.2, rgb("#a86a00"), r=0.005, n=9)
    al = borde_aleta("#ffdf20", "#ffb800", 0.85)
    lomo(m, sup, (0.22, 0.4, 0.6, 0.8, 0.94), (0.05, 0.12, 0.15, 0.15, 0.07), al, atras=0.09)
    lomo(m, sup, (0.42, 0.6, 0.8, 0.94), (0.05, 0.12, 0.13, 0.06), al, -1, atras=0.09)
    pectorales(m, sup, 0.34, 1.7, 0.14, 0.11, al, nu=12)
    cola(m, -0.34, 0.045, -0.52, 0.16, al)
    m.objeto("amarillo", lugar, ao=0.45, alcance=0.2)


def mariposa(lugar):
    m = Malla()
    am = rgb("#ffc91f")
    def pinta(t, z, P):
        c = mezcla(liso(BLANCO, t.shape), liso(am, t.shape), suave(0.42, 0.72, t + 0.16 * z))
        rayas = suave(0.75, 0.95, np.sin((P[..., 0] * 0.9 + P[..., 2] * 0.75) * 78)) * suave(0.24, 0.3, t) * (1 - suave(0.6, 0.7, t))
        c = mezcla(c, liso(rgb("#5a6a86"), t.shape), rayas * 0.8)
        c = mezcla(c, liso(NEGRO, t.shape), banda(t - 0.155 - 0.02 * z, 0.032, 0.004)[0])
        c = mezcla(c, liso(rgb("#fff8ec"), t.shape), 1 - suave(0.86, 1.1, np.hypot((t - 0.8) / 0.075, (P[..., 2] - 0.1) / 0.06)))
        return mezcla(c, liso(NEGRO, t.shape), 1 - suave(0.86, 1.05, np.hypot((t - 0.8) / 0.055, (P[..., 2] - 0.1) / 0.045)))
    arriba, abajo, ancho = disco(0.27, 0.085, morro=-0.02)
    arriba[1], abajo[1] = (0.07, 0.015), (0.07, -0.055)  # hocico fino
    sup = cuerpo(m, arriba, abajo, ancho, pinta, anillos=90, seg=44)
    ojos(m, sup, 0.165, 1.0, 0.04, "#1a1a22", None)
    al = borde_aleta("#ffc91f", "#ff8a00", 0.7)
    lomo(m, sup, (0.25, 0.45, 0.65, 0.85, 0.96), (0.03, 0.055, 0.08, 0.09, 0.04), al)
    lomo(m, sup, (0.5, 0.68, 0.85, 0.96), (0.04, 0.075, 0.09, 0.04), al, -1)
    pectorales(m, sup, 0.34, 1.7, 0.13, 0.10, borde_aleta("#ffe9a0", "#ffe9a0"), nu=12)
    cola(m, -0.34, 0.045, -0.5, 0.13, borde_aleta("#ffc91f", "#fff8ec", 0.7), horquilla=0)
    m.objeto("mariposa", lugar, ao=0.45, alcance=0.2)


def idolo(lugar):
    m = Malla()
    def pinta(t, z, P):
        c = mezcla(liso(BLANCO, t.shape), liso(rgb("#ffd21a"), t.shape), suave(0.45, 0.62, t))
        c = mezcla(c, liso(NEGRO, t.shape), banda(t - 0.27 - 0.05 * z, 0.075, 0.01)[0])
        c = mezcla(c, liso(NEGRO, t.shape), banda(t - 0.80 - 0.02 * z, 0.075, 0.01)[0])
        return mezcla(c, liso(rgb("#ff8a1a"), t.shape), (1 - suave(0.055, 0.075, t)) * suave(0.0, 0.5, z))
    arriba, abajo, ancho = disco(0.28, 0.075, morro=-0.03)
    arriba[1], abajo[1] = (0.08, 0.02), (0.08, -0.07)
    sup = cuerpo(m, arriba, abajo, ancho, pinta, anillos=90, seg=36)
    ojos(m, sup, 0.19, 0.95, 0.04, "#7a3b10", None)
    negra = lambda u, v: mezcla(liso(BLANCO, u.shape), liso(NEGRO, u.shape), suave(0.6, 0.72, u))
    # Dorsal con el filamento largo característico.
    m.aleta([sup(t, 0) - [0, 0, 0.02] for t in (0.32, 0.5, 0.7, 0.92)],
            [(0.06, 0, 0.42), (-0.12, 0, 0.62), (-0.52, 0, 0.74), (-0.30, 0, 0.42), (-0.33, 0, 0.22), (-0.34, 0, 0.10)], negra, 0.012, 34, 8, radios=11)
    lomo(m, sup, (0.45, 0.62, 0.8, 0.95), (0.05, 0.13, 0.12, 0.04), negra, -1, atras=0.1)
    pectorales(m, sup, 0.34, 1.7, 0.12, 0.10, borde_aleta("#2a2a33", "#0d0d14"), nu=12)
    cola(m, -0.34, 0.045, -0.5, 0.14, borde_aleta("#15151d", "#fff8ec", 0.86))
    m.objeto("idolo", lugar, ao=0.45, alcance=0.2)


def loro(lugar):
    m = Malla()
    a, b, rosa = rgb("#12b9b0"), rgb("#2f7df0"), rgb("#ff6fa5")
    def pinta(t, z, P):
        escama = 0.5 + 0.5 * np.sin(P[..., 0] * 95 + np.round(np.sin(P[..., 2] * 60)) * 1.5) * np.sin(P[..., 2] * 60)
        c = mezcla(liso(a, t.shape), liso(b, t.shape), suave(-0.3, 0.9, z))
        c = mezcla(c, liso(rosa, t.shape), escama * suave(0.25, 0.4, t) * 0.55)
        c = mezcla(c, liso(rgb("#c9f25c"), t.shape), suave(-0.35, -0.95, z) * 0.8)
        c = mezcla(c, liso(rosa, t.shape), banda(z + 0.15 - 1.6 * (t - 0.1), 0.1, 0.02)[0] * (1 - suave(0.2, 0.25, t)))
        return mezcla(c, liso(rgb("#fff3d0"), t.shape), 1 - suave(0.02, 0.032, t))
    sup = cuerpo(m, [(0, -0.015), (0.05, 0.10), (0.18, 0.165), (0.42, 0.195), (0.7, 0.15), (0.9, 0.085), (1, 0.075)],
                 [(0, -0.015), (0.05, -0.10), (0.18, -0.15), (0.45, -0.18), (0.7, -0.14), (0.9, -0.08), (1, -0.07)],
                 [(0, 0.0), (0.05, 0.07), (0.2, 0.105), (0.45, 0.115), (0.8, 0.06), (1, 0.025)], pinta, anillos=84, seg=40)
    ojos(m, sup, 0.17, 0.95, 0.042, "#ff8a3a", a * 0.9)
    sonrisa(m, sup, 0.03, 1.4, rgb("#0b4c58"), r=0.007, n=11)
    al = borde_aleta("#ff7fb0", "#2f7df0", 0.72, raiz="#12b9b0")
    lomo(m, sup, (0.24, 0.4, 0.6, 0.8, 0.94), (0.05, 0.075, 0.075, 0.075, 0.05), al)
    lomo(m, sup, (0.58, 0.76, 0.94), (0.05, 0.07, 0.05), al, -1)
    pectorales(m, sup, 0.32, 1.6, 0.19, 0.15, al, nu=14)
    cola(m, -0.34, 0.07, -0.55, 0.17, al, horquilla=0.25)
    m.objeto("loro", lugar, ao=0.45, alcance=0.2)


def pequeno(nombre, lugar, lomo_c, medio, vientre, aletas, borde, horquilla=0.5):
    """Pez de cardumen: pocos triángulos porque hay cientos."""
    m = Malla()
    l, md, v = rgb(lomo_c), rgb(medio), rgb(vientre)
    sup = cuerpo(m, [(0, 0.0), (0.06, 0.06), (0.22, 0.125), (0.42, 0.15), (0.72, 0.095), (1, 0.04)],
                 [(0, -0.02), (0.06, -0.07), (0.22, -0.12), (0.45, -0.145), (0.72, -0.09), (1, -0.038)],
                 [(0, 0.0), (0.06, 0.04), (0.22, 0.075), (0.45, 0.08), (0.8, 0.04), (1, 0.015)],
                 lambda t, z, P: mezcla(mezcla(liso(md, t.shape), liso(l, t.shape), suave(0.15, 0.8, z)), liso(v, t.shape), suave(-0.1, -0.8, z)),
                 anillos=22, seg=14, brillo=0.7)
    ojos(m, sup, 0.16, 1.1, 0.045, "#1a1a22", None, n=6)
    al = borde_aleta(aletas, borde, 0.75)
    lomo(m, sup, (0.28, 0.5, 0.72, 0.92), (0.06, 0.10, 0.09, 0.05), al, nu=12, nv=4, radios=0, atras=0.08)
    lomo(m, sup, (0.55, 0.72, 0.92), (0.05, 0.08, 0.04), al, -1, nu=9, nv=4, radios=0, atras=0.07)
    pectorales(m, sup, 0.32, 1.7, 0.13, 0.09, al, nu=6, nv=3, radios=0)
    cola(m, -0.34, 0.035, -0.58, 0.19, al, horquilla=horquilla, nu=13, nv=4, radios=0)
    m.objeto(nombre, lugar, ao=0.35, alcance=0.2, lejos=0.35)


def globo(lugar):
    m = Malla()
    am, cre = rgb("#f2b632"), rgb("#fff3d8")
    def pinta(t, z, P):
        c = mezcla(liso(am, t.shape), liso(cre, t.shape), suave(0.15, -0.35, z))
        manchas = suave(0.08, 0.22, ruido(P, 9, 1, 3)) * suave(-0.1, 0.3, z)
        return mezcla(c, liso(rgb("#8a4d17"), t.shape), manchas * 0.75)
    sup = cuerpo(m, [(0, 0.02), (0.05, 0.10), (0.2, 0.25), (0.45, 0.31), (0.72, 0.2), (0.9, 0.08), (1, 0.05)],
                 [(0, -0.05), (0.05, -0.12), (0.2, -0.27), (0.45, -0.34), (0.72, -0.21), (0.9, -0.08), (1, -0.045)],
                 [(0, 0.0), (0.05, 0.10), (0.2, 0.25), (0.45, 0.29), (0.72, 0.18), (0.9, 0.06), (1, 0.025)], pinta, anillos=54, seg=36)
    ojos(m, sup, 0.16, 0.98, 0.085, "#2fa88f", am * 0.9, mira=(0.68, 0.72, 0.05))
    sonrisa(m, sup, 0.022, 1.3, rgb("#7a3a16"), r=0.013, n=11)
    k = np.arange(150) + 0.5  # púas repartidas por espiral áurea
    for t, a in zip(0.2 + 0.6 * k / 150, k * 2.399963):
        p, c = sup(t, a), np.array([0.05, 0, -0.01])
        d = unit(unit(p - c) + [-0.35, 0, 0])
        m.tubo([p - d * 0.01, p + d * 0.045], [0.009, 0.001], cre, seg=4, redondo=False)
    al = borde_aleta("#ffd05a", "#ffb01f", 0.8)
    lomo(m, sup, (0.74, 0.84, 0.92), (0.07, 0.11, 0.07), al, atras=0.08, nu=14, radios=6)
    lomo(m, sup, (0.76, 0.85, 0.92), (0.06, 0.09, 0.06), al, -1, atras=0.08, nu=14, radios=6)
    pectorales(m, sup, 0.42, 1.55, 0.17, 0.17, al, nu=16)
    cola(m, -0.34, 0.045, -0.53, 0.11, al, horquilla=-0.1)
    m.objeto("globo", lugar, ao=0.4, alcance=0.2)


def leon(lugar):
    m = Malla()
    rojo, crema = rgb("#b3261e"), rgb("#ffe9d2")
    def pinta(t, z, P):
        s = np.sin(t * 62 + 1.4 * np.sin(z * 3))
        return mezcla(liso(crema, t.shape), liso(rojo, t.shape), suave(-0.25, 0.1, s))
    sup = cuerpo(m, [(0, 0.0), (0.06, 0.07), (0.2, 0.14), (0.4, 0.165), (0.7, 0.11), (1, 0.05)],
                 [(0, -0.03), (0.06, -0.09), (0.2, -0.13), (0.45, -0.145), (0.7, -0.09), (1, -0.045)],
                 [(0, 0.0), (0.06, 0.06), (0.2, 0.10), (0.45, 0.10), (0.8, 0.05), (1, 0.02)], pinta, anillos=100, seg=32)
    ojos(m, sup, 0.16, 0.9, 0.045, "#d9a12a", rojo)
    sonrisa(m, sup, 0.05, 1.3, rgb("#4a0d0a"), r=0.007, n=11)
    rayas = lambda u, v: mezcla(liso(crema, u.shape), liso(rojo, u.shape), suave(-0.1, 0.25, np.sin(v * 24)))
    for i in range(11):  # espinas dorsales con membrana
        t = 0.2 + i * 0.05
        p = sup(t, 0) - [0, 0, 0.02]
        h = 0.32 * math.sin(math.pi * (0.18 + 0.72 * i / 10)) + 0.05
        q = [p + np.array([-0.35 * h * s * s - 0.05 * s, 0, h * s]) for s in np.linspace(0, 1, 12)]
        s = np.linspace(0, 1, 12)
        m.tubo(q, 0.009 - 0.006 * s, mezcla(liso(crema, (12,)), liso(rojo, (12,)), suave(-0.1, 0.25, np.sin(s * 24))), seg=5)
        m.aleta([p + [0.004, 0, 0], p + [-0.012, 0, 0], p + [-0.03, 0, 0]], [q[5], q[7] - [0.02, 0, 0], q[4] - [0.06, 0, 0]], rayas, 0.004, 5, 8)
    for lado in (1, -1):  # abanico de pectorales
        for i in range(9):
            a = -0.9 + i * 0.27
            p = sup(0.3, 1.6) * [1, lado, 1]
            d = unit([-0.55 - 0.25 * math.cos(a), 0.75 * lado, math.sin(a)])
            m.aleta([p + [0.01, 0, 0.012], p, p - [0.01, 0, 0.012]],
                    [p + d * 0.30 + [0.02, 0, 0.035], p + d * 0.42, p + d * 0.30 - [0.02, 0, 0.035]], rayas, 0.005, 5, 14, peso=0.8, comba=(-0.08, 0, 0))
    lomo(m, sup, (0.68, 0.8, 0.93), (0.09, 0.14, 0.07), rayas, atras=0.09, nv=14)
    lomo(m, sup, (0.66, 0.8, 0.93), (0.09, 0.14, 0.07), rayas, -1, atras=0.09, nv=14)
    cola(m, -0.34, 0.045, -0.58, 0.15, rayas, horquilla=-0.15, nv=16)
    m.objeto("leon", lugar, ao=0.4, alcance=0.2)


payaso("heroe", 1.0, (0, 0, 0))
payaso("payaso", 0.12, (1.5, 0, 0))
cirujano((3, 0, 0))
amarillo((4.5, 0, 0))
mariposa((0, 0, -1.4))
idolo((1.5, 0, -1.4))
loro((3, 0, -1.4))
globo((4.5, 0, -1.4))
leon((0, 0, -2.8))
pequeno("anthias", (1.5, 0, -2.8), "#ff5a7a", "#ff8a4a", "#ffc07a", "#c05cff", "#ff5fb0")
pequeno("cromis", (3, 0, -2.8), "#12a6c9", "#3fe0c5", "#d8fff0", "#7ff0dc", "#2ac0d0")
pequeno("sardina", (4.5, 0, -2.8), "#2f5f9a", "#c9dcee", "#f4faff", "#a9c4dc", "#6d93b8")
