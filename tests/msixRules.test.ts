import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  MSIX_ASSETS,
  MSIX_EXECUTABLE,
  MSIX_FILE_EXTENSION,
  MSIX_IDENTITY_PLACEHOLDER,
  MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
  MSIX_PUBLISHER_PLACEHOLDER,
  MSIX_UNSIGNED_PUBLISHER_OID,
  carriesUnsignedPublisherOid,
  comparePackageContents,
  evaluateMsixIdentity,
  isPlaceholderPublisher,
  pngDimensions,
  renderAppxManifest,
  toIdentityVersion,
  unsignedPublisher,
  verifyPackedManifest,
} from "../scripts/msix-rules.mjs";

const root = resolve(__dirname, "..");
const read = (...parts: string[]) => readFileSync(resolve(root, ...parts), "utf8");
const template = read("src-tauri", "msix", "AppxManifest.xml.in");
const workflow = read(".github", "workflows", "msix.yml");

const MANIFEST_VALUES = {
  IDENTITY_NAME: "GridScalr",
  PUBLISHER: "CN=11111111-2222-3333-4444-555555555555",
  IDENTITY_VERSION: "0.36.0.0",
  MSIX_PUBLISHER_DISPLAY_NAME: "MajorJohnDoe",
  MSIX_EXECUTABLE,
};

const IDENTITY = {
  identityName: "GridScalr",
  publisher: "CN=11111111-2222-3333-4444-555555555555",
  publisherDisplayName: "MajorJohnDoe",
  version: "0.36.0.0",
};

function codes(issues: { code: string }[]) {
  return issues.map((issue) => issue.code);
}

describe("MSIX identity version", () => {
  it("pads a semantic version to the four parts the Store expects", () => {
    expect(toIdentityVersion("0.37.0")).toBe("0.37.0.0");
    expect(toIdentityVersion("0.37.0+build.5")).toBe("0.37.0.0");
  });

  it("accepts a four-part version only when its revision is 0", () => {
    expect(toIdentityVersion("1.2.3.0")).toBe("1.2.3.0");
    expect(() => toIdentityVersion("1.2.3.4")).toThrow(/revision/);
    expect(() => toIdentityVersion("1.2.3.4")).toThrow(/Store reserves/);
    expect(() => toIdentityVersion("0.37.0.1")).toThrow(/fourth identity-version section/);
  });

  it("rejects a prerelease suffix with a message that names the rule", () => {
    expect(() => toIdentityVersion("0.37.0-beta.1")).toThrow(/prerelease/);
    expect(() => toIdentityVersion("0.37.0-beta.1")).toThrow(/Store rejects/);
    expect(() => toIdentityVersion("0.37.0-rc.1+build.7")).toThrow(/prerelease/);
  });

  it("rejects a part above 65535 or a non-numeric version", () => {
    expect(() => toIdentityVersion("0.37.70000.0")).toThrow(/65535/);
    expect(() => toIdentityVersion("70000.0.0")).toThrow(/65535/);
    expect(() => toIdentityVersion("0.37")).toThrow(/three or four numeric parts/);
    expect(() => toIdentityVersion("")).toThrow(/three or four numeric parts/);
  });
});

describe("MSIX unsigned publisher", () => {
  it("matches Microsoft's documented OID character for character", () => {
    expect(MSIX_UNSIGNED_PUBLISHER_OID).toBe("OID.2.25.311729368913984317654407730594956997722=1");
  });

  it("appends the OID to the publisher and stays idempotent", () => {
    expect(unsignedPublisher("CN=GridScalrPlaceholder")).toBe(
      "CN=GridScalrPlaceholder, OID.2.25.311729368913984317654407730594956997722=1",
    );
    const once = unsignedPublisher("CN=MajorJohnDoe");
    expect(unsignedPublisher(once)).toBe(once);
  });

  it("detects the OID regardless of case or whitespace", () => {
    expect(carriesUnsignedPublisherOid(MSIX_UNSIGNED_PUBLISHER_OID)).toBe(true);
    expect(
      carriesUnsignedPublisherOid(
        "CN=MajorJohnDoe, oid.2.25.311729368913984317654407730594956997722 = 1",
      ),
    ).toBe(true);
    expect(carriesUnsignedPublisherOid("CN=MajorJohnDoe")).toBe(false);
    expect(carriesUnsignedPublisherOid("")).toBe(false);
  });
});

describe("MSIX identity evaluation", () => {
  it("allows the placeholder identity outside a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: MSIX_IDENTITY_PLACEHOLDER,
      publisher: MSIX_PUBLISHER_PLACEHOLDER,
      publisherDisplayName: MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
      packageVersion: "0.36.0",
      release: false,
    });
    expect(result.ok).toBe(true);
    expect(result.identityVersion).toBe("0.36.0.0");
    expect(result.placeholder).toBe(true);
    expect(isPlaceholderPublisher(MSIX_PUBLISHER_PLACEHOLDER)).toBe(true);
    expect(isPlaceholderPublisher("CN=MajorJohnDoe")).toBe(false);
  });

  it("refuses the placeholder publisher in a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: MSIX_PUBLISHER_PLACEHOLDER,
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(result.ok).toBe(false);
    expect(codes(result.issues)).toEqual(["publisher-placeholder"]);
    expect(result.issues[0].message).toContain("Partner Center");
  });

  it("refuses a lookalike publisher that contains the word placeholder", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=Acme Placeholder Services",
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(result.issues)).toContain("publisher-placeholder");
  });

  it("refuses an identity name containing 'placeholder' in a release build", () => {
    // #431/#454: the publisher and display-name guards already reject any
    // value containing the word; the identity-name guard now does the same,
    // with a real publisher so the identity check is isolated.
    for (const identityName of ["GridScalrPlaceholder", "MajorJohnDoe.Placeholder"]) {
      const result = evaluateMsixIdentity({
        identityName,
        publisher: "CN=MajorJohnDoe",
        publisherDisplayName: "MajorJohnDoe",
        packageVersion: "1.2.3",
        release: true,
      });
      expect(codes(result.issues), identityName).toEqual(["identity-name-placeholder"]);
    }
  });

  it("refuses the placeholder identity name in a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: MSIX_IDENTITY_PLACEHOLDER,
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(result.issues)).toEqual(["identity-name-placeholder"]);
    expect(result.issues[0].message).toContain("Partner Center");
  });

  it("refuses the placeholder identity name in every letter case in a release build", () => {
    for (const identityName of ["gridscalr", "GRIDSCALR", "gRiDsCaLr"]) {
      const result = evaluateMsixIdentity({
        identityName,
        publisher: "CN=MajorJohnDoe",
        publisherDisplayName: "MajorJohnDoe",
        packageVersion: "1.2.3",
        release: true,
      });
      expect(codes(result.issues), identityName).toEqual(["identity-name-placeholder"]);
      expect(result.issues[0].message, identityName).toContain("Partner Center");
    }
  });

  it("refuses a publisher that carries the unsigned OID in a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: unsignedPublisher("CN=MajorJohnDoe"),
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(result.issues)).toEqual(["publisher-unsigned-oid"]);
    expect(result.issues[0].message).toContain("local testing only");
    expect(result.issues[0].message).toContain(MSIX_UNSIGNED_PUBLISHER_OID);
  });

  it("refuses a missing or placeholder publisher display name in a release build", () => {
    const placeholder = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(placeholder.issues)).toEqual(["publisher-display-name-placeholder"]);

    const empty = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "   ",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(empty.issues)).toEqual(["publisher-display-name-invalid"]);
  });

  it("reports empty identity values on a release tag instead of accepting a placeholder", () => {
    const result = evaluateMsixIdentity({
      identityName: "",
      publisher: "",
      publisherDisplayName: "",
      packageVersion: "1.0.0",
      release: true,
    });
    expect(result.ok).toBe(false);
    expect(codes(result.issues)).toEqual([
      "identity-name-invalid",
      "publisher-invalid",
      "publisher-display-name-invalid",
    ]);
  });

  it("refuses a zero major in a release build but allows it for a rehearsal", () => {
    const release = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "0.36.0",
      release: true,
    });
    expect(codes(release.issues)).toContain("identity-version-major-zero");
    expect(release.issues[0].message).toContain("first identity-version section of 0");

    expect(
      evaluateMsixIdentity({
        identityName: "MajorJohnDoe.GridScalr",
        publisher: "CN=MajorJohnDoe",
        publisherDisplayName: "MajorJohnDoe",
        packageVersion: "0.36.0",
        release: false,
      }).ok,
    ).toBe(true);
  });

  it("accepts a real publisher, display name and release version", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(result.ok).toBe(true);
    expect(result.identityVersion).toBe("1.2.3.0");
    expect(result.placeholder).toBe(false);
  });

  it("refuses the unsigned dev package in a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: unsignedPublisher("CN=MajorJohnDoe"),
      publisherDisplayName: "MajorJohnDoe",
      packageVersion: "1.2.3",
      release: true,
      devUnsigned: true,
    });
    expect(codes(result.issues)).toContain("dev-unsigned-release");
    expect(codes(result.issues)).toContain("publisher-unsigned-oid");
    expect(result.issues[0].message).toContain("local testing only");
  });

  it("allows the unsigned dev package outside a release build", () => {
    expect(
      evaluateMsixIdentity({
        identityName: "GridScalr",
        publisher: unsignedPublisher(MSIX_PUBLISHER_PLACEHOLDER),
        publisherDisplayName: MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
        packageVersion: "0.36.0",
        release: false,
        devUnsigned: true,
      }).ok,
    ).toBe(true);
  });

  it("still allows a mixed-case placeholder and the unsigned OID for a rehearsal", () => {
    expect(
      evaluateMsixIdentity({
        identityName: "gridscalr",
        publisher: unsignedPublisher(MSIX_PUBLISHER_PLACEHOLDER),
        publisherDisplayName: MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
        packageVersion: "0.36.0",
        release: false,
        devUnsigned: true,
      }).ok,
    ).toBe(true);
  });

  it("fails a malformed identity name or publisher", () => {
    expect(
      codes(
        evaluateMsixIdentity({
          identityName: "ab",
          publisher: "CN=MajorJohnDoe",
          publisherDisplayName: "MajorJohnDoe",
          packageVersion: "1.2.3",
          release: true,
        }).issues,
      ),
    ).toEqual(["identity-name-invalid"]);
    expect(
      codes(
        evaluateMsixIdentity({
          identityName: "MajorJohnDoe.GridScalr",
          publisher: "MajorJohnDoe",
          publisherDisplayName: "MajorJohnDoe",
          packageVersion: "1.2.3",
          release: true,
        }).issues,
      ),
    ).toEqual(["publisher-invalid"]);
  });

  it("fails a version that does not equal package.json padded to four parts", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "MajorJohnDoe",
      version: "1.2.4",
      packageVersion: "1.2.3",
      release: true,
    });
    expect(codes(result.issues)).toEqual(["identity-version-mismatch"]);
    expect(result.issues[0].message).toContain("1.2.3.0");
  });

  it("reports a prerelease as an identity issue instead of throwing", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      publisherDisplayName: "MajorJohnDoe",
      version: "1.3.0-beta.1",
      packageVersion: "1.3.0-beta.1",
      release: true,
    });
    expect(codes(result.issues)).toContain("identity-version-invalid");
  });
});

describe("AppxManifest template", () => {
  it("renders every token and escapes XML values", () => {
    const rendered = renderAppxManifest(template, {
      ...MANIFEST_VALUES,
      PUBLISHER: "CN=A & B",
      MSIX_PUBLISHER_DISPLAY_NAME: "A & B",
    });
    expect(rendered).not.toContain("{{");
    expect(rendered).toContain('Name="GridScalr"');
    expect(rendered).toContain('Publisher="CN=A &amp; B"');
    expect(rendered).toContain('Version="0.36.0.0"');
    expect(rendered).toContain("<PublisherDisplayName>A &amp; B</PublisherDisplayName>");
    expect(rendered).toContain(`Executable="${MSIX_EXECUTABLE}"`);
  });

  it("throws instead of leaving a token unrendered", () => {
    expect(() => renderAppxManifest(template, { IDENTITY_NAME: "GridScalr" })).toThrow(
      /\{\{PUBLISHER\}\} has no value/,
    );
    expect(() => renderAppxManifest("", {})).toThrow(/empty/);
  });

  it("parameterizes the publisher display name and the executable", () => {
    expect(template).toContain(
      "<PublisherDisplayName>{{MSIX_PUBLISHER_DISPLAY_NAME}}</PublisherDisplayName>",
    );
    expect(template).not.toContain("<PublisherDisplayName>MajorJohnDoe</PublisherDisplayName>");
    expect(template).toContain('Executable="{{MSIX_EXECUTABLE}}"');
  });

  it("carries a full-trust application, a logo set and the .gridscalr association", () => {
    expect(template).toContain('EntryPoint="Windows.FullTrustApplication"');
    expect(template).toContain('<rescap:Capability Name="runFullTrust" />');
    expect(template).toContain("<uap:FileTypeAssociation");
    expect(template).toContain("<uap:FileType>.gridscalr</uap:FileType>");
    expect(template).toContain("Assets\\Square44x44Logo.png");
    expect(template).toContain("Assets\\Square150x150Logo.png");
    expect(template).toContain("Assets\\StoreLogo.png");
    expect(MSIX_FILE_EXTENSION).toBe(".gridscalr");
  });
});

describe("MSIX assets", () => {
  it("commits each logo at the size the manifest promises", () => {
    for (const asset of MSIX_ASSETS) {
      const buffer = readFileSync(resolve(root, "src-tauri", "msix", "assets", asset.file));
      expect(pngDimensions(buffer), asset.file).toEqual({
        width: asset.width,
        height: asset.height,
      });
    }
    expect(pngDimensions(Buffer.from("not a png"))).toBeNull();
  });
});

describe("packed package verification", () => {
  const layout = [
    { path: "gridscalr.exe", size: 10 },
    { path: "AppxManifest.xml", size: 5 },
    { path: "Assets\\StoreLogo.png", size: 3 },
  ];
  const xml = renderAppxManifest(template, MANIFEST_VALUES);

  it("accepts makeappx container files and a re-serialized manifest", () => {
    const result = comparePackageContents({
      layout,
      unpacked: [
        { path: "gridscalr.exe", size: 10 },
        { path: "AppxManifest.xml", size: 7 },
        { path: "Assets/StoreLogo.png", size: 3 },
        { path: "AppxBlockMap.xml", size: 1 },
        { path: "[Content_Types].xml", size: 1 },
        { path: "AppxMetadata/CodeIntegrity.cat", size: 1 },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("fails a missing payload file, a changed size and an unexpected file", () => {
    expect(
      codes(
        comparePackageContents({ layout, unpacked: [{ path: "AppxManifest.xml", size: 5 }] })
          .issues,
      ),
    ).toContain("package-file-missing");
    expect(
      codes(
        comparePackageContents({
          layout,
          unpacked: [
            { path: "gridscalr.exe", size: 11 },
            { path: "AppxManifest.xml", size: 5 },
            { path: "Assets/StoreLogo.png", size: 3 },
          ],
        }).issues,
      ),
    ).toContain("package-file-size");
    expect(
      codes(
        comparePackageContents({
          layout,
          unpacked: [...layout.map((entry) => ({ ...entry })), { path: "extra.dll", size: 1 }],
        }).issues,
      ),
    ).toContain("package-file-unexpected");
  });

  it("checks the identity, executable and file association in the unpacked manifest", () => {
    expect(verifyPackedManifest(xml, IDENTITY)).toEqual({ ok: true, issues: [] });

    const wrongVersion = verifyPackedManifest(xml, { ...IDENTITY, version: "0.36.1.0" });
    expect(codes(wrongVersion.issues)).toContain("manifest-identity-mismatch");

    const noAssociation = verifyPackedManifest(
      xml.replace("<uap:FileType>.gridscalr</uap:FileType>", ""),
      IDENTITY,
    );
    expect(codes(noAssociation.issues)).toEqual(["manifest-file-association-missing"]);

    const wrongExecutable = verifyPackedManifest(
      xml.replace(`Executable="${MSIX_EXECUTABLE}"`, 'Executable="other.exe"'),
      IDENTITY,
    );
    expect(codes(wrongExecutable.issues)).toEqual(["manifest-executable-missing"]);

    const noTrust = verifyPackedManifest(
      xml.replace('EntryPoint="Windows.FullTrustApplication"', ""),
      IDENTITY,
    );
    expect(codes(noTrust.issues)).toEqual(["manifest-full-trust-missing"]);
  });
});

describe("build script guard", () => {
  it("refuses --dev-unsigned in release mode before any layout directory or build work", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-msix-"));
    const layout = join(directory, "layout");
    const unpacked = join(directory, "unpacked");
    const output = join(directory, "package.msix");
    try {
      const result = spawnSync(
        process.execPath,
        [
          join(root, "scripts", "build-msix.mjs"),
          "--release",
          "--dev-unsigned",
          "--identity",
          "MajorJohnDoe.GridScalr",
          "--publisher",
          "CN=MajorJohnDoe",
          "--publisher-display-name",
          "MajorJohnDoe",
          "--version",
          "1.2.3",
          "--layout",
          layout,
          "--unpacked",
          unpacked,
          "--out",
          output,
        ],
        { encoding: "utf8", env: { ...process.env, GITHUB_REF: "" } },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("dev-unsigned-release");
      expect(result.stderr).toContain("publisher-unsigned-oid");
      expect(result.stderr).not.toContain("makeappx");
      expect(existsSync(layout)).toBe(false);
      expect(existsSync(unpacked)).toBe(false);
      expect(existsSync(output)).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("fails an empty tag environment instead of falling back to the placeholder", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-msix-"));
    const layout = join(directory, "layout");
    const unpacked = join(directory, "unpacked");
    const output = join(directory, "package.msix");
    try {
      const result = spawnSync(
        process.execPath,
        [
          join(root, "scripts", "build-msix.mjs"),
          "--release",
          "--version",
          "1.0.0",
          "--layout",
          layout,
          "--unpacked",
          unpacked,
          "--out",
          output,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            GITHUB_REF: "refs/tags/v1.0.0",
            MSIX_IDENTITY_NAME: "",
            MSIX_PUBLISHER: "",
            MSIX_PUBLISHER_DISPLAY_NAME: "",
          },
        },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("identity-name-invalid");
      expect(result.stderr).toContain("publisher-invalid");
      expect(result.stderr).toContain("publisher-display-name-invalid");
      expect(result.stderr).not.toContain("placeholder");
      expect(result.stderr).not.toContain("makeappx");
      expect(existsSync(layout)).toBe(false);
      expect(existsSync(unpacked)).toBe(false);
      expect(existsSync(output)).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("refuses an OID supplied through MSIX_PUBLISHER in release mode", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-msix-"));
    const layout = join(directory, "layout");
    const unpacked = join(directory, "unpacked");
    const output = join(directory, "package.msix");
    try {
      const result = spawnSync(
        process.execPath,
        [
          join(root, "scripts", "build-msix.mjs"),
          "--release",
          "--identity",
          "MajorJohnDoe.GridScalr",
          "--publisher-display-name",
          "MajorJohnDoe",
          "--version",
          "1.2.3",
          "--layout",
          layout,
          "--unpacked",
          unpacked,
          "--out",
          output,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            GITHUB_REF: "",
            MSIX_PUBLISHER: unsignedPublisher("CN=MajorJohnDoe"),
          },
        },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("publisher-unsigned-oid");
      expect(result.stderr).not.toContain("makeappx");
      expect(existsSync(layout)).toBe(false);
      expect(existsSync(unpacked)).toBe(false);
      expect(existsSync(output)).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("refuses an OID supplied through the --publisher flag in release mode", () => {
    // #431/#454: the flag path feeds the same guard as MSIX_PUBLISHER; pin it
    // directly (and prove the flag wins over a clean env value).
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-msix-"));
    const layout = join(directory, "layout");
    const unpacked = join(directory, "unpacked");
    const output = join(directory, "package.msix");
    try {
      const result = spawnSync(
        process.execPath,
        [
          join(root, "scripts", "build-msix.mjs"),
          "--release",
          "--identity",
          "MajorJohnDoe.GridScalr",
          "--publisher",
          unsignedPublisher("CN=MajorJohnDoe"),
          "--publisher-display-name",
          "MajorJohnDoe",
          "--version",
          "1.2.3",
          "--layout",
          layout,
          "--unpacked",
          unpacked,
          "--out",
          output,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            GITHUB_REF: "",
            MSIX_PUBLISHER: "CN=CleanPublisher",
          },
        },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("publisher-unsigned-oid");
      expect(result.stderr).not.toContain("makeappx");
      expect(existsSync(layout)).toBe(false);
      expect(existsSync(unpacked)).toBe(false);
      expect(existsSync(output)).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("MSIX workflow wiring", () => {
  it("builds the release executable and packages it on a Windows runner", () => {
    expect(workflow).toContain("name: MSIX package");
    expect(workflow).toContain("runs-on: windows-latest");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("timeout-minutes:");
    expect(workflow).toContain("npm run tauri build -- --no-bundle");
    expect(workflow).toContain("node scripts/build-msix.mjs");
    expect(workflow).toContain("MSIX_IDENTITY_NAME");
    expect(workflow).toContain("MSIX_PUBLISHER");
    expect(workflow).toContain("MSIX_PUBLISHER_DISPLAY_NAME");
  });

  it("starts on a 1.x tag, manual dispatch and packaging pull requests", () => {
    // Parsed YAML (#469/#454, #478 item 2): assert the trigger structure, so a
    // key reorder or a comment cannot break (or silently weaken) the test.
    const parsed = parse(workflow) as {
      on?: {
        workflow_dispatch?: unknown;
        push?: { tags?: unknown };
        pull_request?: { paths?: unknown };
      };
    };
    expect(parsed.on).toHaveProperty("workflow_dispatch");
    expect(parsed.on?.push?.tags).toEqual(["v[1-9]*"]);
    expect(parsed.on?.pull_request?.paths).toContain(".github/workflows/msix.yml");
  });

  it("uses the Partner Center repository variables and --release on a tag", () => {
    expect(workflow).toContain("MSIX_IDENTITY_NAME: ${{ vars.MSIX_IDENTITY_NAME }}");
    expect(workflow).toContain("MSIX_PUBLISHER: ${{ vars.MSIX_PUBLISHER }}");
    expect(workflow).toContain(
      "MSIX_PUBLISHER_DISPLAY_NAME: ${{ vars.MSIX_PUBLISHER_DISPLAY_NAME }}",
    );
    expect(workflow).toContain("if: github.ref_type == 'tag'");
    // Structural (#469/#454): --release must be the statement inside the
    // tag-ref branch, not merely a string elsewhere in the file.
    expect(workflow).toMatch(
      /if \("\$\{\{ github\.ref_type \}\}" -eq "tag"\) \{\s+\$arguments \+= "--release"\s+\}/,
    );
    expect(workflow).not.toContain("${{ secrets.");
  });

  it("fails a tag build when a repository variable is empty", () => {
    expect(workflow).toContain("Require the Partner Center identity on a release tag");
    expect(workflow).toContain("IsNullOrWhiteSpace");
    expect(workflow).toContain("never falls back to the placeholder");
  });

  it("validates identity shape and tag/package version before the build", () => {
    expect(workflow).toContain("MSIX_IDENTITY_NAME '$identity' is not a valid Store identity name");
    expect(workflow).toContain("$env:MSIX_PUBLISHER -notmatch '^CN=.+'");
    expect(workflow).toContain('if ($env:GITHUB_REF_NAME -ne "v$($package.version)")');
  });

  it("keeps the placeholder identity and no --release for a rehearsal", () => {
    expect(workflow).toContain("Remove-Item Env:MSIX_IDENTITY_NAME");
    expect(workflow).toContain("Remove-Item Env:MSIX_PUBLISHER");
    expect(workflow).toContain("Remove-Item Env:MSIX_PUBLISHER_DISPLAY_NAME");
    expect(workflow).not.toMatch(/MSIX_IDENTITY_NAME: (GridScalr|CN=GridScalrPlaceholder)/);
    // #478 item 1: a hardcoded publisher (placeholder or real DN) must fail
    // too; only the repository-variable form may appear.
    expect(workflow).not.toMatch(/MSIX_PUBLISHER: (?!\$\{\{\s*vars\.)\S+/);
    expect(workflow).not.toMatch(/MSIX_PUBLISHER_DISPLAY_NAME: (?!\$\{\{\s*vars\.)\S+/);
  });

  it("uploads the unsigned package under a tag or rehearsal artifact name", () => {
    expect(workflow).toContain("actions/upload-artifact@");
    expect(workflow).toContain("format('gridscalr-msix-{0}', github.ref_name)");
    expect(workflow).toContain("gridscalr-msix-unsigned");
    expect(workflow).toContain("retention-days: ${{ github.ref_type == 'tag' && 90 || 14 }}");
    expect(workflow).toContain("src-tauri/target/msix/");
  });

  it("requests read-only workflow permissions", () => {
    expect(workflow).toContain("permissions:\n  contents: read");
    expect(workflow).not.toMatch(
      /(contents|actions|packages|id-token|pull-requests|security-events): write/,
    );
  });

  it("does not run the packaging step in the release workflow yet", () => {
    const release = read(".github", "workflows", "release.yml");
    expect(release).not.toContain("build-msix.mjs");
    expect(release).not.toContain("MSIX_PUBLISHER");
  });
});

describe("MSIX documentation", () => {
  it("records the packaging steps, the parameters and the manual checks", () => {
    const releasing = read("docs", "releasing.md");
    expect(releasing).toContain("scripts/build-msix.mjs");
    expect(releasing).toContain("MSIX_IDENTITY_NAME");
    expect(releasing).toContain("MSIX_PUBLISHER");
    expect(releasing).toContain("MSIX_PUBLISHER_DISPLAY_NAME");
    expect(releasing).toContain(MSIX_PUBLISHER_PLACEHOLDER);
    expect(releasing).toContain("makeappx");
    expect(releasing).toContain("Add-AppxPackage");
    expect(releasing).toContain("single instance");
    expect(releasing).toContain("Explorer");
  });

  it("documents the release-tag flow and the repository variables", () => {
    const releasing = read("docs", "releasing.md");
    expect(releasing).toContain("repository variables");
    expect(releasing).toMatch(/repository variables, not\s+secrets/);
    expect(releasing).toContain("gridscalr-msix-<tag>");
    expect(releasing).toContain("v1.0.0");
    expect(releasing).toContain("90 days");
    expect(releasing).toContain("Partner Center");
  });

  it("documents the three install paths and the unsigned artifact limit", () => {
    const releasing = read("docs", "releasing.md");
    expect(releasing).toContain("--dev-unsigned");
    expect(releasing).toContain(MSIX_UNSIGNED_PUBLISHER_OID);
    expect(releasing).toContain("Add-AppxPackage -Path");
    expect(releasing).toContain("-AllowUnsigned");
    expect(releasing).toContain("Trusted People");
    expect(releasing).toContain("cannot be installed");
    expect(releasing).toContain("makeappx unpack");
    expect(releasing).toContain("re-signs");
  });

  it("qualifies file associations for the Store channel", () => {
    const limitations = read("docs", "limitations.md");
    expect(limitations).toContain("MSIX manifest");
    expect(limitations).toContain(".gridscalr");
  });

  it("states that packaging exists but nothing is published", () => {
    const plan = read("docs", "plan", "store-distribution.md");
    expect(plan).toContain("unsigned MSIX");
    expect(plan).toContain("nothing is published");
    const architecture = read("docs", "architecture.md");
    expect(architecture).toContain("msix/AppxManifest.xml.in");
    expect(architecture).toContain("msix/assets/");
    expect(architecture).toContain("scripts/build-msix.mjs");
    expect(architecture).toContain("scripts/msix-rules.mjs");
  });
});
