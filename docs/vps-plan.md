# خطة الـ VPS: الـ API والـ judge على نفس الجهاز

الخطة المعتمدة: لما الـ VPS يوصل، الـ API والـ judge بيقعدوا **على نفس
الجهاز**، الـ judge على `127.0.0.1` بس، وnginx بـ TLS في وش الـ API.
الواجهة على Vercel مش بتتغير فيها حاجة غير `VITE_API_URL`.

ليه كده؟ الـ worker بتاع التسليمات **جوّه عملية الـ API** (طابور في الذاكرة،
`server/src/judge/worker.js`: تزامن 2، طابور 200). يعني الـ API والـ judge
لازم يكونوا جنب بعض على أي حال، والـ judge مش محتاج يطلع على النت خالص.

```
المتصفح ──HTTPS──▶ nginx (VPS) ──▶ API :8787 ──▶ judge service :2358 ──▶ docker run
                                        │
                                        └──▶ Supabase (Postgres + Auth)
```

## 1) الجهاز

- Ubuntu 22.04 أو 24.04، 2 vCPU / 4 جيجا رام / 20 جيجا SSD (تقدير: الـ judge
  بيشغّل حاويتين في نفس الوقت بـ 0.5 CPU لكل واحدة، وصور البناء التلاتة
  بتاخد 3–4 جيجا قرص، وأكبرها `gcc:13`).
- مستخدمين غير root: `icpc-api` للـ API، و`icpc-judge` للـ judge (في مجموعة
  `docker`). الـ judge مالوش أي مفتاح Supabase.

```bash
apt update && apt upgrade -y
apt install -y git curl ufw nginx
curl -fsSL https://get.docker.com | sh && systemctl enable --now docker
curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt install -y nodejs
adduser --system --group --home /opt/icpc-hub icpc-api
adduser --system --group --home /opt/icpc-hub icpc-judge
usermod -aG docker icpc-judge
```

## 2) الكود

```bash
git clone https://github.com/moatazsmohamed/icpc-hub /opt/icpc-hub-src
mkdir -p /opt/icpc-hub
cp -r /opt/icpc-hub-src/judge /opt/icpc-hub/judge
cp -r /opt/icpc-hub-src/server /opt/icpc-hub/server
cd /opt/icpc-hub/server && npm ci --omit=dev
chown -R icpc-api:icpc-api /opt/icpc-hub/server
chown -R icpc-judge:icpc-judge /opt/icpc-hub/judge
```

## 3) الـ judge

التفاصيل الكاملة في `judge/README.md`. الخلاصة:

```bash
cd /opt/icpc-hub/judge && sudo -u icpc-judge ./build-images.sh   # 3 صور
mkdir -p /etc/icpc-hub
TOKEN=$(openssl rand -hex 32)
cat > /etc/icpc-hub/judge.env <<EOF
JUDGE_TOKEN=$TOKEN
PORT=2358
HOST=127.0.0.1
MAX_CONCURRENCY=2
MAX_QUEUE=20
JUDGE_MAX_TOTAL_MS=45000
EOF
chmod 600 /etc/icpc-hub/judge.env && chown root:root /etc/icpc-hub/judge.env
cp /opt/icpc-hub/judge/systemd/icpc-judge.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now icpc-judge
sudo -u icpc-judge ./smoke-test.sh     # لازم كله يعدي
```

## 4) الـ API

```bash
cat > /etc/icpc-hub/api.env <<EOF
NODE_ENV=production
PORT=8787
TRUST_PROXY=1
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_ANON_KEY=<anon>
SUPABASE_SERVICE_ROLE_KEY=<service_role>
ALLOWED_ORIGINS=https://icpc-hub.vercel.app
JUDGE_BACKEND=docker
JUDGE_SERVICE_URL=http://127.0.0.1:2358
JUDGE_SERVICE_TOKEN=<نفس JUDGE_TOKEN اللي فوق>
JUDGE_TIMEOUT_MS=60000
JUDGE_FALLBACK_TO_PISTON=0
PISTON_ALLOW_HIDDEN_TESTS=0
MAX_CODE_BYTES=65536
AI_REVIEW_ENABLED=0
EOF
chmod 600 /etc/icpc-hub/api.env && chown root:root /etc/icpc-hub/api.env
cp /opt/icpc-hub/server/systemd/icpc-api.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now icpc-api
curl -s localhost:8787/healthz
```

## 5) nginx وTLS

`server/deploy/nginx-icpc-hub.conf` جاهز: بيمرّر 8787 ويحط
`X-Forwarded-For`، و`client_max_body_size 2m`.

```bash
cp /opt/icpc-hub/server/deploy/nginx-icpc-hub.conf /etc/nginx/sites-available/icpc-hub
ln -s /etc/nginx/sites-available/icpc-hub /etc/nginx/sites-enabled/
sed -i 's/api.example.com/api.<دومينك>/g' /etc/nginx/sites-available/icpc-hub
certbot --nginx -d api.<دومينك>
nginx -t && systemctl reload nginx
```

## 6) الجدار الناري

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
# 2358 و8787 مش مفتوحين: 127.0.0.1 بس.
```

## 7) الواجهة

في مشروع الفرونت على Vercel: `VITE_API_URL=https://api.<دومينك>` (الأصل بس،
من غير `/api`)، وبعدها redeploy. المتغير بيتقرأ وقت البناء.

## 8) التحقق بعد التنصيب

| الفحص | المتوقع |
| --- | --- |
| `curl -s https://api.<دومينك>/healthz` | `{"ok":true}` |
| `curl -s https://api.<دومينك>/api/features` | `judging_enabled: true` |
| تسجيل دخول من الواجهة | 200، والجلسة بتفضل بعد refresh |
| تسليم حل صح على مسألة | verdict نهائي (`accepted`) مش `pending` |
| `journalctl -u icpc-api -n 30` | `judge.finished` مع `backend: "docker"` |
| `journalctl -u icpc-judge -n 30` | مفيش أخطاء حاويات |

## 9) ملاحظات تشغيل

- **إعادة تشغيل الـ API** بتفضّي الطابور اللي في الذاكرة: الصفوف اللي كانت
  `pending` ولسه مابدأتش بتفضل `pending`. حل مؤقت: `POST
  /api/internal/judge/sweep` بتوكن `JUDGE_SWEEP_TOKEN`، أو سطر crontab
  كل دقيقة على الجهاز نفسه.
- **الـ judge على localhost** معناه إن الـ API لازم يبقى على نفس الجهاز؛ لو
  الـ API رجع Vercel يوم من الأيام، الـ judge محتاج نفق (WireGuard مش متاح
  من Vercel، فالبديل Cloudflare Tunnel + توكن).
- **التصحيح شغّال على Judge0 CE العام** (`JUDGE_BACKEND=judge0`) هو وضع النشر الحالي على Vercel، والـ VPS هو الترقية اللي بتشيل الاعتماد على خدمة عامة؛
  لما الجهاز يوصل، التغيير هو سطر واحد في `api.env`:
  `JUDGE_BACKEND=docker` + `JUDGE_SERVICE_URL` + `JUDGE_SERVICE_TOKEN`.

## ١٠) الانتقال من Judge0 للـ VPS (الخطة الجاهزة للتنفيذ)

الوضع الحالي: الإنتاج على Vercel بيحكم بـ`JUDGE_BACKEND=judge0` (خدمة عامة
مجانية). لما بيانات الـ VPS توصل، النقل بيبقى ٤ خطوات من غير أي كود جديد:

1. **الجهاز:** الأقسام ١–٦ فوق (Docker + الصور التلاتة + systemd + ufw)،
   وبعدها `sudo -u icpc-judge ./smoke-test.sh` لازم يعدي كله.
2. **الاتصال:** الـ judge على `127.0.0.1:2358` والـ API على نفس الجهاز.
   لو الـ API فضل على Vercel (مش مستضاف على الـ VPS)، محتاج نفق —
   Cloudflare Tunnel بتوكن، والـ judge يفضل مربوط بـlocalhost.
3. **إعدادات الـ API:** على Vercel، غيّر التلاتة دول وأعد النشر:
   - `JUDGE_BACKEND=docker`
   - `JUDGE_SERVICE_URL=http://127.0.0.1:2358` (أو عنوان النفق)
   - `JUDGE_SERVICE_TOKEN=<نفس التوكن اللي في /etc/icpc-hub/judge.env>`
   و`JUDGE0_ALLOW_HIDDEN_TESTS` يتشال (مش محتاجينه خلاص: التستات المخفية
   بقت بتفضل عندنا).
4. **التحقق (نفس الأمر اللي اتشغّل على judge0):**
   ```bash
   cd server && JUDGE_BACKEND=docker JUDGE_SERVICE_URL=... JUDGE_SERVICE_TOKEN=... \
     npm run judge:live-check     # 6/6، وكل سطر بيقول backend=docker
   ```
   + تسليم حقيقي من الواجهة، و`journalctl -u icpc-api | grep judge.finished`
   بيوري `backend: "docker"`.

**الرجوع في ثانية:** رجّع `JUDGE_BACKEND=judge0` + `JUDGE0_ALLOW_HIDDEN_TESTS=1`
وأعد النشر. الحكم بيرجع للخدمة العامة زي ما كان، من غير أي تغيير في الداتابيز
(الـ verdicts القديمة متسجلة باسم المحرك اللي حكمها).

**اللي بيتحسّن بعد النقل:** التستات المخفية بتفضل عندنا (مش بتطلع لخدمة
عامة)، سقف الاستخدام بيبقى سيرفرنا، ونسخ اللغات بتتحدد من صورنا مش من خدمة
بتغيّر نسخها.
