"""Legionario: malla de Tripo (models/tripo/legionario.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.8  # de las medidas de Tripo a metros
criatura("legionario", bipedo(
    K, tronco=[(0.02, 0.4), (0.02, 0.5), (0.02, 0.7), (0.03, 0.92)],
    brazo=[(-0.02, 0.13, 0.64), (-0.01, 0.26, 0.615), (0.03, 0.395, 0.61)],
    pierna=[(0.01, 0.08, 0.38), (0.02, 0.1, 0.21), (-0.03, 0.13, 0.06)]), alto=1 * K, rigidos=[(lambda P: (P[:, 2] > 0.75 * K) | ((P[:, 2] > 0.68 * K) & (abs(P[:, 1]) < 0.07 * K) & (P[:, 0] > 0.05 * K)), "head")])
