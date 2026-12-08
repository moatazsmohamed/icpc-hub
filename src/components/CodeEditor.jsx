import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';

const languages = {
  cpp: { label: 'C++17', ext: cpp() },
  python: { label: 'Python 3', ext: python() },
  java: { label: 'Java 17', ext: java() },
};

/**
 * محرر الكود: CodeMirror 6 (خفيف على الحزمة وبيدعم تلوين الصيغة).
 * الكود دايمًا LTR حتى لو الصفحة RTL.
 */
export default function CodeEditor({ value, onChange, language = 'cpp', height = '330px' }) {
  const theme = EditorView.theme({
    '&': { backgroundColor: 'transparent', fontSize: '13px' },
    '.cm-content': { caretColor: '#22D3AE' },
    '.cm-cursor': { borderLeftColor: '#22D3AE' },
    '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(34,211,174,0.18) !important' },
  });

  return (
    <div className="editor-host">
      <CodeMirror
        value={value}
        height={height}
        theme={oneDark}
        extensions={[languages[language]?.ext || [], theme]}
        onChange={onChange}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: true,
          highlightActiveLineGutter: false,
          bracketMatching: true,
          closeBrackets: true,
          autocompletion: false,
          searchKeymap: false,
        }}
      />
    </div>
  );
}

export { languages };
