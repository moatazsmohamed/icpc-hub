/**
 * شكل الفريق اللي بيرجع للوحة: كود الدعوة للمدرب والأدمن بس.
 *
 * الكود هو مفتاح الانضمام للفريق، فمش من حقه يطلع لعضو عادي (طالب) — العضو
 * مش محتاج ينضم لنفسه، والكود لو ظهر في الـ payload بيبقى في متناول أي حد
 * شايف الرد.
 */
export function teamSummary({ team, coachName = null, viewerRole = 'member' }) {
  const base = {
    id: team?.id ?? null,
    name: team?.name ?? '',
    university: team?.university ?? '',
    coach_name: coachName ?? null,
    created_at: team?.created_at ?? null,
  };
  if (viewerRole === 'member') return base;
  return { ...base, invite_code: team?.invite_code ?? null };
}
