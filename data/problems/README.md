# بنك مسائل ICPC Hub

بنك مسائل أصلي (مش منقول من ICPC ولا Codeforces ولا أي مصدر محمي) جاهز يتحمّل في قاعدة البيانات أو يتقرأ من الـ API.

- 20 مسألة: سهل: 8 · متوسط: 8 · صعب: 4
- 256 تست كيس، منهم 40 sample (اتنين لكل مسألة)
- 60 تلميح (3 لكل مسألة بتدرّج: توجيه عام ← أقرب ← شبه الحل)
- 20 حل مرجعي بـ C++17، كل حل اتشغّل على كل تستات مسألته والناتج طابق المتوقع

## التوزيع على المواضيع

Graphs: 4 · Data Structures: 3 · DP: 3 · Greedy: 2 · Binary Search: 2 · Strings: 2 · Number Theory: 2 · Math: 1 · Bitmask: 1

## الملفات

| الملف | الجدول | الصفوف |
|---|---|---|
| `problems.json` | `problems` | 20 |
| `problem_tests.json` | `problem_tests` | 256 |
| `problem_hints.json` | `problem_hints` | 60 |
| `problem_solutions.json` | `problem_solutions` | 20 |

مجلد `solutions/` فيه نسخة من كل حل مرجعي كملف `.cpp` مستقل، عشان يبقى سهل تقرأه أو تجرّبه من غير ما تفتح JSON.

## شكل البيانات

```
problems(id, slug, title, topic, difficulty, statement_ar, input_format, output_format, constraints, points, source)
problem_tests(problem_id, input, expected_output, is_sample)
problem_hints(problem_id, level, text)
problem_solutions(problem_id, language, code)
```

- `id`: `p1` … `p20` (نفس الـ ids اللي في `src/data/mock.js` عشان الاستبدال يبقى سهل).
- `topic`: واحد من Graphs · DP · Greedy · Binary Search · Data Structures · Strings · Math · Number Theory · Bitmask.
- `difficulty`: `سهل` · `متوسط` · `صعب`.
- `statement_ar`: البيان كامل بالعربي بصيغة Markdown، فيه المسألة والمدخلات والمخرجات والقيود والأمثلة بالشرح.
- `constraints`: سطر لكل قيد، بنفس صيغة البيان.
- `problem_tests.input` / `expected_output`: نص خام (نفس اللي بيتكتب في ملف الـ input) وبينتهي بسطر جديد.
- `problem_tests.is_sample`: `true` لأول تستين في كل مسألة، ودول اللي بيتعرضوا للمتسابق.
- `problem_hints.level`: 1 (توجيه عام) · 2 (أقرب للحل) · 3 (شبه الحل بدون كود).
- `problem_solutions.language`: `cpp17` لكل الحلول.

## المسائل

| id | العنوان | slug | الموضوع | الصعوبة | النقاط | التستات |
|---|---|---|---|---|---|---|
| p1 | فاتورة الكهرباء | `electricity-bill` | Math | سهل | 100 | 12 |
| p2 | جدول التدريبات | `training-sessions` | Greedy | سهل | 100 | 11 |
| p3 | خطة المذاكرة | `study-plan` | Binary Search | سهل | 100 | 13 |
| p4 | سجل الحضور | `attendance-record` | Data Structures | سهل | 100 | 15 |
| p5 | كلمة السر المتناظرة | `palindrome-permutation` | Strings | سهل | 100 | 13 |
| p6 | الأعداد الأولية في النطاق | `primes-in-range` | Number Theory | سهل | 100 | 10 |
| p7 | مجموعات الزملاء | `student-groups` | Graphs | سهل | 100 | 13 |
| p8 | الخزنة | `vault-xor` | Bitmask | سهل | 100 | 13 |
| p9 | حقيبة المعدات | `gear-knapsack` | DP | متوسط | 300 | 12 |
| p10 | أطول موجة | `longest-wave` | Greedy | متوسط | 300 | 13 |
| p11 | أقصر طريق للكلية | `shortest-road` | Graphs | متوسط | 300 | 13 |
| p12 | ترتيب المقررات | `course-order` | Graphs | متوسط | 300 | 14 |
| p13 | توزيع المهام على المدربين | `split-tasks` | Binary Search | متوسط | 300 | 13 |
| p14 | لوحة النقاط | `score-board-queries` | Data Structures | متوسط | 300 | 13 |
| p15 | عدّ الأنماط | `pattern-occurrences` | Strings | متوسط | 300 | 13 |
| p16 | الأعداد الأولية نسبيًا | `coprime-count` | Number Theory | متوسط | 300 | 14 |
| p17 | توزيع الفرق | `team-assignment` | DP | صعب | 600 | 12 |
| p18 | شبكة الكابلات | `cable-network` | Graphs | صعب | 600 | 13 |
| p19 | أعلى نقطة في الفترة | `range-add-max` | Data Structures | صعب | 600 | 13 |
| p20 | دمج الأكوام | `merge-piles` | DP | صعب | 600 | 13 |

## إزاي اتأكدنا إن كل مسألة بتتحل

كل مسألة ليها حلين مكتوبين مستقلين:

1. **حل مرجعي** بالخوارزمية المطلوبة (`problem_solutions.code`).
2. **حل تحقق (brute force)** بيكتب المسألة بطريقة ساذجة ومضمونة، وبيلف على كل التوزيعات أو بيحاكي الخطوات، وبيتستخدم على التستات الصغيرة بس.

خطوات التحقق لكل تست: الحل المرجعي بيتشغّل، وناتجه هو الـ `expected_output`، وفي نفس الوقت الحل الساذج بيتشغّل على نفس التست — ولو الناتجين مختلفين المسألة بتترفض. التستات الكبيرة (اللي الحل الساذج مش قادر عليها) بتتأكد من الحل المرجعي نفسه ومن الحدود الزمنية.

الحلول كلها اتجمّعت بـ `g++ -std=c++17 -O2` واشتغلت على كل التستات بدون أخطاء، وأكبر تست في كل مسألة بيخلص في أجزاء من الثانية.

## إعادة التحقق

```bash
python3 data/problems/verify.py
```

السكريبت بيقرأ الـ JSON، ويجمّع كل حل بـ `g++ -std=c++17 -O2`، ويشغّله على كل تستات مسألته، ويقارن الناتج بالمتوقع بالظبط، وكمان بيتأكد إن كل مسألة عندها 10-15 تست، اتنين samples، و3 تلميحات بمستويات 1 و2 و3. كود الخروج 0 معناه كله سليم.

محتاج `g++` و`python3` بس.

## ملاحظات للتشغيل على الـ judge

- كل المسائل بتقرأ من الـ stdin وبتكتب على الـ stdout، بدون أي ملفات.
- الحد الزمني المقترح: من 1 لـ 3 ثواني حسب المسألة (مكتوب في القيود جوه كل بيان)، والذاكرة 256 ميجابايت.
- الحلول متوافقة مع Piston (C++17) لأنها مكتبة قياسية بس: `bits/stdc++.h` و`algorithm` و`queue` وغيرهم.
- المسائل اللي فيها أحكام نصية (`YES` / `NO` / `IMPOSSIBLE`) بتقارن بالحرف الكبير زي ما هو مكتوب في المخرجات.
