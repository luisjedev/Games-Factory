"""Sátiro: malla de Tripo (models/tripo/satiro.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.62  # de las medidas de Tripo a metros
criatura("satiro", bipedo(
    K, tronco=[(0, 0.43), (0, 0.55), (0.01, 0.77), (0.04, 0.93)],
    brazo=[(-0.03, 0.14, 0.72), (-0.02, 0.28, 0.715), (0.03, 0.4, 0.71)],
    pierna=[(0, 0.08, 0.43), (0.01, 0.1, 0.24), (-0.04, 0.13, 0.07)]), alto=0.986 * K, rigidos=[(lambda P: P[:, 2] > 0.81 * K, "head")])
