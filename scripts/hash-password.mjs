// Usage: node scripts/hash-password.mjs <password>
// Prints a random salt and PBKDF2-SHA-256 (310,000 iterations) hash, base64, for src/data/defaults.ts.
import { webcrypto as crypto } from 'node:crypto';
const pw = process.argv[2];
if (!pw) { console.error('usage: node scripts/hash-password.mjs <password>'); process.exit(1); }
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256);
const b64 = (u) => Buffer.from(u).toString('base64');
console.log(JSON.stringify({ passwordSalt: b64(salt), passwordHash: b64(new Uint8Array(bits)), iterations: 310000 }));
