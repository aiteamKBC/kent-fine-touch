// ESLint for the React app: the recommended JavaScript, TypeScript and
// React Hooks rules, plus the Vite fast-refresh check. Run `npm run lint`.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    rules: {
      // Storage and JSON reads may fail (private mode, full quota); those
      // catch blocks are empty on purpose.
      "no-empty": ["error", { allowEmptyCatch: true }],
      // Only affects hot reload while editing; files that also export
      // helpers are fine.
      "react-refresh/only-export-components": "warn",
    },
  },
);
