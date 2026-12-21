// ESLint 설정: 공통 규칙은 @daracl/lint-config 에서 관리한다(varsql-layout 과 같은 설정)
import daracl from '@daracl/lint-config/eslint';
import globals from '@daracl/lint-config/globals';

export default daracl(
  {
    vue: false,
    html: false,
    autoImport: false,
    ignores: ['dist/**', 'node_modules/**', 'vendor/**'],
    browser: ['src/**', 'tests/**'],
    node: ['*.{js,mjs,cjs,ts}'],
    format: {
      quotes: 'single',
      commaDangle: 'always-multiline',
      arrowParens: true,
      quoteProps: 'as-needed',
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
