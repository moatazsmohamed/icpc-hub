import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCodes, classify } from '../src/similarity/index.js';
import { tokenize, stripComments } from '../src/similarity/tokenize.js';

const A = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int n; cin >> n;
  long long sum = 0;
  for (int i = 0; i < n; i++) { int x; cin >> x; sum += x; }
  cout << sum << endl;
  return 0;
}`;

const SAME_REFORMATTED = `// حليتها بنفسي :)
#include <bits/stdc++.h>
using namespace std;
int main(){
    int n;cin>>n;
    long long sum=0;
    for(int i=0;i<n;i++){int x;cin>>x;sum+=x;}
    cout<<sum<<endl;
    return 0;
}`;

const RENAMED = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int count; cin >> count;
  long long total = 0;
  for (int idx = 0; idx < count; idx++) { int value; cin >> value; total += value; }
  cout << total << endl;
  return 0;
}`;

const DIFFERENT = `#include <bits/stdc++.h>
using namespace std;
int main() {
  int n; cin >> n;
  vector<int> a(n);
  for (auto &v : a) cin >> v;
  sort(a.begin(), a.end());
  cout << a[n / 2] << endl;
  return 0;
}`;

test('شيل الكومنتات مع الحفاظ على النصوص', () => {
  const cleaned = stripComments('int x = 1; // شرح-مفروض-يتشال\nstring s = "// نص-جوه-السترينج";', 'cpp');
  assert.ok(!cleaned.includes('شرح-مفروض-يتشال'), 'الكومنت ما اتشالش');
  assert.ok(cleaned.includes('"// نص-جوه-السترينج"'), 'النص اتشال بالغلط');
});

test('Python: # تعليق بيتشال والنص بيفضل', () => {
  const tokens = tokenize('x = 1  # تعليق\n"""doc"""\n', 'python');
  const values = tokens.map((t) => t.value);
  assert.ok(!values.includes('تعليق'));
  assert.ok(values.some((v) => v.includes('doc')));
});

test('نفس الكود بعد إعادة التنسيق = تشابه شبه كامل', () => {
  const scores = compareCodes(A, SAME_REFORMATTED, 'cpp');
  assert.ok(scores.text_score > 90, `text=${scores.text_score}`);
  assert.ok(scores.structure_score > 90, `structure=${scores.structure_score}`);
  assert.equal(classify(scores).flagged, true);
});

test('نفس الحل بأسماء متغيرات مختلفة: البنية عالية والنص أقل', () => {
  const scores = compareCodes(A, RENAMED, 'cpp');
  assert.ok(scores.structure_score > 85, `structure=${scores.structure_score}`);
  assert.ok(scores.text_score < scores.structure_score, 'المفروض النص أقل من البنية');
});

test('حلين مختلفين لنفس المسألة مايتفلاجوش', () => {
  const scores = compareCodes(A, DIFFERENT, 'cpp');
  assert.equal(classify(scores).flagged, false, JSON.stringify(scores));
});

test('كود فاضي مايكسرش الدالة', () => {
  const scores = compareCodes('', '', 'cpp');
  assert.equal(typeof scores.combined_score, 'number');
});

test('تصنيف: نسخ حرفي', () => {
  const v = classify({ text_score: 92, structure_score: 95 });
  assert.equal(v.flagged, true);
  assert.equal(v.reason, 'near_verbatim');
});

test('تصنيف: نفس البنية بأسماء مختلفة', () => {
  const v = classify({ text_score: 45, structure_score: 98 });
  assert.equal(v.flagged, true);
  assert.equal(v.reason, 'same_structure');
});
