export interface ScreenshotShot {
  file: string;
  title: string;
  alt: string;
  description: string;
  sv: { title: string; alt: string; description: string };
}

export const shots: ScreenshotShot[];

export function shotsForLocale(locale?: string): Array<Omit<ScreenshotShot, "sv">>;

export function isCopiedEnglishMetadata(
  localized: { title?: string; alt?: string; description?: string } | null | undefined,
  english: { title?: string; alt?: string; description?: string } | null | undefined,
): boolean;
