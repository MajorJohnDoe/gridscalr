/**
 * Pure rules for the unsigned MSIX package build.
 *
 * Tauri 2 builds NSIS and MSI installers on Windows, but not MSIX. The Store
 * build is assembled by `scripts/build-msix.mjs` from the release executable,
 * the Tauri resources, the committed logos and `src-tauri/msix/AppxManifest.xml.in`.
 * That script needs a Windows runner and `makeappx`, so the decisions live here
 * and `tests/msixRules.test.ts` proves them without Windows.
 *
 * The rules cover what a Store submission cannot get wrong: the four-part
 * package identity version derived from `package.json`, the ban on a prerelease
 * suffix or a non-zero revision, and the placeholder identity that may be used
 * for a rehearsal but never for a release build.
 */

/** The publisher used for local and pull-request packages until Partner Center assigns one. */
export const MSIX_PUBLISHER_PLACEHOLDER = "CN=GridScalrPlaceholder";

/** The publisher display name used until Partner Center assigns one. */
export const MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER = "GridScalrPlaceholder";

/** The default identity name before the Store account supplies one. */
export const MSIX_IDENTITY_PLACEHOLDER = "GridScalr";

/**
 * The OID Microsoft requires in `Identity/@Publisher` for an unsigned package.
 * From "Create an unsigned MSIX package": an unsigned package must carry it or
 * Windows refuses to register it. It is for local testing only and must be
 * removed before a package is signed and distributed.
 */
export const MSIX_UNSIGNED_PUBLISHER_OID = "OID.2.25.311729368913984317654407730594956997722=1";

/** Windows caps every identity-version part at 16 bits. */
export const MSIX_VERSION_PART_MAX = 65535;

/** The executable Tauri writes into `src-tauri/target/release`. */
export const MSIX_EXECUTABLE = "gridscalr.exe";

/** The file association the manifest owns for MSIX, instead of the installer. */
export const MSIX_FILE_EXTENSION = ".gridscalr";

/** Logos the manifest references, copied from the Tauri-generated icon set. */
export const MSIX_ASSETS = Object.freeze([
  { file: "Square44x44Logo.png", width: 44, height: 44 },
  { file: "Square150x150Logo.png", width: 150, height: 150 },
  { file: "StoreLogo.png", width: 50, height: 50 },
]);

/**
 * Files `makeappx pack` generates for the package container. `unpack` writes
 * them back with the payload, so they are not part of the layout comparison.
 */
export const MSIX_CONTAINER_FILES = Object.freeze([
  "AppxBlockMap.xml",
  "[Content_Types].xml",
  "AppxSignature.p7x",
]);

/** Container directories that are generated at pack time. */
export const MSIX_CONTAINER_PREFIXES = Object.freeze(["AppxMetadata/"]);

/** The manifest is present in both trees, but `makeappx` may re-serialize it. */
export const MSIX_PRESENCE_ONLY_FILES = Object.freeze(["AppxManifest.xml"]);

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
const FOUR_PART = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/;

/**
 * Converts a semantic version to the four-part MSIX identity version.
 * `0.37.0` becomes `0.37.0.0`; a four-part version passes through unchanged.
 * A prerelease suffix is rejected because the Store refuses it, a non-zero
 * revision is rejected because the Store reserves the fourth section and
 * requires it to be 0, and a part above 65535 is rejected because Windows
 * stores each part in 16 bits.
 */
export function toIdentityVersion(version) {
  const text = typeof version === "string" ? version.trim() : "";
  const four = FOUR_PART.exec(text);
  if (four) {
    const parts = assertPartRange([four[1], four[2], four[3], four[4]], text);
    assertZeroRevision(parts.split(".")[3], text);
    return parts;
  }
  const semver = SEMVER.exec(text);
  if (!semver) {
    throw new Error(
      `MSIX identity version must have three or four numeric parts; received "${version}".`,
    );
  }
  if (semver[4]) {
    throw new Error(
      `MSIX identity version must not carry a prerelease suffix; received "${version}". ` +
        "The Store rejects a prerelease package identity version.",
    );
  }
  return assertPartRange([semver[1], semver[2], semver[3], "0"], text);
}

function assertZeroRevision(revision, source) {
  if (Number(revision) !== 0) {
    throw new Error(
      `MSIX identity version revision "${revision}" must be 0 in "${source}". ` +
        "The Store reserves the fourth identity-version section and requires 0.",
    );
  }
}

function assertPartRange(parts, source) {
  for (const part of parts) {
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > MSIX_VERSION_PART_MAX) {
      throw new Error(
        `MSIX identity version part "${part}" is outside 0–${MSIX_VERSION_PART_MAX} in "${source}".`,
      );
    }
  }
  return parts.map((part) => String(Number(part))).join(".");
}

/** True when the publisher is the rehearsed placeholder, not a Partner Center DN. */
export function isPlaceholderPublisher(publisher) {
  return (
    typeof publisher === "string" &&
    (publisher.trim() === MSIX_PUBLISHER_PLACEHOLDER || /placeholder/i.test(publisher))
  );
}

/**
 * True when a publisher DN already carries Microsoft's unsigned-package OID.
 * The comparison ignores case and whitespace, so an OID supplied directly
 * through `MSIX_PUBLISHER`/`--publisher` cannot bypass the release guard by
 * changing its spelling.
 */
export function carriesUnsignedPublisherOid(publisher) {
  if (typeof publisher !== "string") return false;
  const normalize = (value) => value.replace(/\s+/g, "").toLowerCase();
  return normalize(publisher).includes(normalize(MSIX_UNSIGNED_PUBLISHER_OID));
}

/**
 * Appends the Microsoft unsigned-package OID to a publisher DN, so the package
 * can be installed with `Add-AppxPackage -AllowUnsigned` on Windows 11 for
 * local testing. It is idempotent and never part of a signed or release build.
 */
export function unsignedPublisher(publisher) {
  const dn = typeof publisher === "string" ? publisher.trim() : "";
  if (carriesUnsignedPublisherOid(dn)) return dn;
  return `${dn}, ${MSIX_UNSIGNED_PUBLISHER_OID}`;
}

/**
 * Evaluates the complete identity before anything is written.
 *
 * `release` is true for `--release` and for a tag build. The placeholder
 * identity name (matched case-insensitively, and any name containing
 * "placeholder"), publisher and publisher display name are allowed there only
 * when `release` is false, and a release build also refuses a zero major or a
 * non-zero revision that the Store would reject. `devUnsigned` is the
 * `--dev-unsigned` test mode and can never be a release build.
 */
export function evaluateMsixIdentity({
  identityName = "",
  publisher = "",
  publisherDisplayName = MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
  version,
  packageVersion,
  release = false,
  devUnsigned = false,
} = {}) {
  const issues = [];
  const add = (code, message) => issues.push({ code, message });

  const name = typeof identityName === "string" ? identityName.trim() : "";
  if (name.length < 3 || name.length > 50) {
    add("identity-name-invalid", "The MSIX identity name must contain 3–50 characters.");
  } else if (!/^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])$/.test(name)) {
    add(
      "identity-name-invalid",
      "The MSIX identity name may use letters, digits, periods and dashes, and must start and end with a letter or digit.",
    );
  } else if (
    release &&
    (name.toLowerCase() === MSIX_IDENTITY_PLACEHOLDER.toLowerCase() || /placeholder/i.test(name))
  ) {
    add(
      "identity-name-placeholder",
      `The MSIX identity name is still the placeholder "${MSIX_IDENTITY_PLACEHOLDER}". ` +
        "A release build must use the Partner Center identity name.",
    );
  }

  const dn = typeof publisher === "string" ? publisher.trim() : "";
  if (!/^CN=.+/.test(dn)) {
    add(
      "publisher-invalid",
      'The MSIX publisher must be a distinguished name beginning with "CN=".',
    );
  } else {
    if (release && isPlaceholderPublisher(dn)) {
      add(
        "publisher-placeholder",
        `The MSIX publisher is still the placeholder "${MSIX_PUBLISHER_PLACEHOLDER}". ` +
          "A release build must use the Partner Center publisher identity.",
      );
    }
    if (release && carriesUnsignedPublisherOid(dn)) {
      add(
        "publisher-unsigned-oid",
        `The MSIX publisher carries Microsoft's unsigned-package OID "${MSIX_UNSIGNED_PUBLISHER_OID}". ` +
          "That OID is for local testing only; a release build must be signed and must not carry it.",
      );
    }
  }

  const displayName = typeof publisherDisplayName === "string" ? publisherDisplayName.trim() : "";
  if (displayName.length === 0 || displayName.length > 256) {
    add(
      "publisher-display-name-invalid",
      "The MSIX publisher display name must contain 1–256 characters.",
    );
  } else if (release && /placeholder/i.test(displayName)) {
    add(
      "publisher-display-name-placeholder",
      `The MSIX publisher display name is still the placeholder "${MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER}". ` +
        "A release build must use the Partner Center publisher display name.",
    );
  }

  if (release && devUnsigned) {
    add(
      "dev-unsigned-release",
      "The --dev-unsigned mode adds Microsoft's unsigned-package OID and is for local testing only. " +
        "A release build must be signed and must not carry that OID.",
    );
  }

  let identityVersion = null;
  try {
    identityVersion = toIdentityVersion(version ?? packageVersion);
  } catch (error) {
    add("identity-version-invalid", error instanceof Error ? error.message : String(error));
  }

  if (identityVersion && release && Number(identityVersion.split(".")[0]) === 0) {
    add(
      "identity-version-major-zero",
      `The MSIX identity version ${identityVersion} has a major of 0. ` +
        "A release build must use a major of at least 1 because the Store rejects a first identity-version section of 0.",
    );
  }

  if (identityVersion && packageVersion !== undefined) {
    let expected = null;
    try {
      expected = toIdentityVersion(packageVersion);
    } catch (error) {
      add(
        "identity-package-version-invalid",
        error instanceof Error ? error.message : String(error),
      );
    }
    if (expected && identityVersion !== expected) {
      add(
        "identity-version-mismatch",
        `The MSIX identity version is ${identityVersion}, but package.json ${packageVersion} becomes ${expected}.`,
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    identityVersion,
    placeholder: isPlaceholderPublisher(dn),
  };
}

/** Escapes one XML attribute or text value. */
export function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Renders the committed manifest template. Every `{{TOKEN}}` must be supplied;
 * an unknown or missing token throws instead of leaving a literal placeholder
 * in a package Microsoft would reject.
 */
export function renderAppxManifest(template, values = {}) {
  if (typeof template !== "string" || template.length === 0) {
    throw new Error("The AppxManifest template is empty.");
  }
  const rendered = template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, token) => {
    if (!Object.hasOwn(values, token) || values[token] === undefined || values[token] === null) {
      throw new Error(`The AppxManifest template token ${match} has no value.`);
    }
    return escapeXml(values[token]);
  });
  const leftover = /\{\{[A-Z0-9_]+\}\}/.exec(rendered);
  if (leftover) throw new Error(`The AppxManifest template kept the token ${leftover[0]}.`);
  return rendered;
}

/** Reads width and height from a PNG's IHDR chunk without decoding the image. */
export function pngDimensions(buffer) {
  if (!buffer || buffer.length < 24) return null;
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (signature.some((byte, index) => buffer[index] !== byte)) return null;
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function normalizePath(value) {
  return String(value).replace(/\\/g, "/").replace(/^\.\//, "");
}

function isContainerGenerated(path) {
  return (
    MSIX_CONTAINER_FILES.includes(path) ||
    MSIX_CONTAINER_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

/**
 * Compares the assembled layout with what `makeappx unpack` produced.
 * Every layout file must survive, payload sizes must match, and unpacked
 * payload must not appear from nowhere. `makeappx`'s own block map, content
 * types and signature are ignored, and the manifest is presence-only because
 * the tool may re-serialize it.
 */
export function comparePackageContents({
  layout = [],
  unpacked = [],
  presenceOnly = MSIX_PRESENCE_ONLY_FILES,
} = {}) {
  const issues = [];
  const add = (code, path, message) => issues.push({ code, path, message });
  const layoutMap = new Map(layout.map((entry) => [normalizePath(entry.path), entry.size]));
  const unpackedMap = new Map(unpacked.map((entry) => [normalizePath(entry.path), entry.size]));

  for (const [path, size] of layoutMap) {
    if (!unpackedMap.has(path)) {
      add("package-file-missing", path, `${path} is in the layout but not in the packed package.`);
      continue;
    }
    if (!presenceOnly.includes(path) && unpackedMap.get(path) !== size) {
      add(
        "package-file-size",
        path,
        `${path} is ${size} bytes in the layout but ${unpackedMap.get(path)} bytes after unpacking.`,
      );
    }
  }

  for (const path of unpackedMap.keys()) {
    if (layoutMap.has(path) || isContainerGenerated(path)) continue;
    add("package-file-unexpected", path, `${path} was unpacked but is not part of the layout.`);
  }

  return { ok: issues.length === 0, issues };
}

function attribute(xml, element, name) {
  const pattern = new RegExp(`<${element}\\b[^>]*\\b${name}\\s*=\\s*"([^"]*)"`);
  const match = pattern.exec(xml);
  return match ? unescapeXml(match[1]) : null;
}

/**
 * Checks the manifest `makeappx` unpacked, not just the rendered template.
 * This catches a package that was built from a stale layout.
 */
export function verifyPackedManifest(xml, { identityName, publisher, version } = {}) {
  const issues = [];
  const add = (code, message) => issues.push({ code, message });
  const text = typeof xml === "string" ? xml : "";

  const checks = [
    ["Name", identityName],
    ["Publisher", publisher],
    ["Version", version],
  ];
  for (const [name, expected] of checks) {
    const actual = attribute(text, "Identity", name);
    if (actual === null) {
      add("manifest-identity-missing", `The packed manifest has no Identity ${name}.`);
    } else if (actual !== expected) {
      add(
        "manifest-identity-mismatch",
        `The packed Identity ${name} is ${actual}, expected ${expected}.`,
      );
    }
  }

  if (!text.includes(`Executable="${MSIX_EXECUTABLE}"`)) {
    add("manifest-executable-missing", `The packed manifest does not launch ${MSIX_EXECUTABLE}.`);
  }
  if (!text.includes('EntryPoint="Windows.FullTrustApplication"')) {
    add("manifest-full-trust-missing", "The packed manifest is not a full-trust application.");
  }
  if (!text.includes('Name="runFullTrust"')) {
    add("manifest-capability-missing", "The packed manifest does not declare runFullTrust.");
  }
  if (!text.includes(`<uap:FileType>${MSIX_FILE_EXTENSION}</uap:FileType>`)) {
    add(
      "manifest-file-association-missing",
      `The packed manifest does not associate ${MSIX_FILE_EXTENSION}.`,
    );
  }

  return { ok: issues.length === 0, issues };
}

/** Formats one sentence per issue for the build log. */
export function describeIssues(issues) {
  return issues.map((issue) => `${issue.code}: ${issue.message}`).join("\n");
}
