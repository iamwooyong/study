import {
  createHash,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { query } from '../../db.ts';
import type { MemberRole, MemberStatus } from '../../domain/enums.ts';
import { AppError } from '../../http/errors.ts';

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export type Member = {
  id: string;
  loginId: string;
  nickname: string;
  role: MemberRole;
  status: MemberStatus;
};

export const MEMBER_COLUMNS =
  'id, login_id AS "loginId", nickname, role, status';

export const AUTH_SESSION_DAYS = 14;

const KEY_LENGTH = 64;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, KEY_LENGTH);
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(
  pw: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split(':');
  const [scheme, saltHex, hashHex] = parts;
  if (
    parts.length !== 3 ||
    scheme !== 'scrypt' ||
    saltHex === undefined ||
    hashHex === undefined ||
    !/^[0-9a-f]+$/.test(saltHex) ||
    !/^[0-9a-f]+$/.test(hashHex) ||
    hashHex.length !== KEY_LENGTH * 2
  ) {
    return false;
  }
  const actual = await scrypt(pw, Buffer.from(saltHex, 'hex'), KEY_LENGTH);
  return timingSafeEqual(actual, Buffer.from(hashHex, 'hex'));
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function signUpMember(input: {
  loginId: string;
  password: string;
  nickname: string;
  now: Date;
}): Promise<Member> {
  const passwordHash = await hashPassword(input.password);
  const { rows } = await query<Member>(
    `INSERT INTO member (login_id, password_hash, nickname, role, status, consent_agreed_at, signed_up_at)
     VALUES ($1, $2, $3, 'LEARNER', 'PENDING', $4, $4)
     RETURNING ${MEMBER_COLUMNS}`,
    [input.loginId, passwordHash, input.nickname, input.now],
  );
  const member = rows[0];
  if (!member) throw new Error('member insert returned no row');
  return member;
}

// 아이디가 없을 때도 scrypt를 1회 돌려 응답 시간으로 아이디 존재가 새지 않게 한다
const dummyHashPromise = hashPassword(randomBytes(16).toString('hex'));

export async function logInMember(input: {
  loginId: string;
  password: string;
  now: Date;
}): Promise<{ member: Member; token: string }> {
  const { rows } = await query<Member & { passwordHash: string }>(
    `SELECT ${MEMBER_COLUMNS}, password_hash AS "passwordHash" FROM member WHERE login_id = $1`,
    [input.loginId],
  );
  const row = rows[0];
  const ok = await verifyPassword(
    input.password,
    row ? row.passwordHash : await dummyHashPromise,
  );
  if (!row || !ok) throw new AppError('INVALID_CREDENTIALS');
  if (row.status === 'PENDING') throw new AppError('MEMBER_PENDING');
  if (row.status === 'REJECTED') throw new AppError('MEMBER_REJECTED');

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(
    input.now.getTime() + AUTH_SESSION_DAYS * 24 * 60 * 60 * 1000,
  );
  await query(
    'INSERT INTO auth_session (member_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [row.id, hashToken(token), expiresAt],
  );
  const { passwordHash: _omit, ...member } = row;
  return { member, token };
}

export async function logOutMember(token: string): Promise<void> {
  await query('DELETE FROM auth_session WHERE token_hash = $1', [
    hashToken(token),
  ]);
}

export async function findAuthMember(
  token: string,
  now: Date,
): Promise<Member | null> {
  const { rows } = await query<Member>(
    `SELECT m.id, m.login_id AS "loginId", m.nickname, m.role, m.status
     FROM auth_session a JOIN member m ON m.id = a.member_id
     WHERE a.token_hash = $1 AND a.expires_at > $2 AND m.status = 'APPROVED'`,
    [hashToken(token), now],
  );
  return rows[0] ?? null;
}
