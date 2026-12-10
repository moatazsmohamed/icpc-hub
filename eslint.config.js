import globals from 'globals';

// حارس أخطاء الـbuild: rollup بيسيب أي اسم مش مستورد كـglobal بدل ما يفشل،
// فالغلطة بتوصل المستخدم كـ«X is not defined» جوه الصفحة (حصلت مرتين:
// lazyWithRetry و contestForProblem). القاعدة دي بتمسكها في الـCI.
export default [
  {
    files: ['src/**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    // react-hooks مش متثبت في المشروع، بس الملفات فيها تعليقات eslint-disable
    // ليه. بنسجّل القاعدة كـno-op عشان التعليقات تتحل بدون أخطاء.
    plugins: {
      'react-hooks': { rules: { 'exhaustive-deps': { create: () => ({}) } } },
    },
    rules: {
      'no-undef': 'error',
      // الملفات فيها تعليقات eslint-disable لقيود react-hooks اللي مش متثبتة هنا.
      'react-hooks/exhaustive-deps': 'off',
    },
  },
];
