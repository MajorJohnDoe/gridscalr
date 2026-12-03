import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MSIX_ASSETS,
  MSIX_FILE_EXTENSION,
  MSIX_PUBLISHER_PLACEHOLDER,
  comparePackageContents,
  evaluateMsixIdentity,
  isPlaceholderPublisher,
  pngDimensions,
  renderAppxManifest,
  toIdentityVersion,
  verifyPackedManifest,
} from "../scripts/msix-rules.mjs";

const root = resolve(__dirname, "..");
const read = (...parts: string[]) => readFileSync(resolve(root, ...parts), "utf8");
const template = read("src-tauri", "msix", "AppxManifest.xml.in");
const workflow = read(".github", "workflows", "msix.yml");

const IDENTITY = {
  identityName: "GridScalr",
  publisher: "CN=11111111-2222-3333-4444-555555555555",
  version: "0.36.0.0",
};

function codes(issues: { code: string }[]) {
  return issues.map((issue) => issue.code);
}

describe("MSIX identity version", () => {
  it("pads a semantic version to the four parts the Store expects", () => {
    expect(toIdentityVersion("0.37.0")).toBe("0.37.0.0");
    expect(toIdentityVersion("1.2.3.4")).toBe("1.2.3.4");
    expect(toIdentityVersion("0.37.0+build.5")).toBe("0.37.0.0");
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

describe("MSIX identity evaluation", () => {
  it("allows the placeholder publisher outside a release build", () => {
    const result = evaluateMsixIdentity({
      identityName: "GridScalr",
      publisher: MSIX_PUBLISHER_PLACEHOLDER,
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
      identityName: "GridScalr",
      publisher: MSIX_PUBLISHER_PLACEHOLDER,
      packageVersion: "0.36.0",
      release: true,
    });
    expect(result.ok).toBe(false);
    expect(codes(result.issues)).toEqual(["publisher-placeholder"]);
    expect(result.issues[0].message).toContain("Partner Center");
  });

  it("accepts a real publisher and the package version", () => {
    const result = evaluateMsixIdentity({
      identityName: "MajorJohnDoe.GridScalr",
      publisher: "CN=MajorJohnDoe",
      packageVersion: "0.36.0",
      release: true,
    });
    expect(result.ok).toBe(true);
    expect(result.placeholder).toBe(false);
  });

  it("fails a malformed identity name or publisher", () => {
    expect(
      codes(
        evaluateMsixIdentity({
          identityName: "ab",
          publisher: "CN=MajorJohnDoe",
          packageVersion: "0.36.0",
          release: true,
        }).issues,
      ),
    ).toEqual(["identity-name-invalid"]);
    expect(
      codes(
        evaluateMsixIdentity({
          identityName: "GridScalr",
          publisher: "MajorJohnDoe",
          packageVersion: "0.36.0",
          release: true,
        }).issues,
      ),
    ).toEqual(["publisher-invalid"]);
  });

  it("fails a version that does not equal package.json padded to four parts", () => {
    const result = evaluateMsixIdentity({
      identityName: "GridScalr",
      publisher: "CN=MajorJohnDoe",
      version: "0.36.1",
      packageVersion: "0.36.0",
      release: true,
    });
    expect(codes(result.issues)).toEqual(["identity-version-mismatch"]);
    expect(result.issues[0].message).toContain("0.36.0.0");
  });

  it("reports a prerelease as an identity issue instead of throwing", () => {
    const result = evaluateMsixIdentity({
      identityName: "GridScalr",
      publisher: "CN=MajorJohnDoe",
      version: "0.37.0-beta.1",
      packageVersion: "0.37.0-beta.1",
      release: true,
    });
    expect(codes(result.issues)).toContain("identity-version-invalid");
  });
});

describe("AppxManifest template", () => {
  it("renders every token and escapes XML values", () => {
    const rendered = renderAppxManifest(template, {
      IDENTITY_NAME: "GridScalr",
      PUBLISHER: "CN=A & B",
      IDENTITY_VERSION: "0.36.0.0",
    });
    expect(rendered).not.toContain("{{");
    expect(rendered).toContain('Name="GridScalr"');
    expect(rendered).toContain('Publisher="CN=A &amp; B"');
    expect(rendered).toContain('Version="0.36.0.0"');
  });

  it("throws instead of leaving a token unrendered", () => {
    expect(() => renderAppxManifest(template, { IDENTITY_NAME: "GridScalr" })).toThrow(
      /\{\{PUBLISHER\}\} has no value/,
    );
    expect(() => renderAppxManifest("", {})).toThrow(/empty/);
  });

  it("carries a full-trust application, a logo set and the .gridscalr association", () => {
    expect(template).toContain('Executable="gridscalr.exe"');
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

  it("checks the identity and file association in the unpacked manifest", () => {
    const xml = renderAppxManifest(template, {
      IDENTITY_NAME: IDENTITY.identityName,
      PUBLISHER: IDENTITY.publisher,
      IDENTITY_VERSION: IDENTITY.version,
    });
    expect(verifyPackedManifest(xml, IDENTITY)).toEqual({ ok: true, issues: [] });

    const wrongVersion = verifyPackedManifest(xml, { ...IDENTITY, version: "0.36.1.0" });
    expect(codes(wrongVersion.issues)).toContain("manifest-identity-mismatch");

    const noAssociation = verifyPackedManifest(
      xml.replace("<uap:FileType>.gridscalr</uap:FileType>", ""),
      IDENTITY,
    );
    expect(codes(noAssociation.issues)).toEqual(["manifest-file-association-missing"]);

    const noTrust = verifyPackedManifest(
      xml.replace('EntryPoint="Windows.FullTrustApplication"', ""),
      IDENTITY,
    );
    expect(codes(noTrust.issues)).toEqual(["manifest-full-trust-missing"]);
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
  });

  it("uploads the unsigned package under a stable artifact name", () => {
    expect(workflow).toContain("actions/upload-artifact@");
    expect(workflow).toContain("name: gridscalr-msix-unsigned");
    expect(workflow).toContain("src-tauri/target/msix/");
  });

  it("does not run the packaging step in the release workflow yet", () => {
    const release = read(".github", "workflows", "release.yml");
    expect(release).not.toContain("build-msix.mjs");
    expect(release).not.toContain("MSIX_PUBLISHER");
  });
});

describe("MSIX documentation", () => {
  it("records the packaging steps, the two parameters and the manual checks", () => {
    const releasing = read("docs", "releasing.md");
    expect(releasing).toContain("scripts/build-msix.mjs");
    expect(releasing).toContain("MSIX_IDENTITY_NAME");
    expect(releasing).toContain("MSIX_PUBLISHER");
    expect(releasing).toContain(MSIX_PUBLISHER_PLACEHOLDER);
    expect(releasing).toContain("makeappx");
    expect(releasing).toContain("Add-AppxPackage");
    expect(releasing).toContain("single instance");
    expect(releasing).toContain("Explorer");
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
