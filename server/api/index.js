/**
 * نقطة دخول Vercel: نفس تطبيق Express بالحرف، من غير listen.
 *
 * الملف ده ما بيغيّرش أي سلوك — بياخد `createApp()` زي ما هو ويسلّمه
 * لـ Vercel كـ handler. التشغيل المحلي بيفضل من `src/index.js`.
 */
// الرصد أول سطر: على Vercel الدالة دي هي اللي بتشغّل التطبيق (مش src/index.js)،
// فلازم Sentry يتظبط قبل أي استيراد تاني.
import '../src/instrument.js';
import { createApp } from '../src/app.js';

const app = createApp();

export default app;
