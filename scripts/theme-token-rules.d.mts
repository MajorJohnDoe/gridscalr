export const THEMES: string[];

export const DIALOG_TOKENS: string[];

export const SHARED_DARK_DIALOG_THEMES: string[];

export const REQUIRED: string[];

export const DIALOG_COMPOSITE_MINIMUM: number;

export interface DialogCompositeCheck {
  foreground: string;
  background: string;
  ratio: number;
}

export function dialogCompositeChecks(tokens: Map<string, string>): DialogCompositeCheck[];

export function parseTokens(css: string): Map<string, string>;

export function parseSharedDarkDialogTokens(css: string): Map<string, string>;

export function checkThemeTokens(
  theme: string,
  css: string,
  sharedDialogTokens?: Map<string, string> | null,
): string[];
