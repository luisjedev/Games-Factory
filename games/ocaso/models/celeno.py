"""Celeno, reina de las arpías: malla de Tripo (models/tripo/celeno.glb) atada al esqueleto a dos patas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

K = 1.65  # de las medidas de Tripo a metros
criatura("celeno", bipedo(
    K, tronco=[(0.07, 0.43), (0.08, 0.54), (0.07, 0.72), (0.08, 0.86)],
    brazo=[(0, 0.07, 0.69), (-0.05, 0.25, 0.73), (-0.1, 0.42, 0.62)],
    pierna=[(0.08, 0.04, 0.42), (0.11, 0.05, 0.24), (0.04, 0.055, 0.09)]), alto=0.931 * K, rigidos=[(lambda P: (P[:, 2] > 0.75 * K) & (abs(P[:, 1]) < 0.1 * K), "head")])
