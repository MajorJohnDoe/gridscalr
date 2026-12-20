import js from "@eslint/js";
import tseslint from "typescript-eslint";

/**
 * Type-aware linting uses the TypeScript 6 API because TypeScript 7 does not
 * ship a compiler API yet. `@typescript/native` provides the TypeScript 7 `tsc`
 * binary; `typescript` is the official compatibility alias for tooling.
 */

const integrationMessage =
  "Integration modules are wiring only. Move the logic into src/features, src/model or src/io; see ADR 0008.";

const canvasMessage =
  "Canvas helpers must not import CanvasView. Keep the shared logic in a canvas helper or src/model; see ADR 0008.";

const modelFeatureMessage =
  "Model code must not import a feature module. Keep shared rules in src/model; see ADR 0013.";

/** Files that predate the 700-line budget. This list must shrink, never grow. */
const LEGACY_LARGE_FILES = [
  "src/app/App.ts",
  "src/canvas/CanvasView.ts",
  "src/features/schematics/model/sheetTemplate.ts",
  "src/i18n/types.generated.ts",
  "src/model/labelLayout.ts",
];

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "src-tauri/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "max-lines": ["warn", { max: 700, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ["src/features/**/*.ts", "src/model/**/*.ts", "src/io/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/app/App"], message: integrationMessage },
            { group: ["**/canvas/CanvasView"], message: integrationMessage },
          ],
        },
      ],
    },
  },
  {
    files: ["src/ui/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/app/App"], message: integrationMessage },
            {
              group: ["**/canvas/CanvasView"],
              allowTypeImports: true,
              message: integrationMessage,
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/canvas/**/*.ts"],
    ignores: ["src/canvas/CanvasView.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/app/App"], message: integrationMessage },
            { group: ["**/canvas/CanvasView"], message: canvasMessage },
          ],
        },
      ],
    },
  },
  {
    files: ["src/model/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/app/App"], message: integrationMessage },
            { group: ["**/canvas/CanvasView"], message: integrationMessage },
            { group: ["**/features", "**/features/**"], message: modelFeatureMessage },
          ],
        },
      ],
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        AbortController: "readonly",
        AbortSignal: "readonly",
        Blob: "readonly",
        Buffer: "readonly",
        CSS: "readonly",
        CanvasRenderingContext2D: "readonly",
        CustomEvent: "readonly",
        DOMParser: "readonly",
        DataTransfer: "readonly",
        DragEvent: "readonly",
        Element: "readonly",
        Event: "readonly",
        EventTarget: "readonly",
        File: "readonly",
        FileReader: "readonly",
        FormData: "readonly",
        HTMLElement: "readonly",
        HTMLCanvasElement: "readonly",
        HTMLInputElement: "readonly",
        Headers: "readonly",
        Image: "readonly",
        ImageData: "readonly",
        IntersectionObserver: "readonly",
        KeyboardEvent: "readonly",
        MessageChannel: "readonly",
        MouseEvent: "readonly",
        MutationObserver: "readonly",
        Node: "readonly",
        NodeFilter: "readonly",
        OffscreenCanvas: "readonly",
        PerformanceObserver: "readonly",
        PointerEvent: "readonly",
        Range: "readonly",
        Request: "readonly",
        ResizeObserver: "readonly",
        Response: "readonly",
        SVGElement: "readonly",
        Selection: "readonly",
        Text: "readonly",
        TextDecoder: "readonly",
        TextEncoder: "readonly",
        TouchEvent: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        WebSocket: "readonly",
        WheelEvent: "readonly",
        Worker: "readonly",
        XMLSerializer: "readonly",
        alert: "readonly",
        atob: "readonly",
        btoa: "readonly",
        cancelAnimationFrame: "readonly",
        clearImmediate: "readonly",
        clearInterval: "readonly",
        clearTimeout: "readonly",
        confirm: "readonly",
        console: "readonly",
        createImageBitmap: "readonly",
        crypto: "readonly",
        devicePixelRatio: "readonly",
        document: "readonly",
        fetch: "readonly",
        getComputedStyle: "readonly",
        getSelection: "readonly",
        history: "readonly",
        indexedDB: "readonly",
        innerHeight: "readonly",
        innerWidth: "readonly",
        localStorage: "readonly",
        location: "readonly",
        matchMedia: "readonly",
        navigator: "readonly",
        performance: "readonly",
        process: "readonly",
        prompt: "readonly",
        queueMicrotask: "readonly",
        requestAnimationFrame: "readonly",
        screen: "readonly",
        scrollTo: "readonly",
        sessionStorage: "readonly",
        setImmediate: "readonly",
        setInterval: "readonly",
        setTimeout: "readonly",
        structuredClone: "readonly",
        window: "readonly",
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    files: ["tests/**/*.ts"],
    rules: {
      "max-lines": "off",
    },
  },
  {
    files: LEGACY_LARGE_FILES,
    rules: {
      "max-lines": "off",
    },
  },
);
