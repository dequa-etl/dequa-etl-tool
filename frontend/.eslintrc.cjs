module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:react-hooks/recommended",
  ],
  ignorePatterns: ["dist", ".eslintrc.cjs"],
  parser: "@typescript-eslint/parser",
  plugins: ["react-refresh"],
  rules: {
    "react-refresh/only-export-components": [
      "warn",
      { allowConstantExport: true },
    ],
    // P1-3 backlog (see package.json "//lintBacklog"): 760 pre-existing
    // no-explicit-any warnings are tracked by --max-warnings 760 in the lint
    // script. Fix the underlying `any` types (not this rule) and lower the
    // ceiling back toward 0 as warnings are cleared.
    "@typescript-eslint/no-explicit-any": "warn",
  },
};
