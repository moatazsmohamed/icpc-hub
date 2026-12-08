# محرك التصحيح: اللي أي host لازم يوفّره

الملف ده مكتوب عشان توصيل محرك تصحيح حقيقي (VPS بـ Docker، أو Piston مستضاف)
يبقى **تغيير إعدادات + تشغيل تحقق واحد**، مش شغل جديد.

الكود اللي بيتكلم مع الـ host: `server/src/judge/judgeService.js`.
التحقق من الرد وتسجيل النتيجة: `server/src/judge/worker.js` و`verdict.js`.

## ١) الواجهة المطلوبة (عقد الـ HTTP)

### `GET /healthz`
- الهيدر: `authorization: Bearer <JUDGE_SERVICE_TOKEN>`
- الرد المتوقع: `200` وجسم فيه `{"docker": true}`.
- المهلة: ٢.٥ ثانية. أي فشل أو `docker: false` = المحرك مش جاهز، والسيرفر
  بيقول للطالب "التصحيح مش متاح" بدل ما يقول "جواب غلط".

### `POST /run`
- الهيدر: `authorization: Bearer <JUDGE_SERVICE_TOKEN>` و`content-type: application/json`
- المهلة: `JUDGE_TIMEOUT_MS` (افتراضي ٦٠ ثانية).

جسم الطلب:

```json
{
  "language": "cpp",
  "code": "int main() { ... }",
  "tests": [
    { "input": "5 6\n", "expected_output": "11\n", "is_sample": true }
  ],
  "time_limit_ms": 2000,
  "memory_limit_mb": 256
}
```

`tests` **ممكن تحتوي تستات مخفية**. الـ host مسؤول إنه مايسرّبهاش: مفيش
`expected_output` يظهر في أي رد غير نتيجة التست (نجح/فشل).

الرد المتوقع:

```json
{
  "status": "ok",
  "tests": [
    { "status": "pass", "time_ms": 12, "memory_kb": 4096 }
  ]
}
```

- `status`: `"ok"` أو `"compilation_error"`.
- كل تست: `status` واحد من `pass` / أي حاجة تانية (فشل).
- في حالة `compilation_error`: `compile_output` نص (بيتقص عند ٤٠٠٠ حرف).
- أي شكل تاني (بدون `tests` أو `status` غريب) بيتحول لـ `internal_error`
  برسالة "التصحيح مش متاح" — مش "جواب غلط".

### الأخطاء
| الحالة | المعنى | اللي بيحصل |
| --- | --- | --- |
| `401` / `403` | التوكن غلط | التسليم `internal_error` + حدث أمني |
| `4xx/5xx` غير كده | عطل في المحرك | `internal_error`، الكود `judge_http_<status>` |
| جسم فيه `code: "judge_integrity"` | الرد متزوّر أو الحاوية ماتت بغير إذن | حدث أمني `judge.integrity_failure` |

## ٢) اللغات

المعرّفات اللي الـ API بيبعتها ثابتة، ومربوطة في `server/src/judge/languages.js`:

| المعرّف | اللغة | اسم الملف | صورة Docker |
| --- | --- | --- | --- |
| `cpp` | C++17 | `main.cpp` | `icpc-judge-cpp:latest` |
| `python` | Python 3 | `main.py` | `icpc-judge-python:latest` |
| `java` | Java 17 | `Main.java` | `icpc-judge-java:latest` |

لو الـ host بيستخدم Piston، الربط في نفس الملف تحت `piston`:
`c++` (10.2.0)، `python` (3.10.0)، `java` (15.0.2).

## ٣) الإعدادات (كلها بيئة، مفيش تغيير في الكود)

| المتغير | إلزامي | افتراضي | الوظيفة |
| --- | --- | --- | --- |
| `JUDGE_BACKEND` | ✅ | `auto` | `docker` / `piston` / `none` / `auto` |
| `JUDGE_SERVICE_URL` | ✅ مع `docker` | `http://127.0.0.1:2358` | عنوان الـ host |
| `JUDGE_SERVICE_TOKEN` | ✅ مع `docker` | — | ١٦ حرف على الأقل، نفس التوكن اللي الـ host بيقبله |
| `JUDGE_TIMEOUT_MS` | — | `60000` | أقصى وقت لنداء واحد |
| `JUDGE_INLINE_BUDGET_MS` | — | `20000` | ميزانية التصحيح جوه الطلب على serverless |
| `JUDGE_FALLBACK_TO_PISTON` | — | `false` | الرجوع لـ Piston لو الـ host وقع (بيتسجل) |
| `PISTON_ALLOW_HIDDEN_TESTS` | — | `false` | إرسال التستات المخفية لخدمة عامة — لازم يفضل `0` في الإنتاج |
| `JUDGE_SWEEP_TOKEN` | — | — | حماية `/api/internal/judge/sweep` |
| `JUDGE_STATUS_TOKEN` | — | — | تفاصيل الحالة في `/healthz` |

## ٤) اللي بيحصل بعد ما الـ host يشتغل

1. التسليم بيتسجل `pending` وبعدين بيتصحح:
   - على serverless: جوه الطلب لحد `JUDGE_INLINE_BUDGET_MS`، والباقي بيتاخد
     بإعادة المحاولة من العميل (`POST /api/submissions/:id/recheck`).
   - على سيرفر طويل العمر: طابور داخلي بتزامن ٢ وحد أقصى ٢٠٠ في الطابور.
2. `GET /healthz` بيرجّع `{ok: true}` بس، وتفاصيل المحرك ورا `JUDGE_STATUS_TOKEN`.
3. لو الـ host وقع: التسليم بياخد `internal_error` والواجهة بتقول
   "التصحيح مش متاح" — عمرها ما بتقول "جواب غلط".

## ٥) تشغيل التحقق الواحد (بعد أي تغيير في الـ host)

```bash
cd server && set -a; . ./.env; set +a

# ١) المحرك شغال؟
curl -s -H "authorization: Bearer $JUDGE_SERVICE_TOKEN" "$JUDGE_SERVICE_URL/healthz"

# ٢) قبول حقيقي
#    سجّل دخول، وبعت حل صحيح لمسألة من البنك:
#    POST /api/submissions {problem_id, language:"cpp", code:"..."} → accepted

# ٣) رفض حقيقي
#    نفس المسألة بكود غلط → wrong_answer (مش internal_error)

# ٤) الفشل النضيف
#    وقّف الـ host وشغّل تسليم → internal_error، والواجهة: "التصحيح مش متاح"

# ٥) الاستعادة
#    سيب تسليم pending، وشغّل: bash /tmp/e2e/runrecheck.sh
#    (سكربت محلي بيسيب تسليم معلّق ويتأكد إن إعادة المحاولة بتاخده)
```

آخر مرة اتشغّل فيها التحقق ده: ٨ ديسمبر ٢٠٢٦، بمحرك وهمي بيرد `accepted`
(١٥ تسليم متزامن، كلهم خلصوا في ١٤ ثانية) وبمحرك واقع (`internal_error`
مع الرسالة الصح).
