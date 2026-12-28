import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
  scryptSync,
} from 'node:crypto';
import argon2 from 'argon2';

export function normalizeEmail(email) {
  return String(email || '')
    .trim()
    .toLowerCase();
}

export function hashToken(token, pepper) {
  return createHash('sha256').update(`${pepper}:${token}`).digest('hex');
}

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function createOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function alphabetRange(start, end, skip = '') {
  let alphabet = '';
  for (let code = start.charCodeAt(0); code <= end.charCodeAt(0); code += 1) {
    const char = String.fromCharCode(code);
    if (!skip.includes(char)) {
      alphabet += char;
    }
  }
  return alphabet;
}

const PASSWORD_UPPER = alphabetRange('A', 'Z', 'IO');
const PASSWORD_LOWER = alphabetRange('a', 'z', 'l');
const PASSWORD_DIGITS = alphabetRange('2', '9');
const PASSWORD_SYMBOLS = ['!', '@', '#', '$', '%'].join('');
const PASSWORD_ALPHABET = `${PASSWORD_UPPER}${PASSWORD_LOWER}${PASSWORD_DIGITS}${PASSWORD_SYMBOLS}`;

function pickChar(alphabet) {
  return alphabet[randomInt(0, alphabet.length)];
}

export function createTemporaryPassword(length = 14) {
  const size = Math.max(length, 12);
  const chars = [
    pickChar(PASSWORD_UPPER),
    pickChar(PASSWORD_LOWER),
    pickChar(PASSWORD_DIGITS),
    pickChar(PASSWORD_SYMBOLS),
  ];

  while (chars.length < size) {
    chars.push(pickChar(PASSWORD_ALPHABET));
  }

  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index + 1);
    [chars[index], chars[swapIndex]] = [chars[swapIndex], chars[index]];
  }

  return chars.join('');
}

export async function hashPassword(password) {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(hash, password) {
  if (!hash) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

function encryptionKey(secret) {
  return scryptSync(secret, 'tenantsaas-mfa', 32);
}

export function encryptSecret(plainText, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecret(payload, secret) {
  const [ivPart, tagPart, dataPart] = String(payload || '').split('.');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(secret),
    Buffer.from(ivPart, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function parseTtlToSeconds(ttl) {
  const match = /^(\d+)([smhd])$/.exec(ttl);
  if (!match) {
    return 600;
  }

  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * multipliers[unit];
}
