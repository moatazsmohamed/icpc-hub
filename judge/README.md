# محرك التصحيح على الـ VPS (Docker sandbox)

ده الجزء اللي بيشغّل كود الطلبة فعلًا. الهدف إن كل تسليم يتنفذ في **حاوية
معزولة** بتتشال بعد ما تخلص، بنفس الإعدادات اللي في `docs/security.md`
(بدون شبكة، نظام ملفات للقراءة فقط، مستخدم غير root، إلخ).

```
الواجهة ──▶ API (Node) ──▶ judge service (على الـ VPS) ──▶ docker run ──▶ runner.py
                                    │
                                    └─ لو الـ VPS مش متاح: API بيروح لـ Piston العام
```

ليه الـ judge service منفصل عن الـ API؟
اللي بيشغّل Docker بيملك صلاحية مكافئة لـ root على الجهاز. عشان كده السيرفر
ده **مالوش أي مفتاح Supabase ولا اتصال بالداتابيز** — بياخد كود وتستات
ويرجّع نتيجة. لو اتاخد، مفيش بيانات مستخدمين عليه.

---

## 1) التنصيب على الـ VPS (Ubuntu 22.04 / 24.04)

المفروض يكون معاك من الهاكاثون: IP السيرفر + مفتاح SSH.

### أ) الدخول وتجهيز مستخدم للخدمة

```bash
ssh -i ~/.ssh/simafri_icpc root@<VPS_IP>

apt update && apt upgrade -y
apt install -y git curl ufw

# مستخدم مخصص للخدمة (مش root)
adduser --system --group --home /opt/icpc-hub icpc-judge
```

### ب) تنصيب Docker

```bash
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
usermod -aG docker icpc-judge     # عشان يقدر يشغّل الحاويات
```

### ج) تنصيب Node 20+ (الخدمة نفسها)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node -v    # لازم 20 أو أحدث
```

### د) جلب الكود

```bash
git clone https://github.com/moatazsmohamed/icpc-hub /opt/icpc-hub-src
mkdir -p /opt/icpc-hub
cp -r /opt/icpc-hub-src/judge/. /opt/icpc-hub/judge/
chown -R icpc-judge:icpc-judge /opt/icpc-hub
```

> الريبو خاص. لو الـ `git clone` طلب تسجيل دخول، استخدم deploy key أو
> `git clone https://<TOKEN>@github.com/...` ثم امسح الـ remote بعدها.

### هـ) بناء صور التصحيح

```bash
cd /opt/icpc-hub/judge
sudo -u icpc-judge ./build-images.sh
```

بيبني 3 صور: `icpc-judge-cpp` و `icpc-judge-python` و `icpc-judge-java`.
أول بناء بياخد شوية دقايق (بينزّل صور أساسية).

### و) التروكن وملف الإعدادات

```bash
mkdir -p /etc/icpc-hub
TOKEN=$(openssl rand -hex 32)
cat > /etc/icpc-hub/judge.env <<EOF
JUDGE_TOKEN=$TOKEN
PORT=2358
HOST=127.0.0.1
MAX_CONCURRENCY=2
MAX_QUEUE=20
# سقف مطلق لوقت التسليم الواحد (مهما كان عدد التستات)
JUDGE_MAX_TOTAL_MS=45000
EOF
chmod 600 /etc/icpc-hub/judge.env
chown root:root /etc/icpc-hub/judge.env
echo "التوكن (حطه في .env بتاع الـ API): $TOKEN"
```

**مهم:** نفس التوكن ده بيتحط في متغير `JUDGE_SERVICE_TOKEN` عند الـ API.
متحطهوش في أي كود ولا في git.

### ز) تشغيل الخدمة كـ systemd

```bash
cp /opt/icpc-hub/judge/systemd/icpc-judge.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now icpc-judge
systemctl status icpc-judge --no-pager
journalctl -u icpc-judge -n 30 --no-pager
```

### ح) اختبار إن كل حاجة شغالة

```bash
cd /opt/icpc-hub/judge
sudo -u icpc-judge ./smoke-test.sh
```

لازم تشوف:

| الاختبار | المتوقع |
| --- | --- |
| healthz | `"docker": true` |
| C++ صح | `status: ok` و `pass` |
| Python غلط | `wrong_answer` مع `actual_preview` |
| حلقة لا نهائية | `time_limit` |
| اتصال شبكة من جوه الحاوية | `runtime_error` (مفيش DNS/شبكة) |
| تروكن غلط | `401` |

### ط) الشبكة: ما تفتحش البورت للعالم

```bash
ufw allow 22/tcp
ufw enable
# 2358 شغال على 127.0.0.1 بس — مش مفتوح على النت
```

لو الـ API على جهاز تاني (Vercel مثلًا) لازم تعمل ممر آمن:

- **الأفضل:** WireGuard بين الـ API والـ VPS.
- **مقبول:** SSH tunnel دائم (`ssh -N -L 2358:127.0.0.1:2358 ...`).
- **لو مضطر تعرضه:** nginx بـ TLS + `allow <IP الـ API>; deny all;` + تروكن.

عمرك ما تحط `0.0.0.0` وتفتح البورت على النت من غير TLS وallowlist.

---

## 2) إعدادات العزل (اللي بتتنفذ فعلًا)

`server.mjs` بيشغّل الحاوية بالأمر ده لكل تسليم:

```bash
docker run --rm --interactive --name icpc-judge-xxxx \
  --user 65534:65534 \
  --network none \
  --memory <mem+512>m --memory-swap <mem+512>m \
  --cpus 0.5 \
  --read-only --tmpfs /tmp:rw,nosuid,nodev,size=128m \
  --security-opt no-new-privileges \
  --cap-drop ALL \
  --pids-limit 64 --ulimit nofile=128:128 --ipc none \
  --env HOME=/tmp --env TMPDIR=/tmp \
  icpc-judge-cpp:latest
```

الأعلام دي مش مكتوبة هنا وخلاص: مصدرها `judge/dockerArgs.mjs` (دالة نقية)،
وعليها اختبار وحدة في `server/test/judge-docker-args.test.mjs` بيفشل لو حد
شال `--user` أو رجّع `--cap-add` أو فتح الشبكة.

| الإعداد | بيمنع إيه |
| --- | --- |
| `--network none` | أي اتصال بالنت أو الشبكة الداخلية (سرقة بيانات، reverse shell) |
| `--read-only` + `--tmpfs /tmp` | الكتابة على نظام ملفات المضيف |
| `--user 65534:65534` | أي صلاحية جوه الحاوية: العملية مش root، ومفيش ملفات الحاوية قابلة للكتابة |
| `--cap-drop ALL` بدون أي `--cap-add` | استغلال أي capability (mount, ptrace, setuid, …) |
| `--pids-limit 64` | تفريخ عمليات (fork bomb) |
| `--memory` / `--cpus` | استهلاك موارد السيرفر |
| `--security-opt no-new-privileges` | رفع الصلاحيات عبر setuid |
| `--rm` | بقايا من تسليم للي بعده |

وفوق ده، `runner.py` بيحط حدود على مستوى العملية نفسها:
`RLIMIT_CPU` و `RLIMIT_AS` و `RLIMIT_FSIZE` (8MB) و `RLIMIT_NPROC`.

### الحاوية غير root + توقيع الرد (الإصلاح بتاع تزوير النتيجة)

الحاوية كلها — الـ runner وكود الطالب — بتشتغل بمستخدم `65534` (nobody)، ومفيش
capability واحدة مضافة. يعني مفيش `setuid` جوه الحاوية أصلًا، فالـ runner ما
بيقدرش ينزل بالطفل لمستخدم تاني (وده مقصود).

اللي بيمنع تزوير النتيجة في الوضع ده:

1. **`PR_SET_DUMPABLE=0`** على الـ runner → `/proc/<runner>` ملك root، فكود
   الطالب مش قادر يقرا ذاكرة الـ runner ولا يكتب على `fd/1` بتاعه.
2. **توقيع HMAC** لكل رد بمفتاح في ذاكرة الـ runner بس (بيوصل على stdin، مش في
   env ولا argv) + السيرفر بيقبل الرد بس لو التوقيع صح **و** exit code = 0.

اللي بيفضل ممكن: كود الطالب يقدر يقتل الـ runner (نفس المستخدم). النتيجة أسوأ
حالة = التسليم يفشل بـ `internal_error` (مفيش رد موقّع أصلًا) — مش نتيجة مقبولة
مزوّرة. ده مقايضة مقصودة: الحاوية غير root أهم من فصل مستخدمين جوه حاوية معزولة
بالفعل.

للتشغيل بمستخدم تاني: `JUDGE_RUN_AS=1000:1000`.

شكل الرد اللي الـ runner بيطبعه (سطر واحد موقّع):

```json
{"v":1,"body":"<base64 لـ JSON>","sig":"<hex>"}
```

`judge/verify.mjs` فيه التحقق (وبيتستخدم كمان في `judge/poc/`).

---

## 3) إدارة يومية

```bash
# اللوج
journalctl -u icpc-judge -f

# مساحة الديسك (الصور بتكبر مع الوقت)
docker system prune -af --volumes

# تحديث بعد أي تعديل في runner.py أو server.mjs
cd /opt/icpc-hub/judge && git -C /opt/icpc-hub-src pull \
  && cp -r /opt/icpc-hub-src/judge/. /opt/icpc-hub/judge/ \
  && ./build-images.sh && systemctl restart icpc-judge
```

---

## 4) أعطال شائعة

| العرض | السبب | الحل |
| --- | --- | --- |
| `permission denied … docker.sock` | المستخدم مش في مجموعة docker | `usermod -aG docker icpc-judge && systemctl restart icpc-judge` |
| `Unable to find image … locally` | الصور مش مبنية | `./build-images.sh` |
| كل التسليمات `internal_error` | الـ runner بيرجع خطأ | `journalctl -u icpc-judge -n 50` |
| Java بس بيفشل | الصورة مش فيها JDK | `docker build -f Dockerfile.java -t icpc-judge-java:latest .` |
| بطء مفاجئ | تسليمات كتير في الطابور | زوّد `MAX_CONCURRENCY` (بعد قياس الـ CPU) |

---

## 5) اللي متأكدين منه واللي لأ

- ✅ C++ و Python اتجربوا فعليًا على `runner.py` (صح، غلط، TLE، MLE، خطأ ترجمة، حد المخرجات).
- ✅ طبقة HTTP للخدمة (401 للتروكن الغلط، 400 للـ job الغلط، 503 لو Docker مش متاح).
- ⚠️ Java: الكود مكتوب ومظبوط على صورة `eclipse-temurin:17-jdk`، بس مسار `javac`
  ماتجربش على جهاز فيه JDK وقت التطوير. أول حاجة تتأكد منها بعد التنصيب هي
  اختبار Java في `smoke-test.sh`.
- ⚠️ إعدادات Docker نفسها (network none, read-only, cap-drop) متطابقة مع دليل
  الأمان، لكن تنفيذها الفعلي على السيرفر لازم يتأكد مرة واحدة بأمر
  `docker inspect` أو بتجربة `smoke-test.sh` على الـ VPS.
