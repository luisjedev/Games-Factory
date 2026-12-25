"""Corales, plantas y rocas. Los corales van en tonos claros: el juego los tiñe por instancia.
Origen en la base; metros."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _malla import TAU, Malla, curva, mezcla, rgb, ruido, suave, unit

azar = np.random.default_rng(7)
CLARO, HONDO, PUNTA = rgb("#f4e6e0"), rgb("#a58a94"), rgb("#ffffff")


def liso(c, forma):
    return np.broadcast_to(c, (*forma, 3)).copy()


def cerebro(lugar):
    m = Malla()
    def surcos(D):
        d = D * 6 + 1.6 * np.stack([ruido(D, 1.7, 2, k) for k in (0, 9, 21)], -1)
        return np.sin(d[..., 0] * 2.1 + np.sin(d[..., 1] * 2.3) * 1.4) * np.cos(d[..., 2] * 2.0 + np.sin(d[..., 0] * 1.7))
    m.esfera((0, 0, 0.25), (1.0, 0.95, 0.8), lambda D: mezcla(liso(HONDO, D.shape[:-1]), liso(CLARO, D.shape[:-1]), suave(-0.12, 0.2, np.abs(surcos(D)) - 0.12)),
             n=48, m=76, brillo=0.3, corte=2.1, deforma=lambda D: 1 + 0.05 * suave(0.0, 0.35, np.abs(surcos(D))) + 0.12 * ruido(D, 1.2, 1))
    m.objeto("cerebro", lugar, ao=0.7, alcance=0.25)


def ramas(m, p, d, largo, radio, nivel, max_nivel, abre, seg, plano=False, hijos=(2, 3), sube=0.25):
    k = 3 if plano else 5
    q, pts = np.array(p, float), [np.array(p, float)]
    for _ in range(k):
        giro = azar.normal(0, 0.12, 3)
        if plano:
            giro[0] *= 0.25
        d = unit(d + giro + [0, 0, sube * 0.2])
        q = q + d * largo / k
        pts.append(q)
    fin = nivel == max_nivel
    r = np.linspace(radio, radio * (0.62 if fin else 0.8), k + 1)
    c0, c1 = nivel / (max_nivel + 1), (nivel + 1) / (max_nivel + 1)
    t = np.linspace(c0, c1, k + 1)
    col = mezcla(mezcla(liso(HONDO, t.shape), liso(CLARO, t.shape), suave(0, 0.5, t)), liso(PUNTA * 1.1, t.shape), suave(0.86, 1, t))
    m.tubo(pts, r, col, seg=seg, brillo=0.25, peso=t * 0.25 if plano else 0.0)
    if fin:
        return
    n = azar.integers(hijos[0], hijos[1] + 1)
    fase = azar.uniform(0, TAU)
    for i in range(n):
        if plano:
            lado = np.array([0, (i / (n - 1) - 0.5) * 2 * abre, 0])
        else:
            a = fase + i / n * TAU
            lado = np.array([math.cos(a), math.sin(a), 0]) * abre
        ramas(m, pts[-1 - (i % 2 if not plano else 0)], unit(d + lado + [0, 0, sube]), largo * azar.uniform(0.68, 0.9), radio * 0.78, nivel + 1, max_nivel, abre, seg, plano, hijos, sube)


def cuerno(lugar):
    m = Malla()
    for i in range(5):
        a = i / 5 * TAU
        ramas(m, (0.12 * math.cos(a), 0.12 * math.sin(a), -0.1), unit([math.cos(a) * 0.8, math.sin(a) * 0.8, 1]), 0.55, 0.075, 0, 2, 0.75, 7)
    m.objeto("cuerno", lugar, ao=0.6, alcance=0.4)


def abanico(lugar):
    m = Malla()
    ramas(m, (0, 0, -0.1), np.array([0, 0, 1.0]), 0.45, 0.06, 0, 6, 0.62, 4, plano=True, hijos=(2, 3), sube=0.22)
    m.objeto("abanico", lugar, ao=0.25, alcance=0.2)


def mesa(lugar):
    m = Malla()
    m.tubo([(0, 0, -0.2), (0, 0, 0.25), (0.02, 0, 0.55), (0.03, 0, 0.68)], [0.34, 0.2, 0.24, 0.36], HONDO, seg=18, redondo=False)
    for z, R, dx in ((0.78, 1.35, 0.0), (0.5, 0.8, -0.55)):
        q, ph = np.meshgrid(np.concatenate([np.linspace(0, 1, 22), np.linspace(0.97, 0.1, 9)]), np.arange(90) / 90 * TAU, indexing="ij")
        cara = np.arange(31)[:, None] < 22
        r = q * R * (1 + 0.10 * np.sin(ph * 3 + z * 9) + 0.05 * np.sin(ph * 7))
        P = np.stack([dx + r * np.cos(ph), r * np.sin(ph), z + 0.16 * q ** 2 - np.where(cara, 0, 0.09 + 0.12 * (1 - q))], -1)
        granos = np.clip(ruido(P * [1, 1, 0], 9, 1, 3), 0, 1)
        P[..., 2] += np.where(cara, granos * 0.07, 0)
        c = mezcla(liso(HONDO, q.shape), liso(CLARO, q.shape), suave(0.0, 0.35, granos + 0.3 * q))
        c = mezcla(c, liso(PUNTA * 1.1, q.shape), suave(0.9, 0.99, q) * cara)
        m.rejilla(P, np.where(cara[..., None], c, HONDO * 0.7), 0.2, 0.0, cerrar=True)
    m.objeto("mesa", lugar, ao=0.6, alcance=0.4)


def esponja(lugar):
    m = Malla()
    for i in range(7):
        a, d = i * 2.4, 0.0 if i == 0 else 0.34
        h = 1.7 - 0.17 * i
        k = np.linspace(0, 1, 16)
        inc = np.array([math.cos(a), math.sin(a), 0]) * d
        eje = np.stack([inc[0] * (1 + 0.6 * k), inc[1] * (1 + 0.6 * k), -0.1 + h * k], 1)
        R = 0.2 * curva([(0, 0.7), (0.4, 0.95), (0.85, 1.12), (1, 1.15)], k) * (1 + 0.04 * np.sin(k * 30 + i))
        ph = np.arange(22) / 22 * TAU
        circ = np.stack([np.cos(ph), np.sin(ph), 0 * ph], 1)
        fuera = eje[:, None] + circ * R[:, None, None] * (1 + 0.05 * np.cos(ph * 9))[None, :, None]
        labio = eje[-1:, None] + circ * R[-1] * 0.9 + [0, 0, 0.05]
        dentro = eje[::-1][:10, None] + circ * (R[::-1][:10] * 0.72)[:, None, None]
        P = np.concatenate([fuera, labio, dentro, dentro[-1:].mean(1, keepdims=True).repeat(22, 1)])
        c = np.concatenate([mezcla(liso(HONDO, (16,)), liso(CLARO, (16,)), suave(0, 0.8, k)), PUNTA[None], mezcla(liso(HONDO, (10,)), liso(HONDO * 0.12, (10,)), np.linspace(0, 1, 10)), HONDO[None] * 0.1])
        m.rejilla(P, c[:, None], 0.2, 0.0, cerrar=True)
    m.objeto("esponja", lugar, ao=0.6, alcance=0.5)


def dedos(lugar):
    m = Malla()
    for i in range(24):
        a, d = i * 2.39996, 0.13 * math.sqrt(i)
        h = (0.95 - 0.55 * d) * azar.uniform(0.8, 1.15)
        dirx = np.array([math.cos(a), math.sin(a)]) * d
        k = np.linspace(0, 1, 9)
        r = 0.095 * (1 + 0.18 * np.sin(k * 9 + i)) * curva([(0, 0.8), (0.7, 1.1), (1, 0.85)], k)
        m.tubo(np.stack([dirx[0] * (0.75 + 0.6 * k), dirx[1] * (0.75 + 0.6 * k), -0.1 + h * k], 1), r, mezcla(mezcla(liso(HONDO, k.shape), liso(CLARO, k.shape), suave(0, 0.6, k)), liso(PUNTA, k.shape), suave(0.8, 1, k)), seg=10, brillo=0.3)
    m.objeto("dedos", lugar, ao=0.7, alcance=0.4)


def lechuga(lugar):
    m = Malla()
    for i in range(6):
        a0, R, h = i * 1.1, 0.16 + 0.12 * i, 0.72 - 0.07 * i
        a = a0 + np.linspace(0, 4.4, 9)
        base = [(R * 0.35 * math.cos(x), R * 0.35 * math.sin(x), -0.08) for x in a]
        punta = [((R + 0.22) * math.cos(x), (R + 0.22) * math.sin(x), h * (1 + 0.12 * math.sin(x * 5))) for x in a]
        m.aleta(base, punta, lambda u, v: mezcla(mezcla(liso(HONDO, u.shape), liso(CLARO, u.shape), suave(0, 0.7, v)), liso(PUNTA * 1.1, u.shape), suave(0.85, 1, v)),
                0.035, 52, 9, onda=0.07, brillo=0.25)
    m.objeto("lechuga", lugar, ao=0.65, alcance=0.4)


def anemona(lugar):
    m = Malla()
    pie, tent, bulbo = rgb("#b06a9a"), rgb("#c9a27a"), rgb("#f7b8e8")
    m.tubo([(0, 0, -0.2), (0, 0, 0.1), (0, 0, 0.32)], [0.62, 0.56, 0.72], pie, seg=28, redondo=False)
    m.esfera((0, 0, 0.28), (0.74, 0.74, 0.14), tent * 0.7, n=8, m=28)
    for i in range(130):
        a, d = i * 2.39996, 0.72 * math.sqrt((i + 0.5) / 130)
        h = azar.uniform(0.75, 1.0) * (1.0 - 0.15 * d)
        k = np.linspace(0, 1, 8)
        u = np.array([math.cos(a), math.sin(a)])
        fuera = d * (1 + 0.75 * k ** 1.4)
        giro = 0.05 * np.sin(k * 4 + i)
        r = 0.045 * np.array([1, 0.95, 0.9, 0.85, 0.8, 0.95, 1.25, 1.1])
        m.tubo(np.stack([u[0] * fuera - u[1] * giro, u[1] * fuera + u[0] * giro, 0.3 + h * (k - 0.32 * d * k * k)], 1), r,
               mezcla(liso(tent, k.shape), liso(bulbo, k.shape), suave(0.6, 0.85, k)), seg=7, brillo=0.55, peso=k)
    m.objeto("anemona", lugar, ao=0.6, alcance=0.4)


def alga(lugar):
    """Kelp de 1 m: el juego lo escala en altura."""
    m = Malla()
    tallo, hoja, luz = rgb("#6d6a1c"), rgb("#5f7a1c"), rgb("#b3b23a")
    k = np.linspace(0, 1, 40)
    eje = lambda t: np.stack([0.018 * np.sin(t * 9), 0.018 * np.cos(t * 7), t], -1)
    m.tubo(eje(k), 0.0045, tallo, seg=5, peso=k)
    for i in range(64):
        t = 0.05 + 0.94 * i / 64
        a, p = i * 2.4, eje(np.array(t))
        L = 0.10 * (0.75 + 0.5 * azar.random())
        d = np.array([math.cos(a), math.sin(a), 0])
        lado = np.array([-d[1], d[0], 0])
        s = np.linspace(0, 1, 10)
        w = 0.0095 * np.sin(math.pi * np.clip(s * 0.9 + 0.08, 0, 1)) ** 0.7
        linea = p + d * (L * s)[:, None] + np.array([0, 0, 1]) * (L * (0.25 * s - 0.55 * s * s))[:, None]
        onda = 0.004 * np.sin(s * 14 + i)[:, None] * np.array([0, 0, 1])
        P = np.stack([linea + lado * w[:, None] + onda, linea + [0, 0, 0.003], linea - lado * w[:, None] - onda], 1)
        c = mezcla(liso(hoja * azar.uniform(0.8, 1.2), (10, 3)), liso(luz, (10, 3)), (0.25 + 0.6 * s)[:, None] * [0.7, 1, 0.7])
        m.rejilla(P, c, 0.35, np.full((10, 3), t))
        if i % 2:
            m.esfera(p + d * 0.012, (0.0085, 0.0085, 0.0085), luz, n=5, m=6, peso=t)
    m.objeto("alga", lugar, ao=0.0, lejos=0.35)


def hierba(lugar):
    m = Malla()
    for i in range(16):
        a, d = i * 2.4, 0.09 * math.sqrt(i)
        b = np.array([math.cos(a) * d, math.sin(a) * d, -0.05])
        h, lado = azar.uniform(0.7, 1.25), np.array([math.cos(a * 1.7), math.sin(a * 1.7), 0])
        cae = np.array([math.cos(a), math.sin(a), 0]) * azar.uniform(0.1, 0.35)
        s = np.linspace(0, 1, 6)
        w = 0.032 * (1 - s ** 3) + 0.003
        linea = b + np.array([0, 0, 1]) * (h * s)[:, None] + cae * (s * s)[:, None]
        P = np.stack([linea + lado * w[:, None], linea - lado * w[:, None]], 1)
        m.rejilla(P, mezcla(liso(rgb("#1d6b3a"), (6, 2)), liso(rgb("#9fdc5a"), (6, 2)), np.repeat(s[:, None], 2, 1)), 0.35, np.repeat(s[:, None], 2, 1))
    m.objeto("hierba", lugar, ao=0.0, lejos=0)


def piedra(P, D_arriba):
    """Color de roca viva: base violácea con costras de algas coralinas y musgo por arriba."""
    n1, n2 = ruido(P, 0.8, 2, 1), ruido(P, 1.1, 3, 8)
    c = mezcla(liso(rgb("#7a6d8c"), n1.shape), liso(rgb("#b7a48e"), n1.shape), suave(-0.35, 0.4, n1))
    c = mezcla(c, liso(rgb("#c9718f"), n1.shape), suave(0.12, 0.3, n2) * 0.55)
    c = mezcla(c, liso(rgb("#d9a066"), n1.shape), suave(0.22, 0.36, ruido(P, 1.4, 2, 17)) * 0.5)
    c = mezcla(c, liso(rgb("#8db268"), n1.shape), suave(0.25, 0.9, D_arriba + 0.35 * n1) * 0.65)
    return c * (0.86 + 0.28 * suave(-0.4, 0.4, ruido(P, 5, 3, 31)))[..., None]


def roca(nombre, lugar, radios, semilla):
    m = Malla()
    def f(D):
        r = 1 + 0.42 * ruido(D, 0.9, 2, semilla) + 0.16 * (1 - 2 * np.abs(ruido(D, 2.2, 3, semilla + 5)))
        return r + 0.03 * ruido(D, 9, 2, semilla)
    m.esfera((0, 0, 0), radios, lambda D: piedra(D * 1.6 + semilla, D[..., 2]), n=48, m=72, brillo=0.15, corte=2.3, deforma=f)
    m.objeto(nombre, lugar, ao=0.6, alcance=0.6)


def arco(lugar):
    """Arco de 1 m de radio interior aproximado; el juego lo escala."""
    m = Malla()
    s, ph = np.meshgrid(np.linspace(-0.22, math.pi + 0.22, 90), np.arange(48) / 48 * TAU, indexing="ij")
    N = np.stack([np.cos(s) * np.cos(ph), np.sin(ph), np.sin(s) * np.cos(ph)], -1)
    centro = np.stack([1.25 * np.cos(s), 0 * s, 1.25 * np.sin(s)], -1)
    P0 = centro + N * 0.36
    r = 0.36 * (1 + 0.45 * ruido(P0, 1.5, 2, 3) + 0.25 * (1 - 2 * np.abs(ruido(P0, 3, 3, 9))) + 0.35 * np.cos(s) ** 2)
    m.rejilla(centro + N * r[..., None], piedra(P0 * 2.2 + 3, N[..., 2]), 0.15, 0.0, cerrar=True)
    m.objeto("arco", lugar, ao=0.6, alcance=0.5)


def almeja(lugar):
    m = Malla()
    cr, man, az = rgb("#efe3cf"), rgb("#6a2fd0"), rgb("#1fd6d0")
    x, q = np.meshgrid(np.linspace(-1, 1, 72), np.linspace(0, 1, 14), indexing="ij")
    onda = np.cos(x * math.pi * 4.5)
    for s in (1, -1):
        borde = np.sqrt(np.clip(1 - np.abs(x) ** 2.6, 0, 1))
        bulge = np.sin(q * math.pi * 0.62)
        def valva(k):
            return np.stack([x * 0.75 * (0.35 + 0.65 * q ** 0.6), s * (0.02 + (0.34 + 0.09 * onda * q) * bulge * borde ** 0.5) * k, -0.12 + q * (0.62 * borde + 0.05 * onda * borde)], -1)
        P = np.concatenate([valva(1.0), valva(0.84)[:, ::-1]], 1)
        c = mezcla(liso(cr * 0.8, q.shape), liso(cr, q.shape), 0.5 + 0.5 * onda)
        m.rejilla(P, np.concatenate([c, liso(cr, q.shape)], 1), 0.35, 0.0)
        M = np.stack([x * 0.70, s * (0.03 + (0.33 + 0.09 * onda) * q * borde ** 0.5), 0.08 + 0.40 * borde + 0.05 * np.sin(q * math.pi) + 0.03 * onda * q], -1)
        motas = suave(0.45, 0.8, np.sin(x * 38) * np.sin(q * 13 + x * 9))
        m.rejilla(M, mezcla(mezcla(liso(man, q.shape), liso(man * 0.35, q.shape), suave(0.35, 0, q)), liso(az, q.shape), np.maximum(motas, suave(0.86, 0.97, q))), 0.7, q * 0.15)
    m.objeto("almeja", lugar, ao=0.45, alcance=0.3)


def erizo(lugar):
    m = Malla()
    c, p = rgb("#2b1747"), rgb("#8a4fd0")
    m.esfera((0, 0, 0.2), 0.22, c, n=12, m=18, brillo=0.5)
    for i in range(110):
        z = 1 - (i + 0.5) / 110 * 1.55
        a, r = i * 2.39996, math.sqrt(max(0, 1 - z * z))
        d = np.array([r * math.cos(a), r * math.sin(a), z])
        L = 0.5 + 0.12 * math.sin(i * 7.7)
        m.tubo([d * 0.18 + [0, 0, 0.2], d * L * 0.6 + [0, 0, 0.2], d * L + [0, 0, 0.2]], [0.02, 0.013, 0.003], np.stack([c, mezcla(c, p, 0.6), p]), seg=4, redondo=False, brillo=0.6)
    m.objeto("erizo", lugar, ao=0.4, alcance=0.2)


cerebro((0, 0, 0))
cuerno((3, 0, 0))
abanico((6, 0, 0))
mesa((9, 0, 0))
esponja((0, 0, 4))
dedos((3, 0, 4))
lechuga((6, 0, 4))
anemona((9, 0, 4))
alga((0, 0, 8))
hierba((3, 0, 8))
almeja((6, 0, 8))
erizo((9, 0, 8))
roca("roca1", (0, 0, 12), (1.0, 0.9, 0.8), 2.0)
roca("roca2", (3, 0, 12), (0.8, 0.8, 1.3), 11.0)
roca("roca3", (6, 0, 12), (1.15, 0.85, 0.55), 23.0)
arco((10, 0, 12))
