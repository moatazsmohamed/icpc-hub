#!/usr/bin/env bash
# بيشتغل مرة واحدة أول ما الـ Codespace يتعمل: يركّب الاعتماديات ويجهّز ملفات البيئة.
set -euo pipefail

echo "==> الواجهة"
npm ci

echo "==> الـ API"
(cd server && npm ci)

echo "==> اختبارات الداتابيز (Postgres مؤقت)"
(cd supabase/tests && npm ci)

echo "==> Supabase CLI"
if ! command -v supabase >/dev/null 2>&1; then
  case "$(uname -m)" in
    x86_64) arch=amd64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) echo "معمارية مش مدعومة: $(uname -m)"; exit 1 ;;
  esac
  tmp="$(mktemp -d)"
  curl -fsSL "https://github.com/supabase/cli/releases/latest/download/supabase_linux_${arch}.tar.gz" -o "$tmp/supabase.tar.gz"
  tar -xzf "$tmp/supabase.tar.gz" -C "$tmp" supabase
  sudo install -m 0755 "$tmp/supabase" /usr/local/bin/supabase
  rm -rf "$tmp"
fi
supabase --version

echo "==> ملفات البيئة"
# .env متجاهَل في git، فمفيش خطر إنه يترفع. المفاتيح السرية بتتحط يدويًا.
if [ -n "${CODESPACE_NAME:-}" ]; then
  domain="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  web_origin="https://${CODESPACE_NAME}-5199.${domain}"
  api_url="https://${CODESPACE_NAME}-8787.${domain}"
else
  web_origin="http://localhost:5199"
  api_url="http://localhost:8787"
fi

if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s|^VITE_API_URL=.*|VITE_API_URL=${api_url}|" .env
fi

if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  sed -i "s|^ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=${web_origin}|" server/.env
  # من غير VPS: مفيش تصحيح، والباقي شغال. (JUDGE_BACKEND=docker محتاج Docker على الجهاز.)
  sed -i "s|^JUDGE_BACKEND=.*|JUDGE_BACKEND=none|" server/.env
  # Codespaces ورا proxy واحد.
  sed -i "s|^TRUST_PROXY=.*|TRUST_PROXY=1|" server/.env
fi

cat <<MSG

جاهز.
  الواجهة:      npm run dev            (المنفذ 5199)
  الاختبارات:   npm test               (الواجهة)
                (cd server && npm test)
                (cd supabase/tests && npm test)
  الـ API:       املا SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY في server/.env
                (من Codespaces secrets أو يدويًا)، وبعدين: (cd server && npm run dev)
  محرك التصحيح: مش متاح هنا (محتاج Docker على VPS). شوف judge/README.md.
MSG
