export class ParseError extends Error {
  name: string;
}

export interface ParsedAssignment {
  name: string;
  value: string;
  expansions: string[];
}

export interface ParsedRedirection {
  op: string;
  target: string;
  targetExpansions: string[];
}

export interface ParsedSegment {
  argv: string[];
  argExpansions: string[][];
  assignments: ParsedAssignment[];
  redirections: ParsedRedirection[];
  subshell?: boolean;
}

export interface ParsedCommand {
  segments: ParsedSegment[];
  encoded: string[];
}

export function decodeBase64Like(word: string): string | null;
export function findEncodedPayloads(value: string): string[];
export function tokenizeShellCommand(command: string): unknown[];
export function parseShellCommand(command: string): ParsedCommand;
