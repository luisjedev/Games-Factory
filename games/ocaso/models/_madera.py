"""Vigas, tablas y piedra para construcciones y objetos."""
import numpy as np
from malla import TAU, mezcla, rgb, ruido, suave

ROBLE, ROBLE2 = rgb("#a9764a"), rgb("#5a3a24")
VIEJA, VIEJA2 = rgb("#8a6a4c"), rgb("#4a3526")
YESO, YESO2 = rgb("#e6c896"), rgb("#b98d5c")
HIERRO, ORO = rgb("#54504e"), rgb("#d9a648")
CUERDA = rgb("#c2a36c")
lleno = lambda c, P: np.broadcast_to(c, P.shape)


def viga(m, a, b, ancho, alto, claro=ROBLE, oscuro=ROBLE2, arriba=(0, 0, 1), sem=0.0, n=None, forma=0.22, punta=0.0, tosco=0.05):
    """Madera de a hasta b, de sección ancho x alto (medidas enteras). La veta corre a lo largo; `punta` afila el final."""
    a, b = np.array(a, float), np.array(b, float)
    largo = np.linalg.norm(b - a)
    d = (b - a) / largo
    lado = np.cross(arriba, d)
    lado = lado / np.linalg.norm(lado) if np.linalg.norm(lado) > 0.1 else np.cross([1, 0, 0], d) / np.linalg.norm(np.cross([1, 0, 0], d))
    alza = np.cross(d, lado)
    n = n or max(6, int(largo * 9))
    seg = 20
    t, q = np.meshgrid(np.linspace(0, 1, n), (np.arange(seg) + 0.5) / seg * TAU, indexing="ij")
    p = lambda v: np.sign(v) * np.abs(v) ** forma
    u, v = p(np.cos(q)) * ancho / 2, p(np.sin(q)) * alto / 2
    k = 1 - 0.10 * (1 - suave(0, 0.03, t * largo)) - 0.10 * (1 - suave(0, 0.03, (1 - t) * largo))
    if punta:
        k = k * np.clip((1 - t) * largo / punta + 0.04, 0, 1)
    L = np.stack([t * largo * 0.9, u * 7, v * 7], -1) + sem * 3.7
    k = k * (1 + tosco * ruido(L, 1.2, 2, sem))
    P = a + d * (t * largo)[..., None] + lado * (u * k)[..., None] + alza * (v * k)[..., None]
    veta = ruido(L * [0.5, 1.6, 1.6], 1.6, 3, sem + 4)
    C = mezcla(lleno(oscuro, P), lleno(claro, P), suave(-0.45, 0.3, veta))
    C = mezcla(C, lleno(oscuro * 0.45, P), 0.75 * np.exp(-(ruido(L * [0.35, 2, 2], 1.4, 2, sem + 9) / 0.035) ** 2))
    if punta:
        C = mezcla(C, lleno(rgb("#d9b483"), P), suave(punta * 1.05, punta * 0.9, (1 - t) * largo) * 0.8)
    corte = lambda i, c: np.stack([c + (P[i] - c) * f for f in (0.0, 0.55)])
    P = np.concatenate([corte(0, P[0].mean(0)), P, corte(-1, P[-1].mean(0))[::-1]])
    testa = lambda i: np.stack([np.broadcast_to(claro * 1.15, (seg, 3)), np.broadcast_to(claro * 0.8, (seg, 3))])
    C = np.concatenate([testa(0), C, testa(1)[::-1]])
    m.rejilla(P, C, 0.0, 0.0, cerrar=True)


def tronco(m, a, b, r, sem=0.0, corteza=rgb("#6d5742"), corteza2=rgb("#3a2c20"), testa=rgb("#d8b07a")):
    """Leño con corteza y anillos en los cortes."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    lado = np.cross(d, [0.1, 0.2, 1])
    lado /= np.linalg.norm(lado)
    alza = np.cross(d, lado)
    n, seg = 14, 26
    t, q = np.meshgrid(np.linspace(0, 1, n), np.arange(seg) / seg * TAU, indexing="ij")
    D = np.cos(q)[..., None] * lado + np.sin(q)[..., None] * alza
    k = r * (1 + 0.05 * np.cos(q * 3 + sem) + 0.09 * ruido(np.stack([t * 2, np.cos(q) * 3, np.sin(q) * 3], -1), 1.5, 2, sem))
    C0 = a + (b - a) * t[..., None]
    P = C0 + D * k[..., None]
    C = mezcla(lleno(corteza2, P), lleno(corteza, P), suave(-0.3, 0.3, ruido(np.stack([t * 3, np.cos(q) * 4, np.sin(q) * 4], -1), 2, 3, sem)))
    aros = [0.0, 0.18, 0.36, 0.54, 0.72, 0.9]
    tapa = lambda i, c: (np.stack([c + (P[i] - c) * f for f in aros]), np.stack([np.broadcast_to(testa * (1.0 if j % 2 else 0.72), (seg, 3)) for j in range(6)]))
    (p0, c0), (p1, c1) = tapa(0, P[0].mean(0)), tapa(-1, P[-1].mean(0))
    m.rejilla(np.concatenate([p0, P, p1[::-1]]), np.concatenate([c0, C, c1[::-1]]), 0.0, 0.0, cerrar=True)


def canto(m, c, r, sem=0.0, claro=rgb("#b7aa98"), oscuro=rgb("#6f655a"), musgo=0.6, rugoso=0.34, n=22, seg=30, facetas=0.5):
    """Piedra natural: esfera deformada con planos de rotura."""
    r = np.broadcast_to(np.array(r, float), 3)
    rng = np.random.default_rng(int(sem * 10) + 7)
    planos = rng.normal(0, 1, (9, 3))
    planos /= np.linalg.norm(planos, axis=1, keepdims=True)

    def deforma(D):
        k = 1 + rugoso * ruido(D, 0.9, 2, sem) + 0.06 * ruido(D, 4, 2, sem)
        corte = np.min([rng_h / np.maximum(D @ p, 0.25) for p, rng_h in zip(planos, np.linspace(0.74, 0.95, 9))], axis=0)
        return k * (1 - facetas) + np.minimum(k, corte) * facetas

    def pinta(D):
        P = D * r
        col = mezcla(lleno(oscuro, D), lleno(claro, D), suave(-0.35, 0.4, ruido(P, 2.4, 3, sem) + 0.35 * D[..., 2]))
        return mezcla(col, lleno(rgb("#77804a"), D), musgo * suave(0.1, 0.4, ruido(P, 2.6, 3, sem + 11) + 0.3 * D[..., 2] - 0.05))
    m.esfera(c, r, pinta, n=n, m=seg, brillo=0.0, deforma=deforma)
