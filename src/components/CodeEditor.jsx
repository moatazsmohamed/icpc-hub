import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';

import { languages as languageMeta } from '../lib/languages.js';

// الامتدادات (حزم اللغات) بتتحمّل مع المحرر نفسه، مش مع أي صفحة بتستورد الأسماء.
const languages = {
  cpp: { ...languageMeta.cpp, ext: cpp() },
  python: { ...languageMeta.python, ext: python() },
  java: { ...languageMeta.java, ext: java() },
};

/**
 * الثيم ثابت للمحرر كله. كان بيتعمل جوه الكومبوننت، فكان بيتولد أوبجكت جديد
 * مع كل render — والـ@uiw/react-codemirror بيعمل reconfigure للمحرر كل مرة
 * تتغير فيها الـextensions أو الثيم بالهوية. يعني كان بيعيد ضبط المحرر مع كل
 * حرف بيتكتب، وأثناء لصق كود طويل كان اللصق بيتقطع ويتلخبط (مسافات زيادة في
 * أول السطور). دلوقتي بيتعمل مرة واحدة.
 */
const basicSetup = {
  lineNumbers: true,
  foldGutter: false,
  highlightActiveLine: true,
  highlightActiveLineGutter: false,
  bracketMatching: true,
  closeBrackets: true,
  autocompletion: false,
  searchKeymap: false,
};

const editorTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent', fontSize: '13px' },
  '.cm-content': { caretColor: '#22D3AE' },
  '.cm-cursor': { borderLeftColor: '#22D3AE' },
  '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(34,211,174,0.18) !important' },
});

/**
 * محرر الكود: CodeMirror 6 (خفيف على الحزمة وبيدعم تلوين الصيغة).
 * الكود دايمًا LTR حتى لو الصفحة RTL.
 *
 * مهم: الصفحة اللي بتستخدمه لازم تدّيه `key={language}` — كده تغيير اللغة
 * بيعمل mount لمحرر جديد بالكود بتاع اللغة دي، بدل ما المحرر يفضل شايل نص
 * لغة تانية والـvalue يتغيّر تحته.
 */
export default function CodeEditor({ value, onChange, language = 'cpp', height = '440px' }) {
  const extensions = useMemo(
    () => [languages[language]?.ext || [], editorTheme],
    [language],
  );

  return (
    <div className="editor-host">
      <CodeMirror
        value={value}
        height={height}
        theme={oneDark}
        extensions={extensions}
        onChange={onChange}
        basicSetup={basicSetup}
      />
    </div>
  );
}

export { languages };
