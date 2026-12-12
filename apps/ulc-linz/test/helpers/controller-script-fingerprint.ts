/**
 * Shared deterministic two-lane FNV-1a checksum for emitted, read-only
 * browser-controller strings. Expected values are pinned to previous HEADs.
 * This protects source-only extraction, not cryptographic release signing.
 */
export function controllerScriptFingerprint(value: string): string {
  const hash = (seed: number) => {
    let result = seed;
    for (let index = 0; index < value.length; index += 1) {
      result = Math.imul(result ^ value.charCodeAt(index), 0x01000193);
    }
    return (result >>> 0).toString(16).padStart(8, "0");
  };
  return hash(0x811c9dc5) + hash(0x7dc4e1f3);
}
