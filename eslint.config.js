import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: ["dist/**", "dist-itch/**", "node_modules/**", "assignment_06_style_guide_agent/**", ".agents/**"],
  },
  js.configs.recommended,
  {
    files: ["src/core/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2022,
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/logic/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2022,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "three",
              message: "Pure logic layer (src/logic/) MUST NOT import Three.js.",
            },
          ],
          patterns: [
            {
              group: ["three/*", "../presentation/*", "**/presentation/*"],
              message: "Pure logic layer (src/logic/) MUST NOT import Three.js or presentation modules.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "Pure logic layer MUST NOT reference window." },
        { name: "document", message: "Pure logic layer MUST NOT reference document." },
        { name: "navigator", message: "Pure logic layer MUST NOT reference navigator." },
        { name: "localStorage", message: "Pure logic layer MUST NOT reference localStorage." },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use RNGService.js instead of Math.random() in src/logic/.",
        },
        {
          object: "globalThis",
          property: "window",
          message: "Pure logic layer MUST NOT reference window.",
        },
        {
          object: "globalThis",
          property: "document",
          message: "Pure logic layer MUST NOT reference document.",
        },
        {
          object: "globalThis",
          property: "navigator",
          message: "Pure logic layer MUST NOT reference navigator.",
        },
        {
          object: "globalThis",
          property: "localStorage",
          message: "Pure logic layer MUST NOT reference localStorage.",
        },
      ],
    },
  },
  {
    files: ["src/presentation/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2022,
        ...globals.browser,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../logic/*", "**/logic/*"],
              message: "Presentation modules MUST use src/core/RuleQueries.js and EventBus instead of importing src/logic/ directly.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/main.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2022,
        ...globals.browser,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["tests/**/*.js", "pipeline/**/*.js", "assignment_07_complete_pipeline/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2022,
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
