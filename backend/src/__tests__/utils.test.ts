import { generateToken, verifyToken } from '../utils/jwt';
import { hashPassword, comparePassword } from '../utils/password';

describe('JWT utils', () => {
  const payload = { id: 'user-1', email: 'test@example.com' };

  it('generates a token that verifies back to the payload', () => {
    const token = generateToken(payload);
    const decoded = verifyToken(token);
    expect(decoded.id).toBe(payload.id);
    expect(decoded.email).toBe(payload.email);
  });

  it('throws on an invalid token', () => {
    expect(() => verifyToken('bad.token.here')).toThrow();
  });

  it('throws on a tampered token', () => {
    const token = generateToken(payload);
    expect(() => verifyToken(token + 'x')).toThrow();
  });
});

describe('Password utils', () => {
  it('hashPassword produces a hash different from the original', async () => {
    const hash = await hashPassword('mypassword');
    expect(hash).not.toBe('mypassword');
    expect(hash.length).toBeGreaterThan(20);
  });

  it('comparePassword returns true for matching password', async () => {
    const hash = await hashPassword('correct');
    expect(await comparePassword('correct', hash)).toBe(true);
  });

  it('comparePassword returns false for wrong password', async () => {
    const hash = await hashPassword('correct');
    expect(await comparePassword('wrong', hash)).toBe(false);
  });
});
