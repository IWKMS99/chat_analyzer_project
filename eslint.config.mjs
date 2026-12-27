import js from "@eslint/js";
import ts from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";

export default ts.config(
  { ignores: ["**/dist*/**", "**/node_modules/**", "packages/api-contracts/src/index.ts"] },
  {
    files: ["apps/web/{src,fixtures,tests}/**/*.{ts,tsx}", "apps/web/vite.config.ts"],
    extends: [js.configs.recommended, ...ts.configs.recommended],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["apps/web/src/shared/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/features/local/**", "**/features/studio/**", "**/features/library/**"],
              message: "Shared UI and data helpers cannot depend on feature screens.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/web/src/features/studio/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/local/**"],
              allowTypeImports: true,
              message: "Import common runtime data and statistics from shared.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/web/src/features/library/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/studio/**", "**/local/**"],
              message: "Use shared primitives rather than importing study or one-off report screens.",
            },
          ],
        },
      ],
    },
  },
);
