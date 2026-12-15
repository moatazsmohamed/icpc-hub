# Changelog

All notable changes to ICPC Hub are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.7.0] - 2026-12-15

### Added

- بنك المسائل: 504 مسألة جديدة (1010 إجمالًا) مع 3727 تست و1512 تلميح، كلها عدّت فحص خط الإنتاج (حل مرجعي ضد حل ساذج + ترجمة كاملة)
- التحدي المباشر (Live Duel): اتنين على نفس المسألة، والفايز بيتحسب من التسليمات مش من العميل (migration 0011)
- وضع الفريق: مسابقة داخلية بين أعضاء فريق واحد (migration 0012)
- خريطة المهارات وأرقام المنصة

### Fixed

- رسالة تأكيد الإيميل بعد التسجيل، ومطابقة الـhandle بالظبط
- السايدبار ودرج الموبايل بقوا بسكرول داخلي، وكود البداية مابقاش قالب BFS على كل مسألة
- كشف الغش بقى له تاب واضح، وعداد النتائج بقى يعكس الفلتر، وتعرض حدود الزمن من نص القيود


### Added

- feat(web): مراجعة متباعدة — المسألة اللي تغلط فيها بترجع للمراجعة بعد يوم، وبعد أسبوع، وبعد شهر لحد ما تحلها صح، مع صفحة `/review` بتوري المستحق النهارده والمفاهيم اللي وراه
- feat(web): PWA — manifest وservice worker وكاش لهيكل التطبيق والمسائل اللي اتفتحت، وشريط أوفلاين واضح، وتسخين حزم الصفحات عشان المنصة تشتغل في القاعة لو النت قطع

## [0.1.0] - 2026-12-14

First tagged release. The platform is deployed at <https://icpc-hub.vercel.app> with the API at <https://icpc-hub-api.vercel.app>, a 500-problem bank in Supabase, a coach dashboard, a live contest simulation, and an Arabic-first RTL interface with an English switch.

### Added

- i18n: تغطية الترجمة الإنجليزي 100% + اختبار يمنع رجوع النصوص العربي (#38)
- a11y: رابط تخطي للمحتوى + اسم لتابات الدخول (#47)
- copy(start): شيل رقم المسائل الثابت وادعاء التصحيح المطلق (#50)
- feat: صفحة تفاصيل التسليم والمراجعات (Community) (#52)
- feat(bank): bilingual batch 6 (#67)
- feat(bank): bilingual batch 7 (#68)
- feat(bank): bilingual batch 8 (#69)
- feat(bank): bilingual batch 09 — 12 problems (#70)
- feat(bank): bilingual batch 10 — 12 problems (#71)
- feat(bank): full English set for the whole problem bank (#77)
- feat(monitoring): رصد الأخطاء بـ Sentry في الواجهة والـ API (#88)
- feat(coach): start a team or join one from the dashboard (#92)
- feat(contest): open a contest problem and submit it into the contest (#95)
- feat(web): محاكاة تدريبية شخصية بترتيب ICPC (#109)
- feat(web): جولة محاكاة على موضوع ضعيف من الملف الشخصي (#110)
- feat(web): شرح الحكم والخطوة اللي بعدها تحت نتيجة التسليم (#111)
- feat(community): فيد أحدث النقاشات عبر المسائل (#112)

### Fixed

- fix(bank): حد الزمن يطابق نص المسألة (#46)
- fix(seed): إعادة تنفيذ سيد المحاكاة تحدّث نافذة الوقت (#49)
- fix(login): أرقام صفحة الدخول بتتقرأ من الـ API (#53)
- fix(bank): no reference solution dequeues with shift() (#64)
- fix(bank): parse large inputs straight into BigInt, and README counts (#65)
- fix(bank): Number vs BigInt boundary + statement fixes (#72)
- fix(bank): partition-equal-subset NO example reason (#73)
- fix(i18n): keep Arabic as the default on every visit (#83)
- fix(db): add the missing submission sharing columns (0007 never applied) (#89)
- fix(api): allow PUT in CORS so editing a contest stops failing (#90)
- fix(admin): save the selected problems when creating a contest (#91)
- fix(editor): stop re-configuring CodeMirror on every keystroke (Python 3 Runtime Error) (#93)
- fix(solve): start a new problem with fresh code buffers (#94)
- fix(web): recover from a stale chunk after a deploy instead of crashing (#96)
- fix(web): lazyWithRetry must return a React.lazy component (#98)
- fix(web): import lazyWithRetry in ProblemSolve (production ReferenceError) (#99)
- fix(web): import contestForProblem + CI guard against undefined identifiers (#100)
- fix(ui): mobile layout overflow on the problem page and page heads (#113)

### Performance

- perf(problems): كاش لأرقام القبول + فحص القفل بالتوازي (#45)

### Changed

- db: رفع حد حجم تستات المسائل لـ 1MB + تجاهل content/ (#13)
- judge: Judge0 CE hosted backend (no VPS) (#29)
- chore(repo): تجهيز الريبو لمطوّر تاني — CONTRIBUTING و CODEOWNERS و CI (#74)
- chore: مزامنة dev/frontend مع main (#76)
- chore(deps): bump react-router-dom from 6.30.6 to 7.18.7 (#81)
- chore(dev): devcontainer لـ Codespaces (Node 22، Supabase CLI) (#85)
- chore: قوالب issue (مشكلة، مهمة، ميزة) وقالب PR بقائمة تحقق بالعربي (#86)
- chore(ci): keep the token source out of the public workflow comment (#102)
- chore(license): add the MIT license (#114)

### Documentation

- docs: تصحيح دقة سيناريو الديمو مقابل الواقع (#43)
- docs(judge-choice): تأكيد الأرقام قبل القرار (#44)
- docs(checklist): تعليم بنود main والبناء والنضافة بعد تشغيل كامل (#48)
- docs: التصحيح بقى شغال على النشرة العامة (judge0) (#51)
- docs: add the live site link to the README (#101)

### Tests

- test: تغطية تنضيف اللوج (redact) + تحديث أرقام الاختبارات لـ244 (#42)

### CI and release

- ci(deploy): نشر الإنتاج من GitHub Actions بدل تكامل Vercel (#75)
- ci: shared Node CI takes pre-scripts, soft-scripts, test-env (#84)
- ci(deploy): stop burning the daily deployment quota on every push (#97)
- ci(deploy): production deploy only on manual dispatch (#108)

### Other changes

- المرحلة 2 و 3: قاعدة البيانات والباك إند والأمان (#1)
- بنك المسائل: 20 مسألة أصلية + 256 تست كيس + 60 تلميح + حلول C++17 (#2)
- المرحلة 4 و 5: ربط الواجهة بالـ API + تلميحات بخصم + محاكاة حية (#3)
- إصلاح التسجيل: التعامل مع 202 (تأكيد الإيميل) وشيل اختيار الدور (#4)
- الهوية البصرية: لوجو ICPC Hub + favicon + og:image + خط Poppins (#5)
- مستندات التسليم: README ثنائي اللغة + المعمارية + سيناريو الديمو + قائمة ما قبل التسليم (#6)
- Add English language switch and light and dark theme (#7)
- إصلاحات فحص الجودة: الموبايل (تسليم + تنقّل) + أخطاء 500 + مسألة مش موجودة + تباين (#8)
- Security review fixes: login lockout, judge body decoding, refresh limiter (#9)
- شريط الموبايل سطر واحد + dir=auto لنص المسألة + مفاتيح القاموس الناقصة (#10)
- إصلاحات المراجعة التانية: Piston مقفول افتراضيًا، حاوية judge غير root، تحقق الفريق في المسابقة، freeze الـ feed، تلميحات من السيرفر، شيل بيانات الديمو (#11)
- اللوجو بقى لينك للصفحة الرئيسية (شريط علوي + سايدبار) (#12)
- صفحة الدخول: مفيش localhost في النص + شيل مفاتيح اللغة والوضع (#14)
- صفحة الدخول: اختيار طالب/مدرب والدور بيتبعت مع التسجيل (#15)
- لوحة إدارة كاملة: مسائل ومسابقات + دور أدمن في الواجهة (#16)
- التسجيل بدور: طالب أو مدرب + إنشاء فريق للمدرب (#17)
- تشغيل الـ API على Vercel كـ serverless functions (#18)
- خطة الـ VPS: الـ API والـ judge على نفس الجهاز (#19)
- Remove the demo login button and its notes (#20)
- Drop the demo data path (#21)
- Real forgot-password flow on Supabase Auth (#22)
- Mobile drawer: hide the login link and display toggles when signed in (#23)
- Mobile drawer: align every row to one column (#24)
- Seal a contest's problems until its start time (#25)
- Problem bank pipeline: verified batches (#26)
- Landing page rebuild (Arabic first) + public /api/stats (#27)
- Community unit: problem discussions + announcement board (#28)
- بنك المسائل: حالة خطأ وإعادة محاولة لو أول تحميل فشل (#30)
- بنك المسائل: مفيش fallback لداتا ديمو، وخطأ واضح مع إعادة محاولة (#31)
- بنك المسائل: ٤٥ مسألة جديدة في باتشات الريبو + إصلاحين في الأمثلة (#32)
- بنك المسائل: ترتيب حتمي في /api/problems (code ثم id) عشان الصفحات متكررش مسائل (#33)
- إصلاح صفحة المسألة البيضا + حالات المسابقة والسجل + عدّاد التستات في لوحة الإدارة (#34)
- API: أخطاء جسم الطلب 400/413 برسالة عربية + request_id في كل رد (#35)
- سكيورتي: منع كاش ردود المستخدمين + حدود على المراجعات وعمليات الفرق (#36)
- أداء: المحرر بقى lazy — صفحة حل المسألة من 650KB لـ 19.6KB (#37)
- مستندات: أرقام الاختبارات الحقيقية (236/80/43) + بنود تحقق اتعملت (#39)
- API: هيدر Retry-After على 429 · إتاحة: إعلان نتيجة التصحيح لقارئ الشاشة (#40)
- مستندات: قرار محرك التصحيح بالتكلفة والمخاطر (VPS / Judge0 / بدون) (#41)
- التسجيل: نبعت إيميل التأكيد بعد إنشاء الحساب (#54)
- قفل المسائل: منع التسليم لمسألة مقفولة، وعدّ البنك يبقى مضبوط (#55)
- لوحة الأدمن: تحذير عند نشر مسألة مش مربوطة بمسابقة (#56)
- الحكم: معايرة الوقت والذاكرة لكل لغة، وتثبيت نسخة اللغة على judge0 (#57)
- الجلسة: التخزين الدائم، ودخول تلقائي بعد تأكيد الإيميل (#58)
- Bilingual problem bank — schema, API, language switch, batch 1 (12 problems) (#60)
- Bilingual problem bank — batch 2 (12 more problems in English) (#61)
- Bilingual problem bank — batch 3 (12 more problems in English) (#62)
- Bilingual problem bank — batch 4 (12 more problems in English) (#63)
- Reduce open pull requests limit to 3 (#82)
- Fix signed-in contest problem links (#103)
- Stop stale-chunk reloads when retry state cannot persist (#104)
- Keep contest submissions from falling back to practice (#105)
- Check the canonical alias before spending another Vercel deploy (#106)
- Release #104, #105 and #106 in one production update (#107)

## Notes on this release

- Public grading is disabled on the deployed API (`JUDGE_BACKEND=none`): submissions need the judge service on a VPS, see `docs/judge-choice.md`.
- The community screen is a placeholder in this release.
- The local demo bank in `data/problems` holds 20 problems; production Supabase holds 500 published problems with 3,635 tests.
