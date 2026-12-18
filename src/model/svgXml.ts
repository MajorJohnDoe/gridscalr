/**
 * Strict, bounded XML tokenizer/parser for untrusted SVG input (ADR 0020).
 * Pure model code: no DOM parser, no HTML tolerance, no DTD/entity expansion,
 * no network access and no evaluation. Only the five predefined XML entities
 * are accepted. The parser returns a small tree or a stable error code.
 */

export interface XmlAttribute {
  name: string;
  value: string;
}

export interface XmlElement {
  kind: "element";
  name: string;
  attributes: XmlAttribute[];
  children: XmlNode[];
}

export interface XmlText {
  kind: "text";
  value: string;
}

export type XmlNode = XmlElement | XmlText;

export type XmlParseResult =
  { ok: true; root: XmlElement } | { ok: false; code: string; detail?: string };

const MAX_XML_DEPTH = 64;
const MAX_XML_ELEMENTS = 20000;
const MAX_XML_TEXT = 2 * 1024 * 1024;

/**
 * The only DOCTYPE accepted: the exact standard SVG 1.1 PUBLIC header, with
 * whitespace and single/double quote spelling tolerated. It is literal
 * metadata; no DTD is fetched, parsed or expanded and no internal subset or
 * entity is allowed.
 */
const STANDARD_SVG_DOCTYPE =
  /^<!DOCTYPE\s+svg\s+PUBLIC\s+(?:"-\/\/W3C\/\/DTD SVG 1\.1\/\/EN"|'-\/\/W3C\/\/DTD SVG 1\.1\/\/EN')\s+(?:"http:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd"|'http:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd')\s*>$/;

const ENTITY_MAP: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

const NAME_START = /[A-Za-z_:]/;
const NAME_CHAR = /[A-Za-z0-9_.:-]/;

class XmlError extends Error {
  constructor(
    readonly code: string,
    readonly detail?: string,
  ) {
    super(code);
  }
}

function fail(code: string, detail?: string): never {
  throw new XmlError(code, detail);
}

function isWhitespace(character: string | undefined): boolean {
  return character === " " || character === "\t" || character === "\r" || character === "\n";
}

function decodeText(raw: string): string {
  if (!raw.includes("&")) return raw;
  let result = "";
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    if (character !== "&") {
      result += character;
      continue;
    }
    const end = raw.indexOf(";", index + 1);
    if (end < 0) fail("entityForbidden", raw.slice(index, index + 12));
    const name = raw.slice(index + 1, end);
    const mapped = ENTITY_MAP[name];
    if (!mapped) fail("entityForbidden", name.slice(0, 24));
    result += mapped;
    index = end;
  }
  return result;
}

class Parser {
  private index = 0;
  private elements = 0;
  private textBytes = 0;

  constructor(private readonly source: string) {
    if (this.source.charCodeAt(0) === 0xfeff) this.index = 1;
  }

  parse(): XmlElement {
    this.parseXmlDeclaration();
    this.skipProlog();
    if (this.index >= this.source.length) fail("noRootSvg");
    if (this.source.startsWith("<!", this.index)) this.rejectDeclaration();
    if (this.source.startsWith("<?", this.index)) fail("processingInstructionForbidden");
    const root = this.parseElement(0);
    this.skipMisc();
    if (this.index < this.source.length) fail("malformedXml", "trailingContent");
    return root;
  }

  private parseXmlDeclaration(): void {
    if (!this.source.startsWith("<?", this.index)) return;
    const end = this.source.indexOf("?>", this.index + 2);
    if (end < 0) fail("malformedXml", "declaration");
    const header = this.source.slice(this.index + 2, end);
    if (!/^xml(?:\s|$)/i.test(header)) fail("processingInstructionForbidden", "pi");
    if (!/^xml\s+version\s*=\s*["']1\.[01]["'](?:\s|$)/.test(header)) {
      fail("malformedXml", "declaration");
    }
    if (/<!|<\?/.test(header)) fail("malformedXml", "declaration");
    this.index = end + 2;
  }

  private skipWhitespace(): void {
    while (isWhitespace(this.source[this.index])) this.index += 1;
  }

  private skipProlog(): void {
    let doctypeSeen = false;
    for (;;) {
      this.skipWhitespace();
      if (this.source.startsWith("<!--", this.index)) {
        this.skipComment();
        continue;
      }
      if (this.source.startsWith("<!", this.index)) {
        if (doctypeSeen || !this.source.startsWith("<!DOCTYPE", this.index)) {
          this.rejectDeclaration();
        }
        this.parseStandardDoctype();
        doctypeSeen = true;
        continue;
      }
      if (this.source.startsWith("<?", this.index)) fail("processingInstructionForbidden");
      return;
    }
  }

  private parseStandardDoctype(): void {
    const end = this.source.indexOf(">", this.index + 9);
    if (end < 0) fail("doctypeForbidden");
    const raw = this.source.slice(this.index, end + 1);
    if (raw.includes("[") || !STANDARD_SVG_DOCTYPE.test(raw)) fail("doctypeForbidden");
    this.index = end + 1;
  }

  private skipMisc(): void {
    for (;;) {
      this.skipWhitespace();
      if (this.source.startsWith("<!--", this.index)) {
        this.skipComment();
        continue;
      }
      if (this.source.startsWith("<!", this.index)) this.rejectDeclaration();
      if (this.source.startsWith("<?", this.index)) fail("processingInstructionForbidden");
      return;
    }
  }

  private rejectDeclaration(): never {
    if (/^<!DOCTYPE/i.test(this.source.slice(this.index, this.index + 9))) {
      fail("doctypeForbidden");
    }
    if (/^<!ENTITY/i.test(this.source.slice(this.index, this.index + 9))) {
      fail("entityForbidden");
    }
    if (this.source.startsWith("<![CDATA[", this.index)) fail("cdataForbidden");
    fail("malformedXml", "declaration");
  }

  private skipComment(): void {
    const end = this.source.indexOf("-->", this.index + 4);
    if (end < 0) fail("malformedXml", "comment");
    if (this.source.slice(this.index + 4, end).includes("--")) fail("malformedXml", "comment");
    this.index = end + 3;
  }

  private readName(): string {
    const start = this.index;
    if (!NAME_START.test(this.source[this.index] ?? "")) fail("malformedXml", "name");
    this.index += 1;
    while (this.index < this.source.length && NAME_CHAR.test(this.source[this.index])) {
      this.index += 1;
    }
    return this.source.slice(start, this.index);
  }

  private parseElement(depth: number): XmlElement {
    if (depth > MAX_XML_DEPTH) fail("depthLimit");
    if (this.source[this.index] !== "<") fail("malformedXml", "element");
    this.index += 1;
    this.elements += 1;
    if (this.elements > MAX_XML_ELEMENTS) fail("elementLimit");
    const name = this.readName();
    const attributes: XmlAttribute[] = [];
    const seen = new Set<string>();
    for (;;) {
      const before = this.index;
      this.skipWhitespace();
      if (this.source.startsWith("/>", this.index)) {
        this.index += 2;
        return { kind: "element", name, attributes, children: [] };
      }
      if (this.source[this.index] === ">") {
        this.index += 1;
        break;
      }
      if (this.index === before && attributes.length > 0) fail("malformedXml", "attribute");
      const attributeName = this.readName();
      if (seen.has(attributeName)) fail("malformedXml", "duplicateAttribute");
      seen.add(attributeName);
      this.skipWhitespace();
      if (this.source[this.index] !== "=") fail("malformedXml", "attribute");
      this.index += 1;
      this.skipWhitespace();
      const quote = this.source[this.index];
      if (quote !== '"' && quote !== "'") fail("malformedXml", "attribute");
      this.index += 1;
      const end = this.source.indexOf(quote, this.index);
      if (end < 0) fail("malformedXml", "attribute");
      const rawValue = this.source.slice(this.index, end);
      this.checkAttributeText(rawValue);
      attributes.push({ name: attributeName, value: decodeText(rawValue) });
      this.index = end + 1;
      if (
        !isWhitespace(this.source[this.index]) &&
        this.source[this.index] !== ">" &&
        !this.source.startsWith("/>", this.index)
      ) {
        fail("malformedXml", "attribute");
      }
    }
    const children: XmlNode[] = [];
    for (;;) {
      if (this.index >= this.source.length) fail("malformedXml", "unclosed");
      if (this.source.startsWith("</", this.index)) {
        this.index += 2;
        const closing = this.readName();
        if (closing !== name) fail("malformedXml", "mismatch");
        this.skipWhitespace();
        if (this.source[this.index] !== ">") fail("malformedXml", "closing");
        this.index += 1;
        return { kind: "element", name, attributes, children };
      }
      if (this.source.startsWith("<!--", this.index)) {
        this.skipComment();
        continue;
      }
      if (this.source.startsWith("<!", this.index)) this.rejectDeclaration();
      if (this.source.startsWith("<?", this.index)) fail("processingInstructionForbidden");
      if (this.source.startsWith("<", this.index)) {
        children.push(this.parseElement(depth + 1));
        continue;
      }
      const next = this.source.indexOf("<", this.index);
      const end = next < 0 ? this.source.length : next;
      const raw = this.source.slice(this.index, end);
      this.textBytes += raw.length;
      if (this.textBytes > MAX_XML_TEXT) fail("malformedXml", "text");
      const value = decodeText(raw);
      if (value) children.push({ kind: "text", value });
      this.index = end;
    }
  }

  private checkAttributeText(raw: string): void {
    for (const character of raw) {
      const code = character.codePointAt(0) ?? 0;
      if (code < 32 && character !== "\t" && character !== "\n" && character !== "\r") {
        fail("malformedXml", "controlCharacter");
      }
    }
    if (raw.includes("<")) fail("malformedXml", "attribute");
  }
}

/** Parses one strict XML document; never throws on untrusted input. */
export function parseStrictXml(source: string): XmlParseResult {
  if (typeof source !== "string") return { ok: false, code: "malformedXml" };
  try {
    return { ok: true, root: new Parser(source).parse() };
  } catch (error) {
    if (error instanceof XmlError) {
      return {
        ok: false,
        code: error.code,
        ...(error.detail ? { detail: error.detail } : {}),
      };
    }
    return { ok: false, code: "malformedXml" };
  }
}
