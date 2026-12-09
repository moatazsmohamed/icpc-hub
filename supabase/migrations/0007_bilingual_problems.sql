-- 0007 — بنك المسائل بلغتين (عربي + إنجليزي)
--
-- البنك اتكتب عربي، والمسابقات بتتحل بالإنجليزي، فأي فريق بياخد مسألة لازم
-- يلاقي بيان إنجليزي مقروء. الميجريشن ده بيضيف أعمدة إنجليزي *جانب* العربي
-- من غير ما يلمس صف موجود: كل عمود nullable، والمسألة اللي لسه ماترجمتش
-- بتفضل زي ما هي (عربي بس) وبتشتغل عادي.
--
-- الترجمة بتتحمّل من ملفات الدفعات (tools/bank/batches/*.json) بالسكريبت
-- tools/bank/apply-bilingual.mjs، والتستات بتضمن إن مفيش مسألة نص-نص.

alter table public.problems
  add column if not exists statement_en     text,
  add column if not exists input_format_en  text,
  add column if not exists output_format_en text,
  add column if not exists constraints_en   text[];

alter table public.problem_tests
  add column if not exists explanation_ar text,
  add column if not exists explanation_en text;

comment on column public.problems.statement_en is 'English statement (Markdown). NULL = لسه ماترجمتش.';
comment on column public.problems.input_format_en is 'English input format. NULL = لسه ماترجمتش.';
comment on column public.problems.output_format_en is 'English output format. NULL = لسه ماترجمتش.';
comment on column public.problems.constraints_en is 'English constraints — نفس ترتيب وعدد constraints.';
comment on column public.problem_tests.explanation_ar is 'شرح المثال بالعربي (اختياري، للأمثلة بس).';
comment on column public.problem_tests.explanation_en is 'شرح المثال بالإنجليزي (اختياري، للأمثلة بس).';

-- مسألة نص-نص ممنوعة: يا كل حقول الإنجليزي موجودة، يا مفيش ولا واحد منهم.
-- من غير القيد ده ترجمة ناقصة بتعدي، والواجهة بتعرض بيان إنجليزي مبتور للفريق.
alter table public.problems drop constraint if exists problems_bilingual_complete;
alter table public.problems add constraint problems_bilingual_complete check (
  (
    statement_en is null
    and input_format_en is null
    and output_format_en is null
    and constraints_en is null
  )
  or (
    statement_en is not null and length(btrim(statement_en)) >= 10
    and input_format_en is not null and length(btrim(input_format_en)) > 0
    and output_format_en is not null and length(btrim(output_format_en)) > 0
    and constraints_en is not null
    -- نفس عدد القيود: قيد إنجليزي ناقص معناه مسألة بحدود مختلفة للفريق الإنجليزي.
    and coalesce(array_length(constraints_en, 1), 0) = coalesce(array_length(constraints, 1), 0)
  )
);

-- شرح مثال عربي من غير شرح إنجليزي = نص ناقص بيظهر للفريق الإنجليزي فاضي.
alter table public.problem_tests drop constraint if exists problem_tests_explanation_pair;
alter table public.problem_tests add constraint problem_tests_explanation_pair check (
  explanation_ar is null or explanation_en is not null
);
