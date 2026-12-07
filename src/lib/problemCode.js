/**
 * حرف المسألة في المسابقة: 0 → A، 25 → Z، 26 → AA.
 * نفس القاعدة اللي في السيرفر (server/src/lib/admin.js) عشان المعاينة في
 * الواجهة تطابق اللي هيتحفظ.
 */
export function problemCode(index) {
  let n = Number(index);
  if (!Number.isInteger(n) || n < 0) throw new Error('index غير صالح');
  let code = '';
  do {
    code = String.fromCharCode(65 + (n % 26)) + code;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return code;
}
