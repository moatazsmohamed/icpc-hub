/**
 * قواعد وحدة المجتمع — دوال نقيّة (من غير داتابيز) عشان تتختبر لوحدها.
 *
 * القواعد:
 *   • أي مستخدم مسجّل يسأل على أي مسألة ويرد على أي سؤال.
 *   • الإعلان العام للمدرب والأدمن بس.
 *   • التعديل والحذف لصاحب المنشور، والأدمن يقدر يحذف أي منشور.
 *   • ممنوع أي كتابة على مسألة مقفولة لمسابقة لسه مابدأتش (تسريب حل).
 */

export const POST_BODY_MAX = 4000;
export const ANNOUNCEMENT_TITLE_MAX = 140;

const ROLES_THAT_ANNOUNCE = new Set(['coach', 'admin']);

/** الإعلانات: مدرب أو أدمن بس. */
export function canAnnounce(user) {
  return ROLES_THAT_ANNOUNCE.has(user?.role);
}

/** التعديل والحذف: صاحب المنشور أو الأدمن. */
export function canManagePost({ user, post } = {}) {
  if (!user || !post) return false;
  if (user.role === 'admin') return true;
  return post.author_id === user.id;
}

/** نوع المنشور من المدخلات: رد لو له أب، وإلا سؤال. */
export function postKindFor({ parentId } = {}) {
  return parentId ? 'reply' : 'question';
}

/**
 * المسألة مقفولة على المستخدم ده؟
 * الأدمن بيشوف ويشتغل على كل حاجة حتى أثناء القفل.
 */
export function sealedForUser({ problemId, sealedIds, user } = {}) {
  if (!problemId) return false;
  if (user?.role === 'admin') return false;
  return sealedIds instanceof Set ? sealedIds.has(problemId) : false;
}

/** الشكل اللي بيرجع للواجهة: من غير إيميلات ولا أعمدة داخلية. */
export function publicPost(row) {
  if (!row) return null;
  const author = row.author
    ? {
        id: row.author.id,
        name: row.author.name ?? null,
        handle: row.author.handle ?? null,
        role: row.author.role ?? null,
      }
    : null;
  const deleted = Boolean(row.is_deleted);
  return {
    id: row.id,
    kind: row.kind,
    problem_id: row.problem_id ?? null,
    parent_id: row.parent_id ?? null,
    title: deleted ? null : row.title ?? null,
    body: deleted ? '' : row.body,
    author: deleted ? null : author,
    is_deleted: deleted,
    edited_at: row.edited_at ?? null,
    created_at: row.created_at,
  };
}

/**
 * فيد أحدث النقاشات: أسئلة ظاهرة بس، ومعاها المسألة اللي بتخصها.
 *
 * نفس قواعد القراءة العادية: مفيش منشور محذوف، ومفيش مسألة مقفولة على
 * المستخدم ده (قفل المسابقة لسه مابدأتش)، والشكل بيرجع من publicPost —
 * يعني من غير إيميلات ولا أعمدة داخلية.
 */
export function recentQuestions({ rows = [], problems = [], sealedIds, user } = {}) {
  const byId = new Map((problems ?? []).map((problem) => [problem.id, problem]));
  return (rows ?? [])
    .filter((row) => row && row.kind === 'question' && !row.is_deleted)
    .filter((row) => !sealedForUser({ problemId: row.problem_id, sealedIds, user }))
    .map((row) => {
      const problem = byId.get(row.problem_id) ?? null;
      return {
        ...publicPost(row),
        problem: problem
          ? { id: problem.id, slug: problem.slug ?? null, title: problem.title ?? null }
          : null,
      };
    });
}

/** ترتيب الأسئلة وردودها: كل سؤال ومعاه ردوده مرتّبة بالزمن. */
export function threadFrom(rows = []) {
  const questions = [];
  const byParent = new Map();
  for (const row of rows) {
    if (row.kind === 'reply' && row.parent_id) {
      const list = byParent.get(row.parent_id) ?? [];
      list.push(publicPost(row));
      byParent.set(row.parent_id, list);
    } else if (row.kind === 'question') {
      questions.push(publicPost(row));
    }
  }
  return questions.map((q) => ({ ...q, replies: byParent.get(q.id) ?? [] }));
}
