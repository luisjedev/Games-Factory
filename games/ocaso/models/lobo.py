"""Lobo: malla de Tripo (models/tripo/lobo.glb) atada al esqueleto de cuatro patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import criatura, cuadrupedo

K = 1.9  # de las medidas de Tripo (1 de largo) a metros
criatura("lobo", cuadrupedo(
    K, lomo=[(-0.151, 0.44), (0.03, 0.455), (0.227, 0.5)], cuello=(0.242, 0.507), cabeza=(0.356, 0.56), morro=(0.485, 0.115, 0.485), quijada=[(0.416, 0.07, 0.462), (0.462, 0.1, 0.424)],
    cola=[(-0.22, 0.5), (-0.333, 0.364), (-0.47, 0.182)],
    patas={"FL": [(0.212, 0.08, 0.36), (0.19, 0.08, 0.25), (0.23, 0.08, 0.04)], "FR": [(0.212, -0.08, 0.36), (0.19, -0.08, 0.25), (0.23, -0.08, 0.04)],
           "BL": [(-0.17, 0.08, 0.4), (-0.12, 0.09, 0.29), (-0.245, 0.09, 0.19)], "BR": [(-0.15, -0.08, 0.4), (-0.09, -0.09, 0.29), (-0.2, -0.09, 0.19)]}), largo=K)
