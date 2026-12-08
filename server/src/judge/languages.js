/**
 * اللغات المدعومة وربطها بالصور والـ runtimes.
 * أسماء الصور بتتبني من judge/build-images.sh على الـ VPS.
 */
export const LANGUAGES = Object.freeze({
  cpp: {
    label: 'C++17',
    dockerImage: 'icpc-judge-cpp:latest',
    fileName: 'main.cpp',
    piston: { language: 'c++', fallbackVersion: '10.2.0' },
    // Judge0: الاسم بيتقرا من /languages وقت التشغيل، وأحدث نسخة هي اللي بتتختار.
    judge0: { namePattern: /^C\+\+ \(GCC/ },
  },
  python: {
    label: 'Python 3',
    dockerImage: 'icpc-judge-python:latest',
    fileName: 'main.py',
    piston: { language: 'python', fallbackVersion: '3.10.0' },
    judge0: { namePattern: /^Python \(3/ },
  },
  java: {
    label: 'Java 17',
    dockerImage: 'icpc-judge-java:latest',
    fileName: 'Main.java',
    piston: { language: 'java', fallbackVersion: '15.0.2' },
    judge0: { namePattern: /^Java \((OpenJDK|JDK)/ },
  },
});

export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGES);

export function assertLanguage(language) {
  if (!LANGUAGES[language]) throw new Error(`لغة غير مدعومة: ${language}`);
  return LANGUAGES[language];
}
