import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: [
      'src/**/*.ts',
      'src/main.js',
      'src/physics/**/*.js',
      'src/camera/**/*.js',
      'src/render/staticBatcher.js',
      'src/spider/SpiderController.js',
      'src/spider/locomotion/**/*.js',
      'src/state/SettingsStore.js',
      'src/ui/DemoShell.js',
      'src/ui/debugHud.js',
      'src/world/heroModelManifest.js',
      'src/world/zone1Logic.js',
      'tests/**/*.{js,ts}',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
