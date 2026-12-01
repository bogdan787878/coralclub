#!/bin/sh
# Выкладка шлюза чек-аута в Яндекс Cloud Functions (Россия). Нужен yc (`yc init` выполнен: облако, каталог).
#   sh deploy-yandex.sh
# Функция coral-checkout, Node.js 22, 128 МБ, публичный вызов. Секрет шифрования сессий — ~/.coralclub-gateway-key
# (создаётся при первом запуске, в репозиторий и на экран не попадает). Ключ Google Places — из GOOGLE_PLACES_KEY или
# NEXT_PUBLIC_GOOGLE_PLACES_KEY в apps/shop/.env.local (если есть).
set -e
cd "$(dirname "$0")"
NAME=coral-checkout
KEY_FILE="$HOME/.coralclub-gateway-key"
if [ ! -s "$KEY_FILE" ]; then
  node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" > "$KEY_FILE"
  chmod 600 "$KEY_FILE"
  echo "секрет сессий создан: $KEY_FILE"
fi
PLACES="${GOOGLE_PLACES_KEY:-}"
if [ -z "$PLACES" ] && [ -f ../../apps/shop/.env.local ]; then
  PLACES=$(grep -E '^NEXT_PUBLIC_GOOGLE_PLACES_KEY=' ../../apps/shop/.env.local | head -1 | cut -d= -f2- | tr -d '"' || true)
fi
# адреса через «;»: запятая в --environment разделяет сами переменные
ORIGINS="https://coralclub.pro;https://www.coralclub.pro;http://localhost:3100;http://localhost:3400"

TMP_ERR=$(mktemp)
trap 'rm -f "$TMP_ERR"' EXIT
node build-yandex.mjs
yc serverless function get --name "$NAME" >/dev/null 2>&1 || yc serverless function create --name "$NAME" --description "Шлюз чек-аута магазина coralclub.pro" >/dev/null
yc serverless function version create \
  --function-name "$NAME" \
  --runtime nodejs22 \
  --entrypoint index.handler \
  --memory 128m \
  --execution-timeout 60s \
  --source-path dist/yandex.zip \
  --environment "ALLOWED_ORIGINS=$ORIGINS" \
  --environment "CC4_BASE=https://api.coral.club" \
  --environment "SESSION_KEY=$(cat "$KEY_FILE")" \
  --environment "GOOGLE_PLACES_KEY=$PLACES" >/dev/null 2>"$TMP_ERR" || { echo "yc не создал версию функции:"; sed -E 's/(SESSION_KEY|GOOGLE_PLACES_KEY)=[^ ",]+/\1=•••/g' "$TMP_ERR"; exit 1; }
yc serverless function allow-unauthenticated-invoke "$NAME" >/dev/null
ID=$(yc serverless function get --name "$NAME" --format json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).id))")
echo "готово: https://functions.yandexcloud.net/$ID"
