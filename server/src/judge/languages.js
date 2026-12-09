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
    // pin = النسخة اللي بنحكم بيها. لو اتشالت من الخدمة العامة، بنرجع لأحدث نسخة.
    judge0: { namePattern: /^C\+\+ \(GCC/, pin: 'C++ (GCC 14.1.0)' },
  },
  python: {
    label: 'Python 3',
    dockerImage: 'icpc-judge-python:latest',
    fileName: 'main.py',
    piston: { language: 'python', fallbackVersion: '3.10.0' },
    judge0: { namePattern: /^Python \(3/, pin: 'Python (3.13.2)' },
  },
  java: {
    label: 'Java 17',
    dockerImage: 'icpc-judge-java:latest',
    fileName: 'Main.java',
    piston: { language: 'java', fallbackVersion: '15.0.2' },
    judge0: { namePattern: /^Java \((OpenJDK|JDK)/, pin: 'Java (JDK 17.0.6)' },
  },
});

export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGES);

export function assertLanguage(language) {
  if (!LANGUAGES[language]) throw new Error(`لغة غير مدعومة: ${language}`);
  return LANGUAGES[language];
}
