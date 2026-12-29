import { invoke } from "@tauri-apps/api/core";
import { bytesToBase64 } from "../../../io/base64";

/** Writes a derived excerpt PDF through the guarded atomic binary command. */
export async function writeExcerptBinary(
  path: string,
  bytes: Uint8Array,
  protectedPaths: readonly string[],
): Promise<void> {
  await invoke("write_binary_base64", {
    path,
    data: bytesToBase64(bytes),
    protectedPaths: [...protectedPaths],
  });
}
