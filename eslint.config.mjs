import tseslint from 'typescript-eslint'
export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/build/**'] },
  { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tseslint.parser },
    rules: { 'no-debugger': 'error', 'no-constant-condition': ['error', { checkLoops: 'none' }], 'no-return-assign': ['error', 'except-parens'] } },
]
