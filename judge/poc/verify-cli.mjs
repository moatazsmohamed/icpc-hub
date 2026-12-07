#!/usr/bin/env node
/**
 * verify-cli.mjs — بيشغّل نفس التحقق اللي judge/server.mjs بيستخدم على رد
 * runner، عشان سكربتات الـ PoC (بايثون) تحكم على الرد بنفس منطق السيرفر
 * بدل ما تعمل JSON.parse للسطر الأخير (وده كان بالظبط الثغرة).
 *
 * stdin: {"exitCode":0,"stdout":"...","keyHex":"..."}
 * stdout: {"ok":true,"result":{...}} أو {"ok":false,"reason":"..."}
 */
import { verifyReply } from '../verify.mjs';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch (err) {
    process.stdout.write(JSON.stringify({ ok: false, reason: `bad_input: ${err.message}` }));
    return;
  }
  process.stdout.write(JSON.stringify(verifyReply(input)));
});
