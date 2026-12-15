/**
 * تخزين التحديات المباشرة.
 *
 * ترتيب الأولويات:
 *   1) جدول `duels` في Supabase — الوضع الطبيعي، وهو اللي بيدوم عبر إعادة
 *      التشغيل وبين نسخ السيرفر (serverless).
 *   2) ذاكرة العملية — بديل تلقائي لما الجدول لسه مش موجود (migration
 *      `0011_duels.sql` مش متطبق على البيئة دي). التحدي بيفضل شغال بالكامل،
 *      بس حياته بتخلص مع إعادة تشغيل العملية، ومش بيتشارك بين نسختين.
 *
 * ليه البديل التلقائي؟ عشان الميزة ما تكسرش الموقع على بيئة ناقصة migration.
 * في نفس الوقت بنكتب سطر warn مرة واحدة في اللوج يوضّح إن التخزين مؤقت،
 * فمفيش أي التباس في التشغيل.
 *
 * الاختبارات بتشتغل على الذاكرة دايمًا (NODE_ENV=test) عشان تبقى من غير شبكة.
 */
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from './supabase.js';
import { config } from '../config.js';
import { log } from './logger.js';

const TABLE = 'duels';

/** تحدي خلص أو اتلغى بيتمسح من الذاكرة بعد المدة دي. */
const MEMORY_TTL_MS = 2 * 60 * 60 * 1000;

const memory = new Map();
let backend = null; // 'db' | 'memory' | null (لسه مااتقررش)
let warnedAt = 0;

/** أخطاء معناها "الجدول مش موجود" — الحالة الوحيدة اللي بننزل فيها للذاكرة. */
function isMissingTable(error) {
  const code = String(error?.code ?? '');
  const message = String(error?.message ?? '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    /does not exist|Could not find the table|relation .* not found/i.test(message)
  );
}

function memoryEnabled() {
  return config.NODE_ENV === 'test' || config.DUEL_STORE === 'memory';
}

export function duelStoreMode() {
  return backend ?? (memoryEnabled() ? 'memory' : 'unknown');
}

/** للاختبارات بس: تصفير الحالة والذاكرة. */
export function resetDuelStore() {
  memory.clear();
  backend = null;
  warnedAt = 0;
}

function pruneMemory(now = Date.now()) {
  for (const [id, row] of memory) {
    const status = String(row.status ?? '');
    if (status === 'waiting' || status === 'active') continue;
    const stamp = new Date(row.finished_at ?? row.created_at ?? 0).getTime();
    if (Number.isFinite(stamp) && now - stamp > MEMORY_TTL_MS) memory.delete(id);
  }
}

function noteFallback(reason) {
  backend = 'memory';
  const now = Date.now();
  if (now - warnedAt < 60 * 60 * 1000) return;
  warnedAt = now;
  log.warn('duel.store_memory_fallback', { reason });
}

function useDb() {
  if (memoryEnabled()) return false;
  if (backend === 'memory') return false;
  return true;
}

/* ============================ الكتابة والقراءة ============================ */

export async function createDuel(row) {
  const now = new Date().toISOString();
  const record = {
    id: row.id ?? randomUUID(),
    problem_id: row.problem_id,
    host_id: row.host_id,
    guest_id: row.guest_id ?? null,
    status: row.status ?? 'waiting',
    duration_seconds: row.duration_seconds,
    created_at: row.created_at ?? now,
    started_at: row.started_at ?? null,
    ends_at: row.ends_at ?? null,
    finished_at: row.finished_at ?? null,
    winner_id: row.winner_id ?? null,
    result: row.result ?? null,
    finished_reason: row.finished_reason ?? null,
  };

  if (useDb()) {
    const { data, error } = await supabaseAdmin.from(TABLE).insert(record).select('*').single();
    if (!error && data) return data;
    if (!isMissingTable(error)) throw error;
    noteFallback(error?.message ?? 'missing_table');
  }

  memory.set(record.id, record);
  pruneMemory();
  return record;
}

export async function getDuel(id) {
  if (!id) return null;
  if (useDb()) {
    const { data, error } = await supabaseAdmin.from(TABLE).select('*').eq('id', id).maybeSingle();
    if (!error) return data ?? null;
    if (!isMissingTable(error)) throw error;
    noteFallback(error?.message ?? 'missing_table');
  }
  return memory.get(id) ?? null;
}

/**
 * تحديث الصف. `expectStatus` بيخلي التحديث مشروط بالحالة الحالية، عشان
 * طلبين في نفس اللحظة ما يكتبوش نتيجة متضاربة على نفس التحدي.
 */
export async function updateDuel(id, patch, { expectStatus = null } = {}) {
  if (!id) return null;
  if (useDb()) {
    let query = supabaseAdmin.from(TABLE).update(patch).eq('id', id);
    if (expectStatus) query = query.eq('status', expectStatus);
    const { data, error } = await query.select('*').maybeSingle();
    if (!error) return data ?? null;
    if (!isMissingTable(error)) throw error;
    noteFallback(error?.message ?? 'missing_table');
  }

  const current = memory.get(id);
  if (!current) return null;
  if (expectStatus && current.status !== expectStatus) return null;
  const next = { ...current, ...patch };
  memory.set(id, next);
  return next;
}

/** قايمة تحديات بحالة أو أكتر، الأحدث الأول. */
export async function listDuels({ statuses = [], limit = 20 } = {}) {
  const cap = Math.min(Math.max(Number(limit) || 20, 1), 200);

  if (useDb()) {
    let query = supabaseAdmin.from(TABLE).select('*');
    if (statuses.length) query = query.in('status', statuses);
    const { data, error } = await query.order('created_at', { ascending: false }).limit(cap);
    if (!error) return data ?? [];
    if (!isMissingTable(error)) throw error;
    noteFallback(error?.message ?? 'missing_table');
  }

  pruneMemory();
  return [...memory.values()]
    .filter((row) => (statuses.length ? statuses.includes(row.status) : true))
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .slice(0, cap);
}

/** كل تحديات مستخدم معيّن (اللي هو طرف فيها) — لفحص "عندك تحدي شغال؟". */
export async function listDuelsForUser(userId, { statuses = [], limit = 20 } = {}) {
  if (!userId) return [];
  const cap = Math.min(Math.max(Number(limit) || 20, 1), 200);

  if (useDb()) {
    let query = supabaseAdmin.from(TABLE).select('*').or(`host_id.eq.${userId},guest_id.eq.${userId}`);
    if (statuses.length) query = query.in('status', statuses);
    const { data, error } = await query.order('created_at', { ascending: false }).limit(cap);
    if (!error) return data ?? [];
    if (!isMissingTable(error)) throw error;
    noteFallback(error?.message ?? 'missing_table');
  }

  return [...memory.values()]
    .filter((row) => row.host_id === userId || row.guest_id === userId)
    .filter((row) => (statuses.length ? statuses.includes(row.status) : true))
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .slice(0, cap);
}
