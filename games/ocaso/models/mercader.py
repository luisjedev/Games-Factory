"""El mercader, de Tripo (models/tripo/mercader.glb)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
from criatura import bipedo, criatura

A = 1.78
criatura("mercader", bipedo(A, [(-0.01, 0.42), (0, 0.52), (0, 0.765), (0, 0.99)], [(0, 0.15, 0.715), (0, 0.272, 0.70), (0.005, 0.385, 0.675)], [(0, 0.075, 0.40), (0.01, 0.1, 0.22), (-0.005, 0.105, 0.05)]), alto=A,
         rigidos=[(lambda P: P[:, 2] > 0.80 * A, "head")])
