-- =============================================================================
-- 0005_register_role.sql — دور التسجيل: طالب أو مدرب
--
-- قبل كده كان التسجيل بيجبر student دايمًا، والترقية لـ coach بتتم من
-- الداتابيز بس. القرار الجديد: اللي بيسجل يختار طالب ولا مدرب.
--
-- القاعدة الأمنية اللي لسه شغالة:
--   • القيمة المقبولة من الميتاداتا هي 'student' أو 'coach' وبس.
--   • 'admin' مستحيل يتحدد من التسجيل — أي قيمة تانية (بما فيها admin أو
--     نص فاضي) بترجع 'student'. ترقية الأدمن لسه من الداتابيز بس.
--   • الفاليديشن في السيرفر (registerSchema) بترفض أي دور برّه الاتنين دول
--     قبل ما الطلب يوصل لـ Supabase أصلًا؛ الشرط هنا هو خط الدفاع التاني
--     لأي حد بيكلم GoTrue مباشرة بالـ anon key.
--
-- ملاحظة أمان: دور coach بيفتح قراءة تسليمات أعضاء فريقه بس
-- (public.coaches_user بتشترط t.coach_id = auth.uid() وعضوية حقيقية)،
-- فمدرب لسه معندوش فريق مش بيشوف بيانات حد.
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handle text;
  v_name   text;
  v_role   public.user_role;
  v_asked  text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  if v_name is null then
    v_name := coalesce(split_part(new.email, '@', 1), 'مستخدم');
  end if;
  v_name := left(v_name, 80);

  -- الدور: student أو coach بس. أي حاجة تانية = student (ومفيش admin من هنا).
  v_asked := lower(btrim(coalesce(new.raw_user_meta_data ->> 'role', '')));
  if v_asked = 'coach' then
    v_role := 'coach'::public.user_role;
  else
    v_role := 'student'::public.user_role;
  end if;

  v_handle := lower(coalesce(new.raw_user_meta_data ->> 'handle', ''));
  if v_handle !~ '^[a-z0-9_]{3,32}$' then
    v_handle := 'u' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  begin
    insert into public.users (id, handle, name, role, university, faculty)
    values (
      new.id,
      v_handle,
      v_name,
      v_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  exception when unique_violation then
    -- الـ handle محجوز: نرجع لمعرّف فريد مبني على الـ id بدل ما التسجيل يفشل.
    insert into public.users (id, handle, name, role, university, faculty)
    values (
      new.id,
      'u' || substr(replace(new.id::text, '-', ''), 1, 12),
      v_name,
      v_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  end;

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'بينشئ صف public.users عند التسجيل. الدور من الميتاداتا: student أو coach بس، وأي قيمة تانية بترجع student (مفيش admin من التسجيل).';
