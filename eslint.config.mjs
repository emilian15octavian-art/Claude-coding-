// Static bug finder for the hand-written JavaScript (worker, admin page, tools). Rules are limited to real defects:
// undefined names, unreachable code, duplicate keys, bad comparisons. Style is not checked.
import globals from 'globals';
const bugs = {
  'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error', 'no-func-assign': 'error', 'no-import-assign': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error',
  'no-unsafe-negation': 'error', 'no-unsafe-finally': 'error', 'no-unsafe-optional-chaining': 'error', 'use-isnan': 'error', 'valid-typeof': 'error',
  'no-const-assign': 'error', 'no-redeclare': 'error', 'no-compare-neg-zero': 'error', 'no-cond-assign': ['error', 'except-parens'],
  'no-constant-binary-expression': 'error', 'no-loss-of-precision': 'error', 'no-sparse-arrays': 'error', 'no-unused-private-class-members': 'error',
  'no-invalid-regexp': 'error', 'no-misleading-character-class': 'error', 'no-async-promise-executor': 'error', 'getter-return': 'error',
  'no-setter-return': 'error', 'no-obj-calls': 'error', 'no-new-native-nonconstructor': 'error', 'no-this-before-super': 'error', 'constructor-super': 'error',
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
};
export default [
  { ignores: ['dist/**', 'node_modules/**', 'reports/**', '.astro/**', 'public/tools/clipper/vendor/**', 'public/admin/vendor/**', 'public/sw.js'] },
  { files: ['worker/**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.serviceworker, ...globals.browser, crypto: 'readonly' } }, rules: bugs },
  { files: ['public/**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, FFmpegWASM: 'readonly', FFmpegUtil: 'readonly', ClipFast: 'readonly', ClipBuild: 'readonly', ClipLooks: 'readonly', module: 'writable', globalThis: 'readonly' } }, rules: bugs },
  { files: ['public/admin/templates.js', 'public/admin/tray.js', 'public/admin/menu.js', 'public/admin/connections.js', 'public/admin/lyric-studio.js', 'public/**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser } }, rules: bugs },
  { files: ['public/admin/sw-admin.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.serviceworker } }, rules: bugs },
  { files: ['public/admin/sr-worker.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.worker } }, rules: bugs },
  { files: ['scripts/**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } }, rules: bugs },
];
