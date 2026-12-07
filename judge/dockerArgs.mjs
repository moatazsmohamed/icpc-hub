/**
 * dockerArgs.mjs — أعلام `docker run` لكل تسليم، في دالة نقية لوحدها.
 *
 * ليه ملف منفصل؟ عشان الأعلام دي هي العزل نفسه: أي حد يعدّل فيها لازم اختبار
 * يمسك التغيير. الدالة هنا بتترجع مصفوفة وسائط عادية، فاختبار الوحدة بيقدر
 * يتأكد من كل علم من غير ما يكون فيه Docker على الجهاز أصلًا.
 *
 * قواعد ثابتة:
 *   • مفيش شبكة (--network none) ومفيش نظام ملفات للكتابة (--read-only).
 *   • كل الكابابيليتي مقفولة (--cap-drop ALL) ومفيش أي --cap-add: الحاوية
 *     بتشتغل بمستخدم غير root (--user 65534:65534)، فمش محتاجة أي صلاحية
 *     إضافية. الـ runner بيبني وينفّذ في /tmp (tmpfs) بس.
 *   • no-new-privileges: حتى لو فيه ملف setuid جوه الصورة، مش هيرفع الصلاحية.
 *   • حدود موارد: ذاكرة، معالج، عدد عمليات، عدد ملفات مفتوحة، IPC مقفول.
 *
 * المستخدم 65534 = nobody في صور Debian (gcc:13، python:3.12-slim).
 * لو الصورة اتغيّرت لمستخدم تاني، غيّره من JUDGE_RUN_AS.
 */

export const DEFAULT_RUN_AS = '65534:65534';

export function dockerArgs({ name, image, memMb, runAs = process.env.JUDGE_RUN_AS || DEFAULT_RUN_AS }) {
  if (!name || !image) throw new Error('dockerArgs محتاج name و image');
  const memory = `${Number(memMb) + 512}m`; // هامش للكومبايلر فوق حد المسألة
  return [
    'run',
    '--rm',
    '--interactive',
    '--name', name,
    '--user', runAs,                            // مش root: مفيش setuid ولا كتابة على ملفات الحاوية
    '--network', 'none',                        // مفيش شبكة خالص
    '--memory', memory,
    '--memory-swap', memory,                    // مفيش swap
    '--cpus', '0.5',                            // نص معالج
    '--read-only',                              // نظام ملفات للقراءة فقط
    '--tmpfs', '/tmp:rw,nosuid,nodev,size=128m', // المجلد المؤقت الوحيد
    '--security-opt', 'no-new-privileges',
    '--cap-drop', 'ALL',                        // كل الكابابيليتي مقفولة، ومفيش --cap-add
    '--pids-limit', '64',
    '--ulimit', 'nofile=128:128',
    '--ipc', 'none',
    '--env', 'HOME=/tmp',
    '--env', 'TMPDIR=/tmp',
    image,
  ];
}
