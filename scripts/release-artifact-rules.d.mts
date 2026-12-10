export interface ArtifactIssue {
  code: string;
  message: string;
}

export interface ChecksumEntry {
  hash: string;
  name: string;
}

export interface InvalidChecksumLine {
  line: number;
  text: string;
  reason: string;
}

export interface ParsedChecksums {
  entries: ChecksumEntry[];
  invalid: InvalidChecksumLine[];
}

export interface ChecksumListingInput {
  text?: string;
  files?: Record<string, string>;
  requiredNames?: string[];
}

export interface ChecksumListingResult {
  ok: boolean;
  issues: ArtifactIssue[];
  entries: ChecksumEntry[];
}

export interface ReleasePlatforms {
  present: string[];
  mandatoryPresent: boolean;
  missingBestEffort: string[];
}

export interface RequiredChecksumNamesInput {
  /** Required: `requiredChecksumNames` throws on a missing or malformed version. */
  version: string;
  present?: string[];
}

export interface LipoInfo {
  architectures: string[];
  fat: boolean;
}

export interface MacBundleInput {
  expectedVersion: string;
  bundleVersion?: string | null;
  bundleIdentifier?: string | null;
  appPresent?: boolean;
  executablePresent?: boolean;
  lipoInfo?: string | null;
}

export interface MacBundleResult {
  ok: boolean;
  issues: ArtifactIssue[];
  architectures: string[];
  fat: boolean;
}

export declare const MACOS_APP_NAME: string;
export declare const MACOS_BUNDLE_IDENTIFIER: string;
export declare const MACOS_BUNDLE_EXECUTABLE: string;
export declare const MACOS_EXECUTABLE_PATH: string;
export declare const MACOS_REQUIRED_ARCHITECTURES: readonly string[];
export declare const MANDATORY_PLATFORM: string;
export declare const BEST_EFFORT_PLATFORMS: readonly string[];
export declare const PLATFORM_LABELS: Readonly<Record<string, string>>;

export declare function expectedMacArtifacts(version: string): string[];
export declare function expectedWindowsArtifacts(version: string): string[];
export declare function classifyReleaseArtifacts(fileNames?: string[]): ReleasePlatforms;
export declare function requiredChecksumNames(input: RequiredChecksumNamesInput): string[];
export declare function parseLipoInfo(text: string | null | undefined): LipoInfo;
export declare function parseChecksumText(text: string | null | undefined): ParsedChecksums;
export declare function verifyChecksumListing(input?: ChecksumListingInput): ChecksumListingResult;
export declare function evaluateMacBundle(input?: MacBundleInput): MacBundleResult;
export declare function describeIssues(issues: ArtifactIssue[]): string;
