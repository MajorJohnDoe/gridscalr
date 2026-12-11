export interface RecoveryCenterOpenOptions {
  /** Opened over Preferences: the center shows no second footer Close button. */
  fromPreferences?: boolean;
}

type RecoveryCenterHandler = (options?: RecoveryCenterOpenOptions) => Promise<void>;

let handler: RecoveryCenterHandler | null = null;

/** Registered by the session controller; Preferences and the welcome screen call it. */
export function setRecoveryCenterHandler(next: RecoveryCenterHandler | null): void {
  handler = next;
}

/** Opens the recovery center from any entry point, including an empty store. */
export function openRecoveryCenter(options?: RecoveryCenterOpenOptions): Promise<void> {
  return handler ? handler(options) : Promise.resolve();
}
