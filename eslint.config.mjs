import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["node_modules/**", "public/**", "dist/**", "out/**", "Bios/**"]),
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        atob: "readonly",
        btoa: "readonly",
        cancelAnimationFrame: "readonly",
        document: "readonly",
        ImageData: "readonly",
        localStorage: "readonly",
        requestAnimationFrame: "readonly",
        TextEncoder: "readonly",
        URL: "readonly",
        window: "readonly",
      },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    // ESLint's core scope analysis skips references in JSX tags. Register
    // them so unused imports, abandoned UI code and missing components fail CI.
    files: ["**/*.jsx"],
    plugins: {
      local: {
        rules: {
          "jsx-references": {
            create(context) {
              return {
                JSXOpeningElement(node) {
                  let tag = node.name;
                  while (tag.type === "JSXMemberExpression") tag = tag.object;
                  if (!/^[A-Z]/.test(tag.name)) return;
                  if (!context.sourceCode.markVariableAsUsed(tag.name, node)) {
                    context.report({
                      node: tag,
                      message: "Unknown JSX component '{{name}}'.",
                      data: { name: tag.name },
                    });
                  }
                },
              };
            },
          },
        },
      },
    },
    rules: { "local/jsx-references": "error" },
  },
]);
