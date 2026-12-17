// نصوص بتتولّد وقت التشغيل (أوقات نسبية، رسايل الفريق، سطور التغذية).
// بتتجرّب بعد القاموس الثابت: كل قاعدة بتاخد الـ match و tr (الترجمة لجزء من النص).
const MONTHS = {
  يناير: 'January',
  فبراير: 'February',
  مارس: 'March',
  أبريل: 'April',
  مايو: 'May',
  يونيو: 'June',
  يوليو: 'July',
  أغسطس: 'August',
  سبتمبر: 'September',
  أكتوبر: 'October',
  نوفمبر: 'November',
  ديسمبر: 'December',
};

const clock = (s) => s.replace(/ ص$/, ' AM').replace(/ م$/, ' PM');

export default [
  [/^اليوم (.+)$/, (m, tr) => `Today ${tr(m[1])}`],
  [/^أمس (.+)$/, (m, tr) => `Yesterday ${tr(m[1])}`],
  [/^(\d{1,2}:\d{2} [صم])$/, (m) => clock(m[1])],
  [/^الآن$/, () => 'Just now'],
  [/^منذ (\d+) (?:دقيقة|دقائق)$/, (m) => `${m[1]} minutes ago`],
  // أوقات نسبية بصيغة lib/community.js (من غير «منذ»): «2 يوم»، «3 ساعة»، «دلوقتي».
  // من غيرها كانت بتطلع عربي وسط صفحة إنجليزي.
  [/^دلوقتي$/, () => 'now'],
  [/^(\d+) دقيقة$/, (m) => `${m[1]} minutes ago`],
  [/^(\d+) ساعة$/, (m) => `${m[1]} hours ago`],
  [/^(\d+) يوم$/, (m) => `${m[1]} days ago`],
  // تاريخ ar-EG بأرقام هندية (١٧‏/١٢‏/٢٠٢٦) — بنشيل علامة الاتجاه ونحوّل الأرقام.
  [/^[\u0660-\u0669\u200f\/]{6,14}$/, (m) => m[0].replace(/[\u200f]/g, '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))],
  [/^منذ ساعة$/, () => '1 hour ago'],
  [/^منذ ساعتين$/, () => '2 hours ago'],
  [/^منذ (\d+) (?:ساعة|ساعات)$/, (m) => `${m[1]} hours ago`],
  [/^منذ يوم$/, () => '1 day ago'],
  [/^منذ يومين$/, () => '2 days ago'],
  [/^منذ (\d+) أيام?$/, (m) => `${m[1]} days ago`],
  [/^منذ (\d+) يوم$/, (m) => `${m[1]} days ago`],
  [/^منذ (\d+) (?:شهر|أشهر)$/, (m) => `${m[1]} months ago`],
  [/^مسألة (\S+)$/, (m) => `Problem ${m[1]}`],
  [/^يوم (\d+) (\S+)$/, (m) => `${MONTHS[m[2]] ? `${MONTHS[m[2]]} ${m[1]}` : m[0]}`],
  [/^streak (\d+) يوم$/, (m) => `streak ${m[1]} days`],
  [/^(\d+) مسألة محلولة على المنصة$/, (m) => `${m[1]} problems solved on the platform`],
  [/^50 مسألة DP — تم$/, () => '50 DP problems — done'],
  [/^50 مسألة DP — فاضل (\d+)$/, (m) => `50 DP problems — ${m[1]} to go`],
  [/^(.+) حلّوا المسألة (\S+) — أول حل في المسابقة$/, (m) => `${m[1]} solved problem ${m[2]} — first solve in the contest`],
  [/^(.+) حلّوا المسألة (\S+) بعد محاولتين$/, (m) => `${m[1]} solved problem ${m[2]} after two attempts`],
  [/^(.+) حلّوا المسألة (\S+) بعد (\d+) محاولات$/, (m) => `${m[1]} solved problem ${m[2]} after ${m[3]} attempts`],
  [/^(.+) حلّوا المسألة (\S+)$/, (m) => `${m[1]} solved problem ${m[2]}`],
  [/^(.+) جرّبوا المسألة (\S+) — محاولة غير صحيحة$/, (m) => `${m[1]} tried problem ${m[2]} — wrong attempt`],
  [/^(.+) وقف تدريب (\d+) (?:يوم|أيام)$/, (m) => `${m[1]} stopped training for ${m[2]} days`],
  [/^(.+) قلّ نشاطه$/, (m) => `${m[1]} has become less active`],
  [/^(.+) أضعف موضوع في الفريق$/, (m) => `${m[1]} is the team's weakest topic`],
  [
    /^آخر تسليم كان (.+)\. متوسط الفريق (.+) (?:مسألة في اليوم|مسألة للعضو) — الفرق بقى واضح في ترتيب الفريق\.$/,
    (m, tr) => `Last submission: ${tr(m[1])}. Team average is ${m[2]} problems per member — the gap is showing in the team ranking.`,
  ],
  [
    /^متوسط الإتقان في (.+) عند (\d+)%،? و(\d+) من (\d+) أعضاء تحت 60%\.$/,
    (m) => `Average mastery of ${m[1]} is ${m[2]}%, and ${m[3]} of ${m[4]} members are under 60%.`,
  ],
  [
    /^متوسط الإتقان في (.+) عند (\d+)% مقابل (\d+)% في (.+)\. (\d+) من (\d+) أعضاء تحت 60%\.$/,
    (m) => `Average mastery of ${m[1]} is ${m[2]}% versus ${m[3]}% in ${m[4]}. ${m[5]} of ${m[6]} members are under 60%.`,
  ],
  [
    /^آخر تسليم (.+)، و(\d+) مسألة محلولة إجمالًا\. محتاج جلسة مراجعة قبل المحاكاة الجاية\.$/,
    (m, tr) => `Last submission ${tr(m[1])}, and ${m[2]} problems solved in total. Needs a review session before the next contest.`,
  ],
  [
    /^من (\d+) مسألة في الأسبوع لـ (\d+) مسائل\. محتاج جلسة مراجعة (\S+) قبل المحاكاة الجاية\.$/,
    (m) => `From ${m[1]} problems a week down to ${m[2]}. Needs a ${m[3]} review session before the next contest.`,
  ],
];
