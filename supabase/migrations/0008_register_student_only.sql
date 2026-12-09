-- =============================================================================
-- 0008_register_student_only.sql — التسجيل يبدأ student دايمًا
--
-- قبل كده (0005): اللي بيسجل يختار طالب أو مدرب من الـ user_metadata،
-- والـ trigger كان بيكرّم الاختيار. ده بيسمح لأي حد يرقّي نفسه coach —
-- من واجهتنا أو حتى بطلب مباشر على GoTrue بالـ anon key من غير ما يعدي
-- على الـ API أصلًا.
--
-- القاعدة الجديدة: handle_new_user بيفرض student دايمًا مهما كانت
-- الميتاداتا. الترقية لـ coach أو admin بأدمن بس من لوحة الإدارة
-- (PATCH /api/admin/users/:id/role) وبتتسجل في audit_log.
-- المستخدمين الحاليين ومدرّبيهم مش بيتأثروا (التريجر على INSERT جديد بس).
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
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  if v_name is null then
    v_name := coalesce(split_part(new.email, '@', 1), 'مستخدم');
  end if;
  v_name := left(v_name, 80);

  -- الدور عند التسجيل student دايمًا: أي role في الميتاداتا بيتجاهل.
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
      'student'::public.user_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  exception when unique_violation then
    insert into public.users (id, handle, name, role, university, faculty)
    values (
      new.id,
      'u' || substr(replace(new.id::text, '-', ''), 1, 12),
      v_name,
      'student'::public.user_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  end;

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'بينشئ صف public.users عند التسجيل بدور student دايمًا. الترقية لأدمن بس من لوحة الإدارة.';
