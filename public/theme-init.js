// يتحمّل في <head> قبل أي رسم: لو المستخدم اختار الوضع الفاتح نطبّقه فورًا (من غير وميض).
// الوضع الداكن هو الافتراضي فمفيش حاجة تتعمل غيره.
(function () {
  try {
    if (window.localStorage.getItem('icpc.theme') === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    }
    // اللغة في sessionStorage (العربي هو الافتراضي لكل زيارة جديدة)، الوضع في localStorage.
    if (window.sessionStorage.getItem('icpc.lang') === 'en') {
      document.documentElement.lang = 'en';
      document.documentElement.dir = 'ltr';
    }
  } catch (e) {
    /* التخزين مقفول: بنفضل على الداكن */
  }
})();
