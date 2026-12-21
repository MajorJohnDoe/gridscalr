/**
 * Public barrel for the pure `check:agents` rules. The policy rules live in
 * `agent-policy-rules.mjs` and the document rules in `agent-doc-rules.mjs` so
 * each module stays small; tests and the CLI import from here.
 */
export * from "./agent-policy-rules.mjs";
export * from "./agent-doc-rules.mjs";
