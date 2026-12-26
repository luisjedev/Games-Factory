"""Jabalí: malla de Tripo (models/tripo/jabali.glb) atada al esqueleto de cuatro patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import criatura, cuadrupedo

K = 1.7  # de las medidas de Tripo a metros
criatura("jabali", cuadrupedo(
    K, lomo=[(-0.26, 0.38), (-0.03, 0.39), (0.14, 0.41)], cuello=(0.17, 0.42), cabeza=(0.3, 0.42), morro=(0.48, 0.06, 0.34), quijada=[(0.36, 0.03, 0.33), (0.45, 0.06, 0.31)],
    cola=[(-0.36, 0.44), (-0.44, 0.38), (-0.48, 0.22)],
    patas={"FL": [(0.14, 0.07, 0.3), (0.115, 0.07, 0.18), (0.145, 0.072, 0.05)], "FR": [(0.15, -0.075, 0.3), (0.13, -0.075, 0.18), (0.165, -0.08, 0.05)],
           "BL": [(-0.27, 0.08, 0.32), (-0.24, 0.09, 0.2), (-0.32, 0.095, 0.12)], "BR": [(-0.22, -0.055, 0.32), (-0.19, -0.055, 0.2), (-0.275, -0.055, 0.12)]}), largo=K)
