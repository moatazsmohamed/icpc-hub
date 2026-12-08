-- 0006_community.sql — وحدة المجتمع: نقاش على كل مسألة + لوحة إعلانات.
--
-- جدول واحد للاتنين لأن الشكل واحد: منشور له كاتب ونص ووقت. الفرق في `kind`:
--   question      سؤال على مسألة (problem_id مطلوب، parent_id فاضي)
--   reply         رد على سؤال (parent_id مطلوب)
--   announcement  إعلان عام في لوحة المجتمع (problem_id و parent_id فاضيين)
-- القيود دي في الداتابيز نفسها، مش في الكود بس، فأي مسار جديد بيمشي عليها.

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('question', 'reply', 'announcement')),
  problem_id uuid references public.problems (id) on delete cascade,
  parent_id uuid references public.posts (id) on delete cascade,
  author_id uuid not null references public.users (id) on delete cascade,
  title text,
  body text not null check (length(btrim(body)) between 2 and 4000),
  is_deleted boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_shape check (
    (kind = 'announcement' and problem_id is null and parent_id is null)
    or (kind = 'question' and problem_id is not null and parent_id is null)
    or (kind = 'reply' and problem_id is not null and parent_id is not null)
  )
);

-- النقاش بيتقرأ بالمسألة وبالترتيب الزمني، والإعلانات بالتاريخ.
create index if not exists posts_problem_idx on public.posts (problem_id, created_at desc);
create index if not exists posts_parent_idx on public.posts (parent_id, created_at);
create index if not exists posts_kind_idx on public.posts (kind, created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);

alter table public.posts enable row level security;

-- القراءة: أي مستخدم مسجّل بيشوف المنشورات اللي مش محذوفة.
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts
  for select using (auth.uid() is not null and is_deleted = false);

-- الكتابة: الكاتب هو نفسه، والإعلان للمدرب والأدمن بس.
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts
  for insert with check (
    author_id = auth.uid()
    and (
      kind in ('question', 'reply')
      or (
        kind = 'announcement'
        and exists (
          select 1 from public.users u
          where u.id = auth.uid() and u.role in ('coach', 'admin')
        )
      )
    )
  );

-- التعديل: صاحب المنشور أو الأدمن.
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts
  for update using (
    author_id = auth.uid()
    or exists (select 1 from public.users u where u.id = auth.uid() and u.role = 'admin')
  );

-- الحذف النهائي للأدمن بس؛ المستخدم بيعمل حذف ناعم (is_deleted) من الـ API.
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts
  for delete using (
    exists (select 1 from public.users u where u.id = auth.uid() and u.role = 'admin')
  );
