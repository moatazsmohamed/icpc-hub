/**
 * لغات المحرر — الاسم اللي بيتعرض للمستخدم بس.
 *
 * الملف ده منفصل عن `components/CodeEditor.jsx` عن قصد: صفحات زي حل المسألة
 * بتحتاج تعرض اسم اللغة قبل ما تحمّل المحرر نفسه (CodeMirror + حزم اللغات
 * ~600KB). لو الأسماء كانت جوه ملف المحرر، أي استيراد ليها كان بيسحب
 * المحرر كله معاه.
 */
export const languages = {
  cpp: { label: 'C++17' },
  python: { label: 'Python 3' },
  java: { label: 'Java 17' },
};

export const languageKeys = Object.keys(languages);
