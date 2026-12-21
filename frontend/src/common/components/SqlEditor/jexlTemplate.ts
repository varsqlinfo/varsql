import * as monaco from 'monaco-editor/editor/editor.api';

/**
 * 사용자 템플릿(JEXL 템플릿) 문법 색칠. 서버(UserTemplateFactory)가 실행한다.
 * - ${식} : 값 출력
 * - 0열의 $$ 줄 : 스크립트(if / for / var)
 * - \#{ \${ : 글자 그대로
 */
export const JEXL_TEMPLATE_LANGUAGE = 'jexl-template';

const KEYWORDS = ['if', 'else', 'for', 'while', 'do', 'var', 'let', 'const', 'return', 'break', 'continue', 'function', 'true', 'false', 'null', 'empty', 'size', 'and', 'or', 'not', 'eq', 'ne', 'lt', 'gt', 'le', 'ge'];

/** 식(${ } 안, $$ 줄)에 쓰는 규칙 */
const EXPRESSION_RULES: monaco.languages.IMonarchLanguageRule[] = [
  [/'([^'\\]|\\.)*'/, 'string'],
  [/"([^"\\]|\\.)*"/, 'string'],
  [/\d+(\.\d+)?/, 'number'],
  [/h:[a-z_]\w*/i, 'type.identifier'],
  [/[a-z_]\w*/i, { cases: { '@keywords': 'keyword', '@default': 'identifier' } }],
];

if (!monaco.languages.getLanguages().some((item) => item.id === JEXL_TEMPLATE_LANGUAGE)) {
  monaco.languages.register({ id: JEXL_TEMPLATE_LANGUAGE, aliases: ['JEXL template'] });
  monaco.languages.setMonarchTokensProvider(JEXL_TEMPLATE_LANGUAGE, {
    keywords: KEYWORDS,
    tokenizer: {
      root: [
        // 스크립트 줄은 줄 끝에서 끝난다
        [/^\$\$/, { token: 'keyword', next: '@script' }],
        [/\\[#$]\{/, 'string.escape'],
        [/[$#]\{/, { token: 'delimiter.bracket', next: '@expression' }],
        [/[^$#\\]+/, ''],
        [/./, ''],
      ],
      script: [
        // 줄 끝에서 root 로 돌아간다
        [/$/, { token: '', next: '@pop' }],
        ...EXPRESSION_RULES,
        [/[^\s'"\w]/, 'delimiter'],
        [/\s+/, ''],
      ],
      expression: [
        [/\}/, { token: 'delimiter.bracket', next: '@pop' }],
        [/\{/, { token: 'delimiter', next: '@push' }],
        ...EXPRESSION_RULES,
        [/[^\s'"\w{}]/, 'delimiter'],
        [/\s+/, ''],
      ],
    },
  });
  monaco.languages.setLanguageConfiguration(JEXL_TEMPLATE_LANGUAGE, {
    brackets: [['{', '}'], ['(', ')'], ['[', ']']],
    autoClosingPairs: [{ open: '{', close: '}' }, { open: '(', close: ')' }, { open: '[', close: ']' }, { open: '\'', close: '\'' }, { open: '"', close: '"' }],
  });
}
