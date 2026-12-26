"""Centurión maldito: malla de Tripo (models/tripo/centurion.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.65  # de las medidas de Tripo a metros
criatura("centurion", bipedo(
    K, tronco=[(0.02, 0.45), (0, 0.56), (0.02, 0.79), (0.04, 0.92)],
    brazo=[(-0.03, 0.17, 0.71), (0, 0.29, 0.69), (0.03, 0.385, 0.69)],
    pierna=[(0, 0.07, 0.43), (0.02, 0.09, 0.24), (-0.02, 0.115, 0.07)]), alto=1 * K, rigidos=[(lambda P: (P[:, 2] > 0.85 * K) | ((P[:, 2] > 0.77 * K) & (abs(P[:, 1]) < 0.055 * K) & (P[:, 0] > 0.02 * K)), "head")])
