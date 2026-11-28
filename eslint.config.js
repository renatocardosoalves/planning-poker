// @ts-check
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "playwright-report/**",
      "test-results/**",
      "coverage/**",
      "specs/**",
      ".specify/**",
      ".claude/**",
    ],
  },
  {
    files: ["**/*.{js,ts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: {
          // Root tool configs live outside every tsconfig.json; they use the default project.
          allowDefaultProject: ["eslint.config.js", "playwright.config.ts", "vitest.config.ts"],
          defaultProject: "e2e/tsconfig.json",
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      // `any` is only allowed through an eslint-disable comment that states the justification
      // after `--` (Principle VII).
      "@typescript-eslint/no-explicit-any": "error",
      // A leading underscore marks a parameter that is intentionally unused.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      // Text is always rendered as text; HTML injection is forbidden (R9).
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "dangerouslySetInnerHTML is forbidden: render user text as plain text (R9).",
        },
      ],
    },
  },
  {
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [
      react.configs.flat.recommended,
      react.configs.flat["jsx-runtime"],
      reactHooks.configs.flat.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
    settings: { react: { version: "detect" } },
  },
  {
    files: ["apps/web/src/**/*.tsx"],
    rules: {
      // Every UI string comes from apps/web/src/i18n/pt-BR.ts (FR-041). Strings in props
      // (aria-label, title, placeholder) must come from there too; that is checked in review.
      "react/jsx-no-literals": [
        "error",
        { noStrings: true, ignoreProps: true, allowedStrings: ["?", "☕", "—"] },
      ],
    },
  },
  prettier,
);
