/**
 * نقطة دخول Vercel: نفس تطبيق Express بالحرف، من غير listen.
 *
 * الملف ده ما بيغيّرش أي سلوك — بياخد `createApp()` زي ما هو ويسلّمه
 * لـ Vercel كـ handler. التشغيل المحلي بيفضل من `src/index.js`.
 */
import { createApp } from '../src/app.js';

const app = createApp();

export default app;
