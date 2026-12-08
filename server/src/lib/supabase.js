/**
 * عميلين Supabase، والفرق بينهم هو أهم سطر أمني في الملف ده:
 *
 *   supabaseAdmin  ← مفتاح service_role. بيتخطى RLS. ممنوع يطلع للفرونت إند،
 *                    وممنوع يتسجل في أي لوج، وبيستخدم في: كتابة submissions،
 *                    قراءة التستات المخفية، وأي عملية إدارية.
 *
 *   supabaseAuth   ← مفتاح anon. بيستخدم في تسجيل الدخول والتسجيل بس،
 *                    عشان Supabase Auth يطبق حدوده هو (rate limit, تأكيد إيميل…).
 */
import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

const base = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { headers: { 'x-application-name': 'icpc-hub-api' } },
};

export const supabaseAdmin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, base);
export const supabaseAuth = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, base);

/**
 * قراءة كل الصفوف من استعلام، صفحة ورا صفحة.
 *
 * PostgREST بيرجّع 1000 صف كحد أقصى في الرد الواحد (max-rows)، وبيقصّ الباقي
 * من غير أي خطأ. أي عدّ أو تجميع على جدول أكبر من كده لازم يتقري على صفحات،
 * وإلا الأرقام بتطلع ناقصة وتبان كأنها صح.
 *
 * makeQuery لازم يرجّع استعلام جديد في كل نداء، ومرتّب بترتيب فريد (زي id)
 * عشان الصفحات ما تكررش صفوف ولا تسيب صفوف.
 */
export async function selectAllRows(makeQuery, { pageSize = 1000, maxPages = 500 } = {}) {
  const rows = [];
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize;
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  return rows;
}

/** بيحوّل كود خطأ Postgres لرد HTTP مفهوم من غير ما نسرب تفاصيل القاعدة. */
export function mapDbError(error) {
  const code = String(error?.code ?? '');
  if (code === '23505') return { status: 409, code: 'conflict' };          // unique_violation
  if (code === '23503') return { status: 400, code: 'bad_reference' };     // foreign_key_violation
  if (code === '23514' || code === '23502' || code === '22P02') {
    return { status: 400, code: 'invalid_input' };                          // check / not null / bad cast
  }
  if (code === '42501') return { status: 403, code: 'forbidden' };          // insufficient_privilege (RLS)
  if (code === 'PGRST116') return { status: 404, code: 'not_found' };       // no rows
  return { status: 500, code: 'internal_error' };
}
