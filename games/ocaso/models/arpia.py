"""Arpía: malla de Tripo (models/tripo/arpia.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.65  # de las medidas de Tripo a metros
criatura("arpia", bipedo(
    K, tronco=[(0.02, 0.43), (0.02, 0.54), (0.01, 0.73), (0.02, 0.85)],
    brazo=[(-0.02, 0.07, 0.69), (-0.04, 0.25, 0.73), (-0.06, 0.42, 0.62)],
    pierna=[(0.04, 0.05, 0.42), (0.07, 0.06, 0.27), (-0.04, 0.07, 0.21)]), alto=0.898 * K, rigidos=[(lambda P: (P[:, 2] > 0.76 * K) & (abs(P[:, 1]) < 0.11 * K), "head")])
