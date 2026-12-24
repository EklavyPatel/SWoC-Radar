import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
// Resolve the parser beside the pinned CLI when invoked through npm exec.
const parser = createRequire(realpathSync(process.argv[1]))(
  "@typescript-eslint/parser",
);
export default [
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      "no-debugger": "error",
      "no-eval": "error",
      "no-constant-condition": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-duplicate-imports": "error",
      "no-unsafe-finally": "error",
      "no-empty": "error",
      eqeqeq: "error",
    },
  },
];
