"""Minotauro: malla de Tripo (models/tripo/minotauro.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.9  # de las medidas de Tripo a metros
criatura("minotauro", bipedo(
    K, tronco=[(0.03, 0.38), (0, 0.5), (0.03, 0.7), (0.08, 0.9)],
    brazo=[(-0.03, 0.2, 0.63), (-0.03, 0.33, 0.53), (0.09, 0.385, 0.53)],
    pierna=[(0.03, 0.1, 0.36), (0.1, 0.16, 0.2), (0.04, 0.17, 0.07)]), alto=1 * K, rigidos=[(lambda P: (P[:, 2] > 0.79 * K) | ((P[:, 2] > 0.64 * K) & (abs(P[:, 1]) < 0.1 * K) & (P[:, 0] > 0.11 * K)), "head")])
