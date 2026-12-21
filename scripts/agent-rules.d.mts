export interface SizeBudget {
  minLines?: number;
  maxLines?: number;
  minBytes?: number;
  maxBytes?: number;
}

export interface AgentRule {
  action: string;
  resource: string;
  effect: string;
}

export interface ParsedAgent {
  model: string;
  mode: string;
  rules: AgentRule[];
}

export const MODEL_PIN: string;
export const ROOT_AGENTS_BUDGET: Readonly<SizeBudget>;
export const PATH_AGENTS_BUDGET: Readonly<SizeBudget>;
export const PATH_AGENTS_FILES: readonly string[];
export const REQUIRED_ROOT_POINTERS: readonly string[];
export const MAX_SKILL_BYTES: number;
export const MAX_SKILL_DESCRIPTION_CHARS: number;
export interface RequiredDocRule {
  path: string;
  rootNeedles: readonly string[];
  phrases: readonly string[];
}
export const REQUIRED_DOC_RULES: readonly RequiredDocRule[];
export function requiredDocRuleProblems(input?: {
  docs?: Map<string, string> | Record<string, string>;
  rootText?: string;
}): string[];

export function countLines(text: string): number;
export function byteLength(text: string): number;
export function sizeProblems(file: string, text: string, budget: SizeBudget): string[];
export function rootProblems(text: string, pointers?: readonly string[]): string[];
export function frontmatterOf(text: string): string;
export function frontmatterField(frontmatter: string, key: string): string;
export function parseAgent(text: string): ParsedAgent;
export function agentPolicyProblems(input: {
  configText: string;
  configPath?: string;
  agentTexts?: Map<string, string> | Record<string, string>;
}): string[];
export function parseSkillsTable(readmeText: string): {
  rows: Map<string, string>;
  issues: string[];
};
export function pathAgentsProblems(
  pathAgents?: Map<string, string> | Record<string, string>,
): string[];
export function skillProblems(input: {
  skills: Map<string, Map<string, string>> | Record<string, Record<string, string>>;
  readmeText: string;
  licenseExists: boolean;
  readmePath?: string;
}): string[];
export function pointerProblems(input: {
  files: Map<string, string> | Record<string, string>;
  exists: (path: string) => boolean;
}): string[];
export function checkAgents(input: {
  rootText: string;
  pathAgents?: Map<string, string> | Record<string, string>;
  configText: string;
  agentTexts?: Map<string, string> | Record<string, string>;
  skills?: Map<string, Map<string, string>> | Record<string, Record<string, string>>;
  readmeText: string;
  licenseExists: boolean;
  markdownFiles?: Map<string, string> | Record<string, string>;
  docs?: Map<string, string> | Record<string, string>;
  exists?: (path: string) => boolean;
}): { issues: string[]; summary: string };
