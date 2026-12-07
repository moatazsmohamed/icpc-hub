/**
 * الفرق: لوحة المدرب + الانضمام بكود الدعوة.
 *
 * الانضمام بيتم بمفتاح السيرفر بعد التحقق من كود الدعوة، لأن RLS بتمنع
 * أي مستخدم يضيف نفسه لفريق من غير دعوة (وده مقصود).
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { joinTeamSchema, parse } from '../lib/validate.js';
import { forbidden, notFound, conflict } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { log } from '../lib/logger.js';

export const teamsRouter = Router();

async function canViewTeam(user, teamId) {
  if (isAdmin(user)) return true;
  const { data: team } = await supabaseAdmin
    .from('teams')
    .select('coach_id')
    .eq('id', teamId)
    .maybeSingle();
  if (!team) return false;
  if (team.coach_id === user.id) return true;
  const { data: member } = await supabaseAdmin
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
    .eq('user_id', user.id)
    .maybeSingle();
  return Boolean(member);
}

teamsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!(await canViewTeam(req.user, req.params.id))) throw forbidden('مش عضو في الفريق ده');

    const { data: team, error } = await supabaseAdmin
      .from('teams')
      .select('id, name, university, coach_id, created_at')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error) throw error;
    if (!team) throw notFound('الفريق مش موجود');

    const { data: members } = await supabaseAdmin
      .from('team_members')
      .select('user_id, role, joined_at, user:users(id, name, handle)')
      .eq('team_id', team.id);

    const memberIds = (members ?? []).map((m) => m.user_id);
    const stats = new Map();
    if (memberIds.length) {
      const { data: subs } = await supabaseAdmin
        .from('submissions')
        .select('user_id, verdict')
        .in('user_id', memberIds);
      for (const s of subs ?? []) {
        const row = stats.get(s.user_id) ?? { attempts: 0, accepted: 0 };
        row.attempts += 1;
        if (s.verdict === 'accepted') row.accepted += 1;
        stats.set(s.user_id, row);
      }
    }

    res.json({
      team,
      members: (members ?? []).map((m) => {
        const s = stats.get(m.user_id) ?? { attempts: 0, accepted: 0 };
        return {
          ...m,
          solved: s.accepted,
          attempts: s.attempts,
          acceptance: s.attempts ? Math.round((s.accepted / s.attempts) * 100) : null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * الخروج من الفريق.
 *
 * ليه مسار سيرفر بدل ما العميل يمسح الصف بنفسه؟ لأن الـ authenticated مالوش
 * INSERT/UPDATE/DELETE على team_members خلاص (شوف 0002_rls.sql بند 6): لو
 * سيبنا DELETE للعميل، لازم نسيب سياسة عليها، وأي سياسة على الجدول ده بتفتح
 * باب تصعيد. كل الكتابة بقت من هنا بمفتاح السيرفر، وكل واحد بيشيل نفسه بس.
 */
teamsRouter.post('/leave', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('team_members')
      .delete()
      .eq('user_id', req.user.id)
      .select('team_id');
    if (error) throw error;
    if (!data?.length) throw notFound('إنت مش عضو في أي فريق');

    log.info('team.left', { user_id: req.user.id, team_id: data[0].team_id });
    res.json({ left: true, team_id: data[0].team_id });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/join', requireAuth, async (req, res, next) => {
  try {
    const { invite_code } = parse(joinTeamSchema, req.body);

    const { data: team } = await supabaseAdmin
      .from('teams')
      .select('id, name')
      .eq('invite_code', invite_code)
      .maybeSingle();
    if (!team) throw notFound('كود الدعوة غلط');

    const { data: existing } = await supabaseAdmin
      .from('team_members')
      .select('team_id')
      .eq('team_id', team.id)
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (existing) throw conflict('إنت عضو في الفريق ده بالفعل');

    const { error } = await supabaseAdmin
      .from('team_members')
      .insert({ team_id: team.id, user_id: req.user.id, role: 'member' });
    if (error) throw error;

    log.info('team.joined', { user_id: req.user.id, team_id: team.id });
    res.status(201).json({ team_id: team.id, team: team.name });
  } catch (err) {
    next(err);
  }
});
