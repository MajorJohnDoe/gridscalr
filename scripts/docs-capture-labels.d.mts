export const CAPTURE_LABEL_KEYS: Record<string, string>;
export const CAPTURE_LOCALES: string[];

export interface CaptureLabels {
  [semantic: string]: string | RegExp | ((name: string) => string);
  countTypeNameFor(name: string): string;
  helpSearchQuery: string;
}

export function captureLabels(locale?: string): CaptureLabels;
