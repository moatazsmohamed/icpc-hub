/**
 * Tokenizer خفيف للغات المسابقة (C++ / Python / Java).
 *
 * ليه مش محلل AST حقيقي؟ لأن محلل AST لكل لغة محتاج parser كامل (tree-sitter
 * أو clang)، وده وزن كبير على سيرفر الهاكاثون. اللي بنعمله هنا تحليل لغوي
 * (lexical + structural) بيغطي اللي يهمنا:
 *   • التوكنز الحقيقية (بأسماء المتغيرات) → كشف النسخ الحرفي
 *   • التوكنز المطبَّعة (أسماء → ID) + شكل الأقواس والتحكم → كشف النسخ بعد
 *     تغيير أسماء المتغيرات أو إعادة التنسيق
 *
 * الحد المعروف: مش بنفهم دلالات الكود، فحلين مختلفين لمسألة صغيرة ممكن
 * يتشابهوا بنيويًا. عشان كده النتيجة بتتحول لتقرير لمراجعة بشرية، مش عقوبة.
 */

const KEYWORDS = {
  cpp: new Set(('alignas alignof and asm auto bool break case catch char class const constexpr continue ' +
    'decltype default delete do double else enum explicit export extern false float for friend goto if ' +
    'inline int long mutable namespace new noexcept nullptr operator or private protected public register ' +
    'return short signed sizeof static struct switch template this throw true try typedef typename union ' +
    'unsigned using virtual void volatile while').split(' ')),
  java: new Set(('abstract assert boolean break byte case catch char class const continue default do double ' +
    'else enum extends final finally float for goto if implements import instanceof int interface long ' +
    'native new package private protected public return short static strictfp super switch synchronized ' +
    'this throw throws transient try void volatile while var record').split(' ')),
  python: new Set(('and as assert async await break class continue def del elif else except False finally for ' +
    'from global if import in is lambda None nonlocal not or pass raise return True try while with yield ' +
    'match case print range len int str float list dict set tuple').split(' ')),
};

/** بيشيل الكومنتات بس (النصوص بتفضل زي ما هي). */
export function stripComments(code, language) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i];
    const next = code[i + 1];

    // نصوص
    if (c === '"' || c === "'") {
      const quote = c;
      const triple = code.startsWith(quote.repeat(3), i);
      const delim = triple ? quote.repeat(3) : quote;
      out += delim;
      i += delim.length;
      while (i < n) {
        if (code[i] === '\\') {
          out += code.slice(i, i + 2);
          i += 2;
          continue;
        }
        if (code.startsWith(delim, i)) {
          out += delim;
          i += delim.length;
          break;
        }
        out += code[i];
        i += 1;
      }
      continue;
    }

    if (language === 'python' && c === '#') {
      while (i < n && code[i] !== '\n') i += 1;
      continue;
    }

    if (language !== 'python' && c === '/' && next === '/') {
      while (i < n && code[i] !== '\n') i += 1;
      continue;
    }

    if (language !== 'python' && c === '/' && next === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    out += c;
    i += 1;
  }
  return out;
}

const TOKEN_RE =
  /([A-Za-z_][A-Za-z0-9_]*)|(\d+\.\d+|\d+)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(>>=|<<=|->\*|->|::|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|[+\-*/%=<>!&|^~?:;,.(){}\[\]])|(\s+)|([\s\S])/g;

/** بيرجع [{type, value}] بعد شيل الكومنتات والمسافات. */
export function tokenize(code, language = 'cpp') {
  const cleaned = stripComments(String(code ?? ''), language);
  const keywords = KEYWORDS[language] ?? KEYWORDS.cpp;
  const tokens = [];
  let match;
  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(cleaned)) !== null) {
    const [, ident, num, str, op, space, other] = match;
    if (space) continue;
    if (ident) {
      tokens.push({ type: keywords.has(ident) ? 'keyword' : 'ident', value: ident });
    } else if (num) {
      tokens.push({ type: 'number', value: num });
    } else if (str) {
      tokens.push({ type: 'string', value: str });
    } else if (op) {
      tokens.push({ type: 'punct', value: op });
    } else if (other) {
      tokens.push({ type: 'other', value: other });
    }
  }
  return tokens;
}

/** توكنز حرفية: أسماء المتغيرات والدوال زي ما هي. */
export function literalTokens(tokens) {
  return tokens.map((t) => t.value);
}

/** توكنز مطبَّعة: كل اسم → ID، كل رقم → NUM، كل نص → STR. */
export function normalizedTokens(tokens) {
  return tokens.map((t) => {
    if (t.type === 'ident') return 'ID';
    if (t.type === 'number') return 'NUM';
    if (t.type === 'string') return 'STR';
    return t.value;
  });
}
