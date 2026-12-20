/**
 * Fail-closed shell command parser for the GridScalr agent guard.
 *
 * The guard accepts a narrow POSIX-like subset: words, quotes, environment
 * prefixes, redirections, chains, pipelines, subshells and brace groups.
 * Command substitution, backticks, dynamic expansions and malformed syntax
 * throw ParseError so the caller denies instead of guessing what a shell does.
 */

export class ParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "ParseError";
  }
}

const TWO_CHAR_OPERATORS = new Set(["&&", "||", "|&"]);
const ONE_CHAR_OPERATORS = new Set(["&", "|", ";", "\n"]);

function commandSubstitutionError() {
  throw new ParseError("command substitution or backtick evaluation is not allowed");
}

export function decodeBase64Like(word) {
  if (typeof word !== "string" || word.length < 8) return null;
  const compact = word.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact)) return null;
  if (compact.length % 4 === 1) return null;
  const normalized = compact.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const decoded = Buffer.from(padded, "base64").toString("utf8");
  if (!decoded || decoded.length < 4) return null;
  const printable = [...decoded].every((char) => {
    const code = char.codePointAt(0) ?? 0;
    return code === 9 || code === 10 || code === 13 || (code >= 0x20 && code <= 0x7e);
  });
  if (!printable || !/[A-Za-z]{2,}/.test(decoded)) return null;
  return decoded;
}

export function findEncodedPayloads(value) {
  const found = [];
  const parts = String(value ?? "")
    .split(/[\s"'`;$()<>|&,]+/)
    .filter(Boolean);
  for (const part of parts) {
    const candidates = [part];
    const assignment = /^[A-Za-z_][A-Za-z0-9_]*=(.+)$/.exec(part);
    if (assignment) candidates.push(assignment[1]);
    for (const candidate of candidates) {
      const decoded = decodeBase64Like(candidate);
      if (decoded) {
        found.push(decoded);
        break;
      }
    }
  }
  return found;
}

function readDollar(text, state) {
  const next = text[state.index + 1];
  if (next === "(") commandSubstitutionError();
  if (next === "{") {
    const close = text.indexOf("}", state.index + 2);
    if (close === -1) throw new ParseError("unterminated ${...} expansion");
    const name = text.slice(state.index + 2, close);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new ParseError("unsupported parameter expansion");
    }
    state.expansions.push(name);
    state.value += `$${name}`;
    state.index = close + 1;
    return;
  }
  const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(state.index + 1));
  if (match) {
    state.expansions.push(match[0]);
    state.value += `$${match[0]}`;
    state.index += 1 + match[0].length;
    return;
  }
  if (/^[?#@*$!-]/.test(next ?? "")) {
    throw new ParseError("special shell parameter expansion is not allowed");
  }
  state.value += "$";
  state.index += 1;
}

function readWord(text, start) {
  const state = { index: start, value: "", expansions: [] };
  let quoted = false;
  let started = false;
  while (state.index < text.length) {
    const char = text[state.index];
    if (/[\s\n;|&(){}]/.test(char) || char === ">" || char === "<") {
      if (!started) break;
      if (char === ">" || char === "<" || /[\s\n;|&(){}]/.test(char)) break;
    }
    started = true;
    if (char === "'") {
      quoted = true;
      const close = text.indexOf("'", state.index + 1);
      if (close === -1) throw new ParseError("unterminated single quote");
      state.value += text.slice(state.index + 1, close);
      state.index = close + 1;
      continue;
    }
    if (char === '"') {
      quoted = true;
      state.index += 1;
      let closed = false;
      while (state.index < text.length) {
        const inner = text[state.index];
        if (inner === '"') {
          state.index += 1;
          closed = true;
          break;
        }
        if (inner === "\\") {
          const escaped = text[state.index + 1];
          if (escaped === undefined) throw new ParseError("unterminated escape");
          if (escaped === "\n") {
            state.index += 2;
            continue;
          }
          if (escaped === '"' || escaped === "\\" || escaped === "$" || escaped === "`") {
            state.value += escaped;
          } else {
            state.value += `\\${escaped}`;
          }
          state.index += 2;
          continue;
        }
        if (inner === "`") commandSubstitutionError();
        if (inner === "$") {
          readDollar(text, state);
          continue;
        }
        state.value += inner;
        state.index += 1;
      }
      if (!closed) throw new ParseError("unterminated double quote");
      continue;
    }
    if (char === "\\") {
      const escaped = text[state.index + 1];
      if (escaped === undefined) throw new ParseError("unterminated escape");
      if (escaped === "\n") {
        state.index += 2;
        continue;
      }
      state.value += escaped;
      state.index += 2;
      continue;
    }
    if (char === "`") commandSubstitutionError();
    if (char === "$") {
      readDollar(text, state);
      continue;
    }
    state.value += char;
    state.index += 1;
  }
  if (!started) return null;
  return {
    type: "word",
    value: state.value,
    quoted,
    expansions: state.expansions,
    next: state.index,
  };
}

function readRedirection(text, start) {
  let index = start;
  let op = "";
  while (index < text.length && [">", "<", "&"].includes(text[index])) {
    op += text[index];
    index += 1;
  }
  if (!op) throw new ParseError("malformed redirection");
  return { type: "redir", value: op, next: index };
}

export function tokenizeShellCommand(command) {
  if (typeof command !== "string") throw new ParseError("command must be a string");
  if (command.includes("\0")) throw new ParseError("NUL byte in command");
  const tokens = [];
  let index = 0;
  while (index < command.length) {
    const char = command[index];
    if (char === " " || char === "\t" || char === "\r") {
      index += 1;
      continue;
    }
    if (char === "\n" || char === ";" || ONE_CHAR_OPERATORS.has(char)) {
      const two = command.slice(index, index + 2);
      if (TWO_CHAR_OPERATORS.has(two)) {
        tokens.push({ type: "op", value: two });
        index += 2;
      } else {
        tokens.push({ type: "op", value: char });
        index += 1;
      }
      continue;
    }
    if (char === "#") {
      const newline = command.indexOf("\n", index);
      index = newline === -1 ? command.length : newline;
      continue;
    }
    if (char === ">" || char === "<" || (char === "&" && command[index + 1] === ">")) {
      const redir = readRedirection(command, index);
      tokens.push({ type: "redir", value: redir.value });
      index = redir.next;
      continue;
    }
    if (char === "(" || char === ")" || char === "{" || char === "}") {
      tokens.push({ type: "group", value: char });
      index += 1;
      continue;
    }
    if (char === "`") commandSubstitutionError();
    const word = readWord(command, index);
    if (!word) throw new ParseError(`unexpected character at position ${index}`);
    if (word.next === index) throw new ParseError(`could not parse command at position ${index}`);
    tokens.push({
      type: "word",
      value: word.value,
      quoted: word.quoted,
      expansions: word.expansions,
    });
    index = word.next;
  }
  return tokens;
}

function splitAssignment(word) {
  const equals = word.value.indexOf("=");
  return { name: word.value.slice(0, equals), value: word.value.slice(equals + 1) };
}

function parseSimpleCommand(tokens, start, stops) {
  const assignments = [];
  const argv = [];
  const argExpansions = [];
  const redirections = [];
  let index = start;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === "op") break;
    if (token.type === "group" && stops.has(token.value)) break;
    if (token.type === "group") break;
    if (token.type === "redir") {
      if (token.value.includes("<<"))
        throw new ParseError("here-documents and here-strings are not allowed");
      const target = tokens[index + 1];
      if (!target || target.type !== "word") throw new ParseError("redirection needs a target");
      redirections.push({
        op: token.value,
        target: target.value,
        targetExpansions: target.expansions,
      });
      index += 2;
      continue;
    }
    if (token.type === "word") {
      if (/^[0-9]+$/.test(token.value) && tokens[index + 1]?.type === "redir") {
        index += 1;
        continue;
      }
      if (argv.length === 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(token.value)) {
        assignments.push({ ...splitAssignment(token), expansions: token.expansions });
      } else {
        argv.push(token.value);
        argExpansions.push(token.expansions);
      }
      index += 1;
      continue;
    }
    throw new ParseError("unsupported token");
  }
  if (argv.length === 0 && assignments.length === 0 && redirections.length === 0) {
    return { segment: null, next: index };
  }
  return {
    segment: { argv, argExpansions, assignments, redirections },
    next: index,
  };
}

function parseRange(tokens, start, closing) {
  const segments = [];
  let index = start;
  let expecting = false;
  let sawAny = false;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === "group" && token.value === closing) return { segments, next: index + 1 };
    if (token.type === "group") {
      if (token.value !== "(" && token.value !== "{")
        throw new ParseError(`unexpected ${token.value}`);
      const inner = parseRange(tokens, index + 1, token.value === "(" ? ")" : "}");
      segments.push(...inner.segments.map((segment) => ({ ...segment, subshell: true })));
      index = inner.next;
      sawAny = true;
      expecting = false;
      continue;
    }
    if (token.type === "op") {
      if (token.value === "&" || token.value === "|&") {
        throw new ParseError("background and |& shell operators are not allowed");
      }
      if (expecting) {
        throw new ParseError("empty command before shell operator");
      }
      if (token.value === "|" && segments.length === 0) {
        throw new ParseError("leading pipe is not allowed");
      }
      expecting = true;
      index += 1;
      continue;
    }
    const parsed = parseSimpleCommand(tokens, index, new Set([")", "}"]));
    if (!parsed.segment) {
      index = parsed.next;
      continue;
    }
    if (parsed.segment.argv.length === 0) {
      throw new ParseError("environment assignments need a command");
    }
    segments.push(parsed.segment);
    sawAny = true;
    expecting = false;
    index = parsed.next;
  }
  if (closing) throw new ParseError(`unterminated ${closing === ")" ? "subshell" : "brace group"}`);
  if (expecting && sawAny) throw new ParseError("dangling shell operator");
  return { segments, next: index };
}

export function parseShellCommand(command) {
  const tokens = tokenizeShellCommand(command);
  if (tokens.length === 0) throw new ParseError("empty command");
  const parsed = parseRange(tokens, 0, null);
  if (parsed.segments.length === 0) throw new ParseError("empty command");
  return { segments: parsed.segments, encoded: findEncodedPayloads(command) };
}
