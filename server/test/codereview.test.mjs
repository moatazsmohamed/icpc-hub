import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateComplexity, styleNotes, generateReview, stripNoise } from '../src/lib/codereview.js';

test('بيشيل التعليقات والنصوص قبل التحليل', () => {
  const stripped = stripNoise('// for loop here\nint x = 1; /* while */ string s = "for";');
  assert.equal(stripped.includes('for loop'), false);
  assert.equal(stripped.includes('while'), false);
});

test('كود بدون حلقات = O(1)', () => {
  const review = estimateComplexity('int main(){ long long a,b; cin>>a>>b; cout<<a+b; }', 'cpp');
  assert.match(review.time_complexity, /O\(1\)/);
});

test('حلقة واحدة = O(n)', () => {
  const code = 'int main(){ int n; cin>>n; long long s=0; for(int i=0;i<n;i++){ s+=i; } cout<<s; }';
  assert.match(estimateComplexity(code, 'cpp').time_complexity, /O\(n\)/);
});

test('حلقتين متداخلتين = O(n²)', () => {
  const code = 'for(int i=0;i<n;i++){ for(int j=0;j<n;j++){ s+=a[i][j]; } }';
  assert.match(estimateComplexity(code, 'cpp').time_complexity, /O\(n²\)/);
});

test('البحث الثنائي = O(log n)', () => {
  const code = 'int l=0, r=n-1; while(l<=r){ int mid=(l+r)/2; if(a[mid]==x) return mid; if(a[mid]<x) l=mid+1; else r=mid-1; }';
  assert.match(estimateComplexity(code, 'cpp').time_complexity, /O\(log n\)/);
});

test('الفرز = O(n log n)', () => {
  const code = 'sort(a.begin(), a.end()); for(int i=0;i<n;i++){ s+=a[i]; }';
  assert.match(estimateComplexity(code, 'cpp').time_complexity, /O\(n log n\)/);
});

test('استدعاء ذاتي بدون memo = تحذير تعقيد أسّي', () => {
  const code = 'long long fib(int n){ if(n<2) return n; return fib(n-1)+fib(n-2); }';
  const review = estimateComplexity(code, 'cpp');
  assert.match(review.time_complexity, /2\^n/);
  assert.equal(review.metrics.recursive, true);
});

test('استدعاء ذاتي مع memo = O(n)', () => {
  const code = 'long long fib(int n){ if(n<2) return n; if(memo[n]) return memo[n]; return memo[n]=fib(n-1)+fib(n-2); }';
  assert.match(estimateComplexity(code, 'cpp').time_complexity, /O\(n\)/);
});

test('ملاحظات الأداء في C++: مفيش تسريع إدخال', () => {
  const notes = styleNotes('int main(){ int n; cin>>n; cout<<n; }', 'cpp');
  assert.ok(notes.some((n) => /sync_with_stdio/.test(n.text)));
});

test('ملاحظات Java: Scanner بطيء', () => {
  const notes = styleNotes('Scanner sc = new Scanner(System.in); int n = sc.nextInt();', 'java');
  assert.ok(notes.some((n) => /Scanner/.test(n.text)));
});

test('حلقة while(true) من غير break = خطر', () => {
  const notes = styleNotes('while(true){ x++; }', 'cpp');
  assert.ok(notes.some((n) => n.level === 'خطر'));
});

test('كود نضيف = مفيش ملاحظات', () => {
  const notes = styleNotes(
    'int main(){ ios::sync_with_stdio(false); long long a,b; cin>>a>>b; cout<<a+b; }',
    'cpp',
  );
  assert.equal(notes.length, 1);
  assert.equal(notes[0].level, 'تمام');
});

test('generateReview بيرجّع الشكل اللي الواجهة بتقراه', () => {
  const review = generateReview({ code: 'int main(){ return 0; }', language: 'cpp' });
  assert.equal(review.enabled, true);
  assert.equal(review.generated_by, 'static-analyzer');
  assert.ok(review.time_complexity);
  assert.ok(review.space_complexity);
  assert.ok(Array.isArray(review.notes));
});
