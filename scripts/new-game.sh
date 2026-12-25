#!/bin/sh
# Crea games/<nombre> a partir de template/. Uso: pnpm new mi-juego
set -eu
cd "$(dirname "$0")/.."
name="${1:-}"
if ! printf '%s' "$name" | grep -Eqx '[a-z0-9]+(-[a-z0-9]+)*' || [ "$name" = template ]; then
  echo "Uso: pnpm new mi-juego (minúsculas, números y guiones)" >&2
  exit 1
fi
if [ -e "games/$name" ]; then
  echo "games/$name ya existe" >&2
  exit 1
fi
rsync -a --exclude node_modules --exclude dist --exclude artifacts --exclude test-results template/ "games/$name/"
sed -i.bak "s/\"name\": \"template\"/\"name\": \"$name\"/" "games/$name/package.json"
sed -i.bak "s|<title>.*</title>|<title>$name</title>|" "games/$name/index.html"
rm "games/$name/package.json.bak" "games/$name/index.html.bak"
pnpm install
echo "Listo: pnpm --filter $name dev"
