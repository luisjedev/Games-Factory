"""Jabalí de Erimanto, jefe de cueva: malla de Tripo (models/tripo/erimanto.glb) atada al esqueleto de cuatro patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import criatura, cuadrupedo

K = 1.7  # de las medidas de Tripo a metros
def centra(P):  # Tripo lo dio algo girado: `giro` lo endereza y esto lo deja sobre su eje
    P[:, 1] += 0.047 * K
    return P


criatura("erimanto", cuadrupedo(
    K, lomo=[(-0.24, 0.36), (-0.02, 0.37), (0.15, 0.4)], cuello=(0.18, 0.41), cabeza=(0.31, 0.4), morro=(0.49, 0, 0.32), quijada=[(0.36, 0, 0.29), (0.45, 0, 0.27)],
    cola=[(-0.33, 0.4), (-0.42, 0.33), (-0.48, 0.2)],
    patas={"FL": [(0.16, 0.1, 0.29), (0.13, 0.1, 0.18), (0.175, 0.115, 0.05)], "FR": [(0.14, -0.11, 0.29), (0.11, -0.11, 0.18), (0.15, -0.12, 0.05)],
           "BL": [(-0.25, 0.09, 0.3), (-0.22, 0.1, 0.19), (-0.3, 0.1, 0.11)], "BR": [(-0.21, -0.07, 0.3), (-0.18, -0.08, 0.19), (-0.27, -0.08, 0.11)]}),
    largo=1.031 * K, giro=10, retoca=centra)
