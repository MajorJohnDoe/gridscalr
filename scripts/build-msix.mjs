/**
 * Builds an unsigned MSIX for the Microsoft Store channel.
 *
 * Tauri 2 does not produce MSIX, so this script assembles the package layout
 * itself: the release `gridscalr.exe`, the `bundle.resources` from
 * `src-tauri/tauri.conf.json`, the committed logos and a rendered
 * `AppxManifest.xml`. It then runs `makeappx pack`, unpacks the result and
 * compares the file list and manifest identity before reporting the size.
 *
 * Windows only: `makeappx.exe` ships with the Windows SDK. Use
 * `--release` (or a tag build through `GITHUB_REF`) to refuse the placeholder
 * identity and any version the Store rejects; a pull request build deliberately
 * uses the placeholder. `--dev-unsigned` appends Microsoft's unsigned-package
 * OID and produces a Windows 11 test-only package; it is refused in release
 * mode. The plain unsigned package cannot be installed, because Windows only
 * deploys signed packages.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import {
  MSIX_ASSETS,
  MSIX_EXECUTABLE,
  MSIX_IDENTITY_PLACEHOLDER,
  MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER,
  MSIX_PUBLISHER_PLACEHOLDER,
  comparePackageContents,
  describeIssues,
  evaluateMsixIdentity,
  pngDimensions,
  renderAppxManifest,
  unsignedPublisher,
  verifyPackedManifest,
} from "./msix-rules.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const SRC_TAURI = join(ROOT, "src-tauri");
const MSIX_DIR = join(SRC_TAURI, "msix");
const VALUE_FLAGS = new Set([
  "identity",
  "publisher",
  "publisher-display-name",
  "version",
  "exe",
  "out",
  "layout",
  "unpacked",
]);
const BOOLEAN_FLAGS = new Set(["dev-unsigned", "release", "help"]);

function parseArguments(argv) {
  const options = { release: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index];
    if (!raw.startsWith("--")) throw new Error(`Unexpected argument "${raw}".`);
    const name = raw.slice(2);
    if (BOOLEAN_FLAGS.has(name)) {
      options[name] = true;
      continue;
    }
    if (!VALUE_FLAGS.has(name)) throw new Error(`Unknown option --${name}.`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`Option --${name} needs a value.`);
    }
    options[name] = value;
    index += 1;
  }
  return options;
}

function fail(message) {
  throw new Error(message);
}

async function readPackages() {
  const packageJson = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
  const tauri = JSON.parse(await readFile(join(SRC_TAURI, "tauri.conf.json"), "utf8"));
  if (typeof packageJson.version !== "string" || packageJson.version.length === 0) {
    fail("package.json has no version.");
  }
  return { packageJson, tauri };
}

async function listFiles(directory) {
  const files = [];
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const absolute = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute);
      } else if (entry.isFile()) {
        const info = await stat(absolute);
        files.push({
          path: relative(directory, absolute).split(sep).join("/").replace(/\\/g, "/"),
          size: info.size,
        });
      }
    }
  }
  await walk(directory);
  return files.sort((left, right) => left.path.localeCompare(right.path));
}

async function copyAssets(layout) {
  const assets = join(layout, "Assets");
  await mkdir(assets, { recursive: true });
  for (const asset of MSIX_ASSETS) {
    const source = join(MSIX_DIR, "assets", asset.file);
    if (!existsSync(source)) fail(`Missing MSIX asset ${source}.`);
    const buffer = await readFile(source);
    const size = pngDimensions(buffer);
    if (!size || size.width !== asset.width || size.height !== asset.height) {
      fail(
        `${asset.file} is not a ${asset.width}×${asset.height} PNG; ` +
          `found ${size ? `${size.width}×${size.height}` : "an unreadable file"}.`,
      );
    }
    await cp(source, join(assets, asset.file));
  }
}

async function copyResources(layout, resources) {
  if (!resources) return;
  const entries =
    typeof resources === "object" && !Array.isArray(resources)
      ? Object.entries(resources)
      : Array.isArray(resources)
        ? resources.map((source) => {
            if (typeof source !== "string") fail("A Tauri resource entry must be a string.");
            return [source, basename(source)];
          })
        : fail("bundle.resources must be an object or an array.");

  for (const [source, destination] of entries) {
    if (typeof destination !== "string" || destination.length === 0) {
      fail(`The resource "${source}" has no destination path.`);
    }
    const absoluteSource = resolve(SRC_TAURI, source);
    const absoluteDestination = resolve(layout, destination);
    if (
      absoluteDestination !== layout &&
      !absoluteDestination.startsWith(`${resolve(layout)}${sep}`)
    ) {
      fail(`The resource destination "${destination}" escapes the package layout.`);
    }
    if (!existsSync(absoluteSource)) {
      fail(`The configured resource ${absoluteSource} is missing. Build the app before packaging.`);
    }
    await cp(absoluteSource, absoluteDestination, { recursive: true, force: true });
  }
}

function compareVersionDirectories(left, right) {
  const a = left.split(".").map((part) => Number(part));
  const b = right.split(".").map((part) => Number(part));
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (b[index] ?? 0) - (a[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Finds `makeappx.exe` on PATH or in the newest installed Windows 10/11 SDK. */
function findMakeappx() {
  if (process.platform !== "win32") {
    fail("MSIX packaging requires Windows and makeappx.exe from the Windows SDK.");
  }
  const onPath = spawnSync("where", ["makeappx"], { encoding: "utf8" });
  if (onPath.status === 0) {
    const first = onPath.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (first) return first;
  }

  const kitsRoot = join(
    process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    "Windows Kits",
    "10",
    "bin",
  );
  if (existsSync(kitsRoot)) {
    const candidates = readdirSync(kitsRoot)
      .filter((name) => /^\d+(?:\.\d+)+$/.test(name))
      .sort(compareVersionDirectories);
    for (const version of candidates) {
      for (const architecture of ["x64", "x86"]) {
        const candidate = join(kitsRoot, version, architecture, "makeappx.exe");
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  fail(
    "makeappx.exe is missing. Install the Windows 10/11 SDK, or run the package step on windows-latest.",
  );
}

function run(command, args) {
  console.log(`> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) fail(`${command} could not run: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} exited with status ${result.status}.`);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    console.log(
      "Usage: node scripts/build-msix.mjs [--release] [--dev-unsigned]\n" +
        "         [--identity NAME] [--publisher DN] [--publisher-display-name NAME]\n" +
        "         [--version X.Y.Z] [--exe PATH] [--out PATH] [--layout PATH] [--unpacked PATH]\n\n" +
        "Environment: MSIX_IDENTITY_NAME, MSIX_PUBLISHER,\n" +
        "             MSIX_PUBLISHER_DISPLAY_NAME, GITHUB_REF",
    );
    return;
  }

  const { packageJson, tauri } = await readPackages();
  const release =
    options.release === true || (process.env.GITHUB_REF ?? "").startsWith("refs/tags/");
  const devUnsigned = options["dev-unsigned"] === true;
  const identityName =
    options.identity ?? process.env.MSIX_IDENTITY_NAME ?? MSIX_IDENTITY_PLACEHOLDER;
  const basePublisher =
    options.publisher ?? process.env.MSIX_PUBLISHER ?? MSIX_PUBLISHER_PLACEHOLDER;
  const publisher = devUnsigned ? unsignedPublisher(basePublisher) : basePublisher;
  const publisherDisplayName =
    options["publisher-display-name"] ??
    process.env.MSIX_PUBLISHER_DISPLAY_NAME ??
    MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER;
  const version = options.version ?? packageJson.version;

  const identity = evaluateMsixIdentity({
    identityName,
    publisher,
    publisherDisplayName,
    version,
    packageVersion: packageJson.version,
    release,
    devUnsigned,
  });
  if (!identity.ok) {
    console.error(
      `The MSIX identity is not valid${release ? " for a release build" : ""}:\n` +
        describeIssues(identity.issues),
    );
    process.exitCode = 1;
    return;
  }

  const makeappx = findMakeappx();
  console.log(`makeappx: ${makeappx}`);

  const executable = resolve(options.exe ?? join(SRC_TAURI, "target", "release", MSIX_EXECUTABLE));
  if (!existsSync(executable)) {
    fail(`${executable} is missing. Run "npm run tauri build -- --no-bundle" before packaging.`);
  }

  const layout = resolve(options.layout ?? join(SRC_TAURI, "target", "msix", "layout"));
  const unpacked = resolve(options.unpacked ?? join(SRC_TAURI, "target", "msix", "unpacked"));
  const output = resolve(
    options.out ??
      join(
        SRC_TAURI,
        "target",
        "msix",
        `GridScalr_${packageJson.version}_x64_${devUnsigned ? "unsigned-dev" : "unsigned"}.msix`,
      ),
  );

  await rm(layout, { recursive: true, force: true });
  await rm(unpacked, { recursive: true, force: true });
  await mkdir(layout, { recursive: true });
  await mkdir(dirname(output), { recursive: true });

  await cp(executable, join(layout, MSIX_EXECUTABLE));
  await copyAssets(layout);
  await copyResources(layout, tauri.bundle?.resources);

  const template = await readFile(join(MSIX_DIR, "AppxManifest.xml.in"), "utf8");
  const manifest = renderAppxManifest(template, {
    IDENTITY_NAME: identityName,
    PUBLISHER: publisher,
    IDENTITY_VERSION: identity.identityVersion,
    MSIX_PUBLISHER_DISPLAY_NAME: publisherDisplayName,
    MSIX_EXECUTABLE,
  });
  await writeFile(join(layout, "AppxManifest.xml"), manifest, "utf8");

  run(makeappx, ["pack", "/d", layout, "/p", output, "/o"]);
  run(makeappx, ["unpack", "/p", output, "/d", unpacked, "/o"]);

  const comparison = comparePackageContents({
    layout: await listFiles(layout),
    unpacked: await listFiles(unpacked),
  });
  const packedManifest = verifyPackedManifest(
    await readFile(join(unpacked, "AppxManifest.xml"), "utf8"),
    {
      identityName,
      publisher,
      version: identity.identityVersion,
    },
  );
  const issues = [...comparison.issues, ...packedManifest.issues];
  if (issues.length > 0) {
    console.error(`The packed MSIX does not match the layout:\n${describeIssues(issues)}`);
    process.exitCode = 1;
    return;
  }

  const { size } = await stat(output);
  const mebibytes = (size / (1024 * 1024)).toFixed(2);
  console.log(`\nMSIX package: ${output}`);
  console.log(`Size: ${size} bytes (${mebibytes} MiB)`);
  console.log(
    `Identity: ${identityName} ${identity.identityVersion} (${publisher})` +
      `${identity.placeholder ? " [placeholder publisher]" : ""}` +
      `${devUnsigned ? " [dev unsigned, test only]" : ""}`,
  );
  console.log(`Publisher display name: ${publisherDisplayName}`);
  console.log(`Verified payload files: ${(await listFiles(layout)).length}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
