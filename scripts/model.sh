#!/bin/sh
# Ejecuta un script de modelado en Blender y exporta el GLB. Uso: pnpm model games/<juego>/models/<nombre>.py
set -eu
cd "$(dirname "$0")/.."
blender="${BLENDER:-$(command -v blender || echo /Applications/Blender.app/Contents/MacOS/Blender)}"
[ -x "$blender" ] || { echo "No encuentro Blender. Instálalo o define BLENDER=/ruta" >&2; exit 1; }
[ -f "${1:-}" ] || { echo "Uso: pnpm model games/<juego>/models/<nombre>.py" >&2; exit 1; }
"$blender" -b --factory-startup --python-exit-code 1 --python scripts/model.py -- "$1"
