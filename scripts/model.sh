#!/bin/sh
# Ejecuta un script de modelado en Blender y exporta el GLB.
# Uso: pnpm model games/<juego>/models/<nombre>.py [pieza,pieza | todas]
set -eu
cd "$(dirname "$0")/.."
blender="${BLENDER:-$(command -v blender || echo /Applications/Blender.app/Contents/MacOS/Blender)}"
[ -x "$blender" ] || { echo "No encuentro Blender. Instálalo o define BLENDER=/ruta" >&2; exit 1; }
[ -f "${1:-}" ] || { echo "Uso: pnpm model games/<juego>/models/<nombre>.py [pieza,pieza | todas]" >&2; exit 1; }
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
# Blender escribe decenas de líneas por ejecución: solo se muestra lo útil.
status=0
PYTHONDONTWRITEBYTECODE=1 "$blender" -b --factory-startup --python-exit-code 1 --python scripts/model.py -- "$@" >"$log" 2>&1 || status=$?
grep -vE '^[0-9:.]+ +[a-z]|^[0-9:]+ \| INFO|^INFO |^Blender |^$' "$log" | tail -n 60 || true
exit "$status"
