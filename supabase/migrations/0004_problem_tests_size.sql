-- =============================================================================
-- 0004 — رفع حد حجم تستات المسائل من 256KB لـ 1MB
--
-- ليه؟ بنك المسائل فيه 11 تست (في 6 مسائل) أكبر من 262144 بايت في
-- input أو expected_output — أكبرهم cable-network #11 بحجم ~1MB. القيد
-- القديم في 0001 كان بيمنع استيرادها، فالمسائل دي كانت بتستورد بتستات ناقصة.
--
-- الحد الجديد 1048576 بايت لكل من input و expected_output. لسه موجود عشان
-- يمنع صف ضخم يقفل الداتابيز، بس بيسمح بالتستات الكبيرة الحقيقية.
-- =============================================================================

alter table public.problem_tests
  drop constraint if exists problem_tests_size;

alter table public.problem_tests
  add constraint problem_tests_size check (
    octet_length(input) <= 1048576 and octet_length(expected_output) <= 1048576
  );
