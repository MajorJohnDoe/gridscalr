export interface MsixIssue {
  code: string;
  message: string;
  path?: string;
}

export interface MsixAsset {
  file: string;
  width: number;
  height: number;
}

export interface MsixIdentityInput {
  identityName?: string;
  publisher?: string;
  publisherDisplayName?: string;
  version?: string;
  packageVersion?: string;
  release?: boolean;
  devUnsigned?: boolean;
}

export interface MsixIdentityResult {
  ok: boolean;
  issues: MsixIssue[];
  identityVersion: string | null;
  placeholder: boolean;
}

export interface PackageEntry {
  path: string;
  size: number;
}

export interface PackageComparisonInput {
  layout?: PackageEntry[];
  unpacked?: PackageEntry[];
  presenceOnly?: readonly string[];
}

export interface PackageComparisonResult {
  ok: boolean;
  issues: MsixIssue[];
}

export interface PackedManifestInput {
  identityName?: string;
  publisher?: string;
  version?: string;
}

export interface PngSize {
  width: number;
  height: number;
}

export declare const MSIX_PUBLISHER_PLACEHOLDER: string;
export declare const MSIX_PUBLISHER_DISPLAY_NAME_PLACEHOLDER: string;
export declare const MSIX_IDENTITY_PLACEHOLDER: string;
export declare const MSIX_UNSIGNED_PUBLISHER_OID: string;
export declare const MSIX_VERSION_PART_MAX: number;
export declare const MSIX_EXECUTABLE: string;
export declare const MSIX_FILE_EXTENSION: string;
export declare const MSIX_ASSETS: readonly MsixAsset[];
export declare const MSIX_CONTAINER_FILES: readonly string[];
export declare const MSIX_CONTAINER_PREFIXES: readonly string[];
export declare const MSIX_PRESENCE_ONLY_FILES: readonly string[];

export declare function toIdentityVersion(version: string): string;
export declare function isPlaceholderPublisher(publisher: string): boolean;
export declare function carriesUnsignedPublisherOid(publisher: string): boolean;
export declare function unsignedPublisher(publisher: string): string;
export declare function evaluateMsixIdentity(input?: MsixIdentityInput): MsixIdentityResult;
export declare function escapeXml(value: unknown): string;
export declare function renderAppxManifest(
  template: string,
  values?: Record<string, string | number>,
): string;
export declare function pngDimensions(buffer: Buffer | null | undefined): PngSize | null;
export declare function comparePackageContents(
  input?: PackageComparisonInput,
): PackageComparisonResult;
export declare function verifyPackedManifest(
  xml: string,
  expected?: PackedManifestInput,
): PackageComparisonResult;
export declare function describeIssues(issues: MsixIssue[]): string;
