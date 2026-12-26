"""Ciervo: malla de Tripo (models/tripo/ciervo.glb) atada al esqueleto de cuatro patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import criatura, cuadrupedo

K = 1.75  # de las medidas de Tripo a metros
criatura("ciervo", cuadrupedo(
    K, lomo=[(-0.22, 0.5), (-0.03, 0.5), (0.12, 0.5)], cuello=(0.16, 0.52), cabeza=(0.27, 0.7), morro=(0.34, 0.1, 0.65), quijada=[(0.29, 0.06, 0.655), (0.34, 0.1, 0.63)],
    cola=[(-0.3, 0.56), (-0.35, 0.54), (-0.4, 0.51)],
    patas={"FL": [(0.13, 0.055, 0.44), (0.1, 0.06, 0.24), (0.115, 0.07, 0.05)], "FR": [(0.13, -0.055, 0.44), (0.1, -0.06, 0.24), (0.115, -0.07, 0.05)],
           "BL": [(-0.24, 0.055, 0.45), (-0.2, 0.06, 0.36), (-0.325, 0.06, 0.27)], "BR": [(-0.2, -0.055, 0.45), (-0.14, -0.06, 0.36), (-0.265, -0.06, 0.24)]}),
    alto=K, rigidos=[(lambda P: P[:, 2] > 0.73 * K, "head")])
