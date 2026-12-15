import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useT } from '../i18n/index.js';
import { adminIntegrityReport, adminListContests } from '../lib/endpoints.js';
import '../styles/adminintegrity.css';

const SEVERITY_STYLE = {
  high: { color: '#ff6b6b', label: 'عالي' },
  medium: { color: '#ffb020', label: 'متوسط' },
  low: { color: '#7aa2f7', label: 'منخفض' },
};

const FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'high', label: 'عالي' },
  { id: 'medium', label: 'متوسط' },
  { id: 'low', label: 'منخفض' },
];

function SeverityPill({ severity }) {
  const style = SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.low;
  return (
    <span
      className="ai-pill"
      style={{ borderColor: style.color, color: style.color }}
    >
      {style.label}
    </span>
  );
}

export default function AdminIntegrity() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const [contests, setContests] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const contestId = params.get('contest') ?? '';
  const filter = params.get('level') ?? 'all';

  useEffect(() => {
    let alive = true;
    adminListContests()
      .then((rows) => {
        if (!alive) return;
        // الـAPI بيرجّع {items: [...]} — بنقبل التلات أشكال عشان الصفحة ما تفضلش فاضية.
        const list = Array.isArray(rows) ? rows : rows?.items ?? rows?.contests ?? [];
        setContests(list);
      })
      .catch(() => alive && setError(t('حصل خطأ')));
    return () => {
      alive = false;
    };
  }, [t]);

  const load = useCallback(
    (id) => {
      if (!id) return;
      setLoading(true);
      setError('');
      adminIntegrityReport(id)
        .then((data) => setReport(data))
        .catch(() => setReport(null))
        .catch(() => {})
        .finally(() => setLoading(false));
    },
    [],
  );

  useEffect(() => {
    load(contestId);
  }, [contestId, load]);

  const cases = useMemo(() => {
    if (!report) return [];
    const rows = [
      ...(report.pairs ?? []).map((p) => ({ ...p, kind: 'code_similarity' })),
      ...(report.findings ?? []),
    ];
    const order = { high: 3, medium: 2, low: 1 };
    return rows
      .filter((r) => filter === 'all' || r.severity === filter)
      .sort((a, b) => (order[b.severity] ?? 0) - (order[a.severity] ?? 0));
  }, [report, filter]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <AppShell>
      <main className="wrap ai-page" dir="rtl">
        <header className="ai-head">
          <div>
            <h1>{t('تقرير الغش')}</h1>
            <p className="muted">
              {t('كل الحالات المشتبهة في مسابقة واحدة، مرتبة بالأعلى خطورة. مفيش أي عقوبة تلقائية — دي مراجعة بشرية.')}
            </p>
          </div>
          <Link className="btn btn-ghost" to="/admin">
            {t('رجوع للوحة الإدارة')}
          </Link>
        </header>

        <div className="ai-controls">
          <label className="ai-field">
            <span>{t('المسابقة')}</span>
            <select
              value={contestId}
              onChange={(e) => setParam('contest', e.target.value)}
            >
              <option value="">{t('اختار مسابقة')}</option>
              {contests.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name ?? c.title ?? c.slug ?? c.id}
                </option>
              ))}
            </select>
          </label>

          <div className="ai-filters" role="group" aria-label={t('فلتر المستوى')}>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip${filter === f.id ? ' chip--on' : ''}`}
                onClick={() => setParam('level', f.id === 'all' ? '' : f.id)}
              >
                {t(f.label)}
              </button>
            ))}
          </div>
        </div>

        {loading && <p className="muted">{t('جاري التحميل…')}</p>}
        {error && <p className="ai-error">{error}</p>}

        {report && (
          <>
            <section className="ai-summary">
              <div className="ai-stat ai-stat--high">
                <b>{report.counts?.high ?? 0}</b>
                <span>{t('عالي')}</span>
              </div>
              <div className="ai-stat ai-stat--medium">
                <b>{report.counts?.medium ?? 0}</b>
                <span>{t('متوسط')}</span>
              </div>
              <div className="ai-stat ai-stat--low">
                <b>{report.counts?.low ?? 0}</b>
                <span>{t('منخفض')}</span>
              </div>
              <div className="ai-stat">
                <b>{report.scanned?.accepted ?? 0}</b>
                <span>{t('حل مقبول اتفحص')}</span>
              </div>
            </section>

            <p className="ai-summary-line">{report.summary_ar}</p>

            {cases.length === 0 ? (
              <p className="muted">{t('مفيش حالات في المستوى ده.')}</p>
            ) : (
              <ul className="ai-list">
                {cases.map((row) => (
                  <li key={`${row.kind}-${(row.submission_ids ?? row.user_ids ?? []).join('-')}`} className="ai-case">
                    <div className="ai-case-head">
                      <SeverityPill severity={row.severity} />
                      <span className="ai-case-kind">{t(kindLabel(row.kind))}</span>
                      {row.corroborated && <span className="ai-badge">{t('مؤيّد بإشارة سلوكية')}</span>}
                    </div>
                    <p className="ai-case-detail">{row.detail_ar}</p>
                    <div className="ai-case-meta">
                      {row.text_score != null && (
                        <span>
                          {t('تشابه نصي')}: <b>{Math.round(row.text_score)}%</b>
                        </span>
                      )}
                      {row.structure_score != null && (
                        <span>
                          {t('تشابه بنيوي')}: <b>{Math.round(row.structure_score)}%</b>
                        </span>
                      )}
                      {(row.submission_ids ?? []).map((sid) => (
                        <Link key={sid} to={`/submissions/${sid}`}>
                          {t('افتح التسليم')} #{sid.slice(0, 8)}
                        </Link>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {!report && !loading && !contestId && (
          <p className="muted">{t('اختار مسابقة عشان يطلع التقرير.')}</p>
        )}
      </main>
    </AppShell>
  );
}

function kindLabel(kind) {
  if (kind === 'code_similarity') return 'تشابه كود';
  if (kind === 'identical_solution') return 'نفس الحل بالحرف';
  if (kind === 'shared_ip') return 'نفس الـIP';
  if (kind === 'fast_solve') return 'زمن حل غير طبيعي';
  if (kind === 'submission_rate') return 'معدل تسليم غير طبيعي';
  return 'إشارة';
}
