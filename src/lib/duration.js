/**
 * مدة المسابقة بصيغة يفهمها إنسان.
 *
 * الصفحة كانت بتقول «مدة 102 ساعات» (جمع غلط: ١١+ بياخد المفرد) و«من 6119
 * دقيقة» تحت التايمر. الرقم الخام مش بيوصّل حاجة — 6119 دقيقة = ٤ أيام و٥
 * ساعات. الدالة دي بتقسّم وتصوغ بالعربي والإنجليزي بقواعد العدد الصح.
 */
export function durationParts(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  return {
    days: Math.floor(total / 1440),
    hours: Math.floor((total % 1440) / 60),
    mins: total % 60,
  };
}

// العربي: ١ مفرد، ٢ مثنى، ٣–١٠ جمع، ١١+ مفرد منصوب.
const AR_FORMS = {
  day: ['يوم واحد', 'يومان', 'أيام', 'يوم'],
  hour: ['ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة'],
  min: ['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة'],
};

function arUnit(n, forms) {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  if (n >= 3 && n <= 10) return `${n} ${forms[2]}`;
  return `${n} ${forms[3]}`;
}

const enUnit = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function durationPhrase(minutes, lang = 'ar') {
  const { days, hours, mins } = durationParts(minutes);
  if (lang === 'en') {
    const parts = [];
    if (days) parts.push(enUnit(days, 'day', 'days'));
    if (hours) parts.push(enUnit(hours, 'hour', 'hours'));
    if (mins || !parts.length) parts.push(enUnit(mins, 'minute', 'minutes'));
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  }
  const parts = [];
  if (days) parts.push(arUnit(days, AR_FORMS.day));
  if (hours) parts.push(arUnit(hours, AR_FORMS.hour));
  if (mins || !parts.length) parts.push(arUnit(mins, AR_FORMS.min));
  return parts.join(' و');
}
