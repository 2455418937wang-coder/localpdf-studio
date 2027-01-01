export const LICENSE_STORAGE_KEY = 'localpdf_studio_pro_license_v1';
const LICENSE_PREFIX = 'LPIS';
const LICENSE_SALT = 'LOCALPDF-STUDIO-2027-PRO-VERIFY';

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function normalizeLicenseKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Computes the deterministic 4-character checksum block for a given 8-character payload.
 * Format: LPIS-XXXX-XXXX-CCCC
 */
export function computeLicenseChecksum(part1: string, part2: string): string {
  const digest = fnv1aHex(`${LICENSE_PREFIX}:${part1}:${part2}:${LICENSE_SALT}`);
  return digest.slice(0, 4);
}

export function generateLicenseKey(seed: string): string {
  const cleaned = seed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hashA = fnv1aHex(`${cleaned}:A:${LICENSE_SALT}`);
  const hashB = fnv1aHex(`${cleaned}:B:${LICENSE_SALT}`);
  const part1 = hashA.slice(0, 4);
  const part2 = hashB.slice(4, 8);
  const checksum = computeLicenseChecksum(part1, part2);
  return `${LICENSE_PREFIX}-${part1}-${part2}-${checksum}`;
}

export function isValidLicenseKey(raw: string): boolean {
  const normalized = normalizeLicenseKey(raw);
  const match = /^LPIS-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(normalized);
  if (!match) return false;
  const [, part1, part2, checksum] = match;
  return checksum === computeLicenseChecksum(part1, part2);
}

export function loadSavedLicense(): string | null {
  try {
    const saved = window.localStorage.getItem(LICENSE_STORAGE_KEY);
    if (saved && isValidLicenseKey(saved)) {
      return normalizeLicenseKey(saved);
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLicense(raw: string): boolean {
  const normalized = normalizeLicenseKey(raw);
  if (!isValidLicenseKey(normalized)) return false;
  try {
    window.localStorage.setItem(LICENSE_STORAGE_KEY, normalized);
  } catch {
    // Storage may be unavailable in strict private mode; still allow session unlock.
  }
  return true;
}

export function clearLicense(): void {
  try {
    window.localStorage.removeItem(LICENSE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors.
  }
}
