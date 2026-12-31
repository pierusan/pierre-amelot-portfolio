import js from '@eslint/js';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';
import importPlugin from 'eslint-plugin-import';
import unicorn from 'eslint-plugin-unicorn';
import { defineConfig, globalIgnores } from 'eslint/config';

const eslintConfig = defineConfig([
  globalIgnores(['.next/**', '.vercel/**', 'next-env.d.ts']),

  // Not part of next, so adding it here
  js.configs.recommended,

  // Strict Next config
  ...nextVitals,
  ...nextTypescript,

  // Without the plugin itself, which is already declared by the Next config
  { rules: importPlugin.flatConfigs.recommended.rules },
  {
    settings: importPlugin.flatConfigs.typescript.settings,
    rules: importPlugin.flatConfigs.typescript.rules,
  },

  // Trying things out here. Rule-set looks interesting
  // https://github.com/sindresorhus/eslint-plugin-unicorn/tree/main
  unicorn.configs.recommended,

  // Turns off all rules that are unnecessary or might conflict with Prettier
  prettier,

  {
    rules: {
      // Still maybe a good practice for old browsers?
      'react/jsx-no-target-blank': 'error',
      'import/order': ['error'],
      'unicorn/filename-case': [
        'error',
        {
          cases: {
            camelCase: true, // Regular TS
            pascalCase: true, // Components
          },
          ignore: [String.raw`.d.ts$`, 'mdx-components.tsx'],
        },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'unicorn/no-null': 'off',
      'unicorn/no-array-for-each': 'off',
      'unicorn/prefer-global-this': 'off',
      // toReversed and toSorted don't exist in Safari 15
      'unicorn/no-array-reverse': 'off',
      'unicorn/no-array-sort': 'off',
      // TODO: These came with version 7 of the plugin. The effects they report
      // work, and rewriting them could change the animations
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      // Allow some abbreviations to accelerate reading time
      'unicorn/prevent-abbreviations': [
        'error',
        {
          replacements: {
            fn: { function: false },
            props: { properties: false },
            ref: { reference: false },
            refs: { references: false },
            dev: { development: false },
            params: { parameters: false },
          },
        },
      ],
      'react/forbid-component-props': [
        'warn',
        {
          forbid: [
            {
              propName: 'placeholder',
              disallowedFor: ['RemoteImage'],
              message: 'Images should have a blurred placeholder in production',
            },
          ],
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*.css', '!*.module.css'],
              message:
                'Prefer CSS modules or styled-components to raw .css style sheet imports',
            },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
