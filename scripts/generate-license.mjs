// Local seller helper to generate offline Pro activation keys for paying buyers.
// Usage: node scripts/generate-license.mjs ORDER-2027-001
const LICENSE_PREFIX = 'LPIS';
const LICENSE_SALT = 'LOCALPDF-STUDIO-2027-PRO-VERIFY';

function fnv1aHex(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function generateLicenseKey(seed) {
  const cleaned = String(seed).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned) {
    throw new Error('Provide a non-empty order ID or buyer seed.');
  }
  const part1 = fnv1aHex(`${cleaned}:A:${LICENSE_SALT}`).slice(0, 4);
  const part2 = fnv1aHex(`${cleaned}:B:${LICENSE_SALT}`).slice(4, 8);
  const checksum = fnv1aHex(`${LICENSE_PREFIX}:${part1}:${part2}:${LICENSE_SALT}`).slice(0, 4);
  return `${LICENSE_PREFIX}-${part1}-${part2}-${checksum}`;
}

const seed = process.argv[2];
if (!seed) {
  console.log('Usage: node scripts/generate-license.mjs <ORDER_ID>');
  process.exit(1);
}
console.log(generateLicenseKey(seed));
