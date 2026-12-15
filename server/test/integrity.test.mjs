import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIntegrityReport,
  crossAccountClusters,
  behavioralSignals,
  fingerprintKey,
  INTEGRITY_VERSION,
} from '../src/lib/integrity.js';

const BASE = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int n; cin >> n;
  vector<long long> a(n);
  for (int i = 0; i < n; i++) cin >> a[i];
  long long sum = 0;
  for (int i = 0; i < n; i++) sum += a[i];
  cout << sum << endl;
  return 0;
}`;

const LITERAL = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int n; cin >> n;
  vector<long long> a(n);
  for (int i = 0; i < n; i++) cin >> a[i];
  long long sum = 0;
  for (int i = 0; i < n; i++) sum += a[i];
  cout << sum << endl;
  return 0;
}`;

const RENAMED = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int cnt; cin >> cnt;
  vector<long long> arr(cnt);
  for (int idx = 0; idx < cnt; idx++) cin >> arr[idx];
  long long total = 0;
  for (int idx = 0; idx < cnt; idx++) total += arr[idx];
  cout << total << endl;
  return 0;
}`;

const REFORMATTED = `// نفس الحل بس منسّق بشكل تاني خالص
#include <bits/stdc++.h>
using namespace std;
int main(){int n;cin>>n;vector<long long> a(n);
for(int i=0;i<n;i++){cin>>a[i];}
long long sum=0;
for(int i=0;i<n;i++){sum+=a[i];}
cout<<sum<<endl;return 0;}`;

// نفس المسألة بفكرة مختلفة: while + accumulate بدل for يدوي
const PARAPHRASED = `#include <bits/stdc++.h>
using namespace std;
int main(){
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  long long n = 0;
  if (!(cin >> n)) return 0;
  vector<long long> values;
  values.reserve(static_cast<size_t>(n));
  long long idx = 0;
  while (idx < n) { long long v = 0; cin >> v; values.push_back(v); ++idx; }
  long long acc = accumulate(values.begin(), values.end(), 0LL);
  cout << acc << "\\n";
  return 0;
}`;

// كود مولّد بأسلوب تاني: دوال مساعدة وأسماء طويلة وترتيب مختلف
const GENERATED = `#include <iostream>
#include <numeric>
#include <vector>

static long long read_value() {
  long long buffer = 0;
  std::cin >> buffer;
  return buffer;
}

int main() {
  std::ios_base::sync_with_stdio(false);
  long long element_count = read_value();
  std::vector<long long> elements;
  for (long long position = 0; position < element_count; ++position) {
    elements.push_back(read_value());
  }
  const long long total = std::accumulate(elements.cbegin(), elements.cend(), 0LL);
  std::cout << total << '\\n';
  return 0;
}`;

const CONTEST = { id: 'c1', start_time: '2026-12-15T16:00:00.000Z' };

function sub(id, userId, code, extra = {}) {
  return {
    id,
    user_id: userId,
    problem_id: 'p1',
    language: 'cpp',
    code,
    verdict: 'accepted',
    created_at: '2026-12-15T16:30:00.000Z',
    judged_at: '2026-12-15T16:30:05.000Z',
    client_ip: null,
    ...extra,
  };
}

test('التقرير بيرجّع بنية كاملة حتى لو المسابقة فاضية', () => {
  const r = buildIntegrityReport({ contest: CONTEST, submissions: [] });
  assert.equal(r.version, INTEGRITY_VERSION);
  assert.deepEqual(r.counts, { high: 0, medium: 0, low: 0 });
  assert.deepEqual(r.pairs, []);
  assert.match(r.summary_ar, /مفيش/);
});

test('نسخ حرفي بين حسابين → خطورة عالية', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [sub('s1', 'u1', BASE), sub('s2', 'u2', LITERAL)],
  });
  assert.equal(r.pairs.length, 1);
  const [p] = r.pairs;
  assert.equal(p.severity, 'high');
  assert.ok(p.text_score >= 85, `text_score=${p.text_score}`);
  assert.equal(r.counts.high >= 1, true);
});

test('تغيير أسماء المتغيرات مش بيهرّب: البنية عالية والخطورة متوسطة على الأقل', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [sub('s1', 'u1', BASE), sub('s2', 'u2', RENAMED)],
  });
  assert.equal(r.pairs.length, 1);
  const [p] = r.pairs;
  assert.ok(p.structure_score >= 90, `structure_score=${p.structure_score}`);
  assert.ok(['high', 'medium'].includes(p.severity), p.severity);
  assert.ok(p.text_score < 85, 'الأسماء اتغيرت فالنص الحرفي لازم يقل');
});

test('إعادة التنسيق والمسافات والتعليقات مش بتخفّض النتيجة', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [sub('s1', 'u1', BASE), sub('s2', 'u2', REFORMATTED)],
  });
  assert.equal(r.pairs.length, 1);
  assert.ok(r.pairs[0].text_score >= 85, `text_score=${r.pairs[0].text_score}`);
});

test('إعادة صياغة بفكرة مختلفة مش بتتعلّم كنسخ', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [sub('s1', 'u1', BASE), sub('s2', 'u2', PARAPHRASED)],
  });
  assert.deepEqual(r.pairs, []);
});

test('كود مولّد بأسلوب مختلف مش بيتحسب نسخ', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [sub('s1', 'u1', BASE), sub('s2', 'u2', GENERATED)],
  });
  assert.deepEqual(r.pairs, []);
});

test('نفس الحل عند ٣ حسابات → كتلة بصمة واحدة خطورة عالية', () => {
  const clusters = crossAccountClusters([
    sub('s1', 'u1', BASE),
    sub('s2', 'u2', REFORMATTED),
    sub('s3', 'u3', BASE),
  ]);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].user_ids.length, 3);
  assert.ok(fingerprintKey(BASE, 'cpp'));
});

test('نفس الـIP لأكتر من حساب → إشارة متوسطة', () => {
  const { findings } = behavioralSignals({
    submissions: [
      sub('s1', 'u1', BASE, { client_ip: '41.32.1.9' }),
      sub('s2', 'u2', PARAPHRASED, { client_ip: '41.32.1.9' }),
    ],
    contestStart: CONTEST.start_time,
  });
  const shared = findings.filter((f) => f.kind === 'shared_ip');
  assert.equal(shared.length, 1);
  assert.equal(shared[0].severity, 'medium');
  assert.deepEqual(shared[0].user_ids.sort(), ['u1', 'u2']);
});

test('تسليمات متزامنة بتقوّي الحكم على التشابه البنيوي', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [
      sub('s1', 'u1', BASE, { created_at: '2026-12-15T16:30:00.000Z' }),
      sub('s2', 'u2', RENAMED, { created_at: '2026-12-15T16:30:20.000Z' }),
    ],
  });
  assert.equal(r.pairs.length, 1);
  assert.equal(r.pairs[0].corroborated, true);
  assert.equal(r.pairs[0].severity, 'high');
});

test('زمن حل غير طبيعي ومعدل تسليم بيتسجلوا كإشارات منخفضة', () => {
  const subs = [];
  for (let i = 0; i < 8; i += 1) {
    subs.push(
      sub(`r${i}`, 'u1', PARAPHRASED, {
        created_at: `2026-12-15T16:00:${String(i * 2).padStart(2, '0')}.000Z`,
        judged_at: `2026-12-15T16:00:${String(i * 2 + 1).padStart(2, '0')}.000Z`,
      }),
    );
  }
  const { findings } = behavioralSignals({ submissions: subs, contestStart: CONTEST.start_time });
  assert.ok(findings.some((f) => f.kind === 'fast_solve'));
  assert.ok(findings.some((f) => f.kind === 'submission_rate'));
});

test('الفرز بيبدأ بالأعلى خطورة', () => {
  const r = buildIntegrityReport({
    contest: CONTEST,
    submissions: [
      sub('s1', 'u1', BASE, { client_ip: '1.1.1.1' }),
      sub('s2', 'u2', LITERAL, { client_ip: '1.1.1.1' }),
      sub('s3', 'u3', PARAPHRASED, { client_ip: '1.1.1.1' }),
    ],
  });
  const sev = [...r.pairs, ...r.findings].map((x) => x.severity);
  const rank = { high: 3, medium: 2, low: 1 };
  const sorted = [...sev].sort((a, b) => rank[b] - rank[a]);
  assert.deepEqual(sev, sorted);
});
