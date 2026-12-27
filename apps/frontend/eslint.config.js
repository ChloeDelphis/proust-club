import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Keep styling in CSS Modules and prevent XSS through raw HTML.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name="style"]',
          message: 'Use a CSS Modules class and design tokens instead of inline styles.',
        },
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: 'Render content as React elements: raw HTML can introduce XSS vulnerabilities.',
        },
      ],
      // Generated API types are never imported directly outside src/api/*.ts.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/schema.generated', '**/schema.generated.ts'],
              message: 'Import from src/api/*.ts instead of schema.generated.ts directly.',
            },
          ],
        },
      ],
    },
  },
  {
    // The only module allowed to import the generated schema directly.
    files: ['src/api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
])
