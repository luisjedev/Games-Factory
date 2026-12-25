"""Concha de vieira que se recoge. Origen en el centro; de pie, con la bisagra abajo; metros."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _malla import Malla, mezcla, rgb, suave

COSTILLAS = 11
m = Malla()
crema, coral, oro = rgb("#ffd9c2"), rgb("#ff5f7c"), rgb("#ffb93d")

# Abanico en polares desde la bisagra: r = cos(a) dibuja un círculo que pasa por ella.
a, q = np.meshgrid(np.linspace(-math.pi / 2, math.pi / 2, 100), np.linspace(0, 1, 16), indexing="ij")
costilla = np.cos(a * COSTILLAS * 2)
vuelo = np.clip(np.cos(a), 0, 1)
r = 0.8 * vuelo ** 0.75 * q * (1 + 0.035 * costilla * q ** 3)
grosor = 0.17 * vuelo ** 0.6 * np.sin(np.clip(q, 0, 1) ** 0.75 * math.pi) ** 0.8 * (1 + 0.16 * costilla * suave(0.05, 0.4, q))
cara = lambda s: np.stack([r * np.sin(a), s * grosor, r * np.cos(a) - 0.4], -1)

base = np.broadcast_to(crema, (*q.shape, 3))
c = mezcla(base, np.broadcast_to(coral, base.shape), 0.75 * suave(0.95, 0.1, q) + 0.25 * (0.5 + 0.5 * np.sin(q * 26)))
c = mezcla(c, np.broadcast_to(oro, base.shape), suave(0.84, 0.97, q))
c = c * (0.86 + 0.14 * costilla)[..., None]
m.rejilla(np.concatenate([cara(1), cara(-1)[:, ::-1]], 1), np.concatenate([c, c[:, ::-1]], 1), 0.5, cerrar=True)

# Orejas de la bisagra.
m.aleta([(-0.13, 0, -0.43), (0, 0, -0.44), (0.13, 0, -0.43)], [(-0.25, 0, -0.25), (0, 0, -0.22), (0.25, 0, -0.25)], coral, grosor=0.045, brillo=0.7)
m.objeto("concha", ao=0.4, alcance=0.2, lejos=0)
