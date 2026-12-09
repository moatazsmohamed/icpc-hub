/**
 * تحقق حي من محرك التصحيح على ce.judge0.com — بنفس كود الإنتاج
 * (runOnJudge0 + effectiveLimits)، من غير أي نشر.
 */
import { runOnJudge0 } from '../src/judge/judge0.js';
import { effectiveLimits } from '../src/judge/limits.js';

const sumTests = [
  { input: '2 3\n', expected_output: '5\n', is_sample: true },
  { input: '10 20\n', expected_output: '30\n', is_sample: false },
];

const cases = [
  {
    name: 'cpp صح',
    language: 'cpp',
    code: '#include <cstdio>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a+b);}',
    tests: sumTests,
    base: 2000,
    expect: 'all-pass',
  },
  {
    name: 'python صح',
    language: 'python',
    code: 'a, b = map(int, input().split())\nprint(a + b)',
    tests: sumTests,
    base: 2000,
    expect: 'all-pass',
  },
  {
    name: 'java صح',
    language: 'java',
    code: 'import java.util.*;\npublic class Main{public static void main(String[] x){Scanner s=new Scanner(System.in);System.out.println(s.nextLong()+s.nextLong());}}',
    tests: sumTests,
    base: 2000,
    expect: 'all-pass',
  },
  {
    name: 'cpp جواب غلط',
    language: 'cpp',
    code: '#include <cstdio>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a-b);}',
    tests: sumTests,
    base: 2000,
    expect: 'wrong',
  },
  {
    name: 'cpp خطأ ترجمة',
    language: 'cpp',
    code: 'int main( { return 0; }',
    tests: sumTests,
    base: 2000,
    expect: 'compile',
  },
  {
    name: 'python حلقة لا نهائية (حد المسألة 1 ثانية → 3 ثواني لبايثون)',
    language: 'python',
    code: 'while True:\n    pass',
    tests: [sumTests[0]],
    base: 1000,
    expect: 'time_limit',
  },
];

let failures = 0;
for (const c of cases) {
  const limits = effectiveLimits({ language: c.language, time_limit_ms: c.base, memory_limit_mb: 256 });
  const started = Date.now();
  let out;
  try {
    out = await runOnJudge0({
      language: c.language,
      code: c.code,
      tests: c.tests,
      time_limit_ms: limits.time_limit_ms,
      memory_limit_mb: limits.memory_limit_mb,
    });
  } catch (err) {
    console.log(`✗ ${c.name}: رمى خطأ ${err.code ?? ''} ${err.message}`);
    failures += 1;
    continue;
  }
  const statuses = out.status === 'compilation_error' ? ['compilation_error'] : out.tests.map((t) => t.status);
  const ok =
    c.expect === 'all-pass'
      ? out.status === 'ok' && statuses.every((s) => s === 'pass')
      : c.expect === 'wrong'
        ? statuses.includes('wrong_answer')
        : c.expect === 'compile'
          ? out.status === 'compilation_error'
          : statuses.includes('time_limit');
  if (!ok) failures += 1;
  console.log(
    `${ok ? '✓' : '✗'} ${c.name}: status=${out.status} tests=[${statuses.join(',')}] ` +
      `limit=${limits.time_limit_ms}ms mem=${limits.memory_limit_mb}MB ` +
      `times=${out.tests.map((t) => t.time_ms).join('/')}ms (${Date.now() - started}ms للنداء)`,
  );
}

console.log(failures ? `\nفشل ${failures} من ${cases.length}` : `\n${cases.length}/${cases.length} عدّت على المحرك الحي`);
process.exit(failures ? 1 : 0);
