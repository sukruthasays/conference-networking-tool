/**
 * Tests for express-validator middleware chains (signupValidation, loginValidation,
 * createEventValidation, updateProfileValidation) by running them against mock
 * req/res/next objects using the actual express-validator run() API.
 */
import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { signupValidation, signup, loginValidation, login } from '../controllers/authController';
import { updateProfileValidation, updateProfile } from '../controllers/userController';
import { createEventValidation, createEvent } from '../controllers/eventController';
import pool from '../config/database';

const mockPool = pool as jest.Mocked<typeof pool>;

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

async function runValidators(validators: any[], body: object) {
  const req = { body, headers: {}, params: {}, query: {} } as unknown as Request;
  for (const v of validators) {
    await v.run(req);
  }
  return req;
}

describe('signupValidation middleware', () => {
  it('passes for valid signup body', async () => {
    const req = await runValidators(signupValidation, {
      email: 'a@b.com',
      password: 'password123',
      first_name: 'Alice',
      last_name: 'Smith',
    });
    expect(validationResult(req).isEmpty()).toBe(true);
  });

  it('fails when email is invalid', async () => {
    const req = await runValidators(signupValidation, {
      email: 'not-an-email',
      password: 'password123',
      first_name: 'Alice',
      last_name: 'Smith',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when password is too short', async () => {
    const req = await runValidators(signupValidation, {
      email: 'a@b.com',
      password: 'short',
      first_name: 'Alice',
      last_name: 'Smith',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when first_name is missing', async () => {
    const req = await runValidators(signupValidation, {
      email: 'a@b.com',
      password: 'password123',
      last_name: 'Smith',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('calls signup handler and returns 400 when validation errors exist', async () => {
    const req = await runValidators(signupValidation, {
      email: 'bad',
      password: 'pw',
      first_name: '',
      last_name: 'Smith',
    });
    const res = mockRes();
    await signup(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ errors: expect.any(Array) }));
  });
});

describe('loginValidation middleware', () => {
  it('passes for valid login body', async () => {
    const req = await runValidators(loginValidation, {
      email: 'a@b.com',
      password: 'anything',
    });
    expect(validationResult(req).isEmpty()).toBe(true);
  });

  it('fails when email is invalid', async () => {
    const req = await runValidators(loginValidation, {
      email: 'bad',
      password: 'pw',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when password is empty', async () => {
    const req = await runValidators(loginValidation, {
      email: 'a@b.com',
      password: '',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('calls login handler and returns 400 when validation errors exist', async () => {
    const req = await runValidators(loginValidation, {
      email: 'not-email',
      password: '',
    });
    const res = mockRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('updateProfileValidation middleware', () => {
  it('passes for partial update', async () => {
    const req = await runValidators(updateProfileValidation, { bio: 'Hello' });
    expect(validationResult(req).isEmpty()).toBe(true);
  });

  it('fails when first_name is empty string', async () => {
    const req = await runValidators(updateProfileValidation, { first_name: '' });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when linkedin_url is not a URL', async () => {
    const req = await runValidators(updateProfileValidation, { linkedin_url: 'not-a-url' });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when skills is not an array', async () => {
    const req = await runValidators(updateProfileValidation, { skills: 'JS' });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('calls updateProfile handler and returns 400 when validation errors exist', async () => {
    const req = await runValidators(updateProfileValidation, { first_name: '' });
    (req as any).user = { id: 'u1' };
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('createEventValidation middleware', () => {
  it('passes for valid event body', async () => {
    const req = await runValidators(createEventValidation, {
      title: 'Workshop',
      start_time: '2026-01-01T10:00:00Z',
    });
    expect(validationResult(req).isEmpty()).toBe(true);
  });

  it('fails when title is missing', async () => {
    const req = await runValidators(createEventValidation, {
      start_time: '2026-01-01T10:00:00Z',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when start_time is not ISO8601', async () => {
    const req = await runValidators(createEventValidation, {
      title: 'X',
      start_time: 'not-a-date',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('fails when end_time is provided but not ISO8601', async () => {
    const req = await runValidators(createEventValidation, {
      title: 'X',
      start_time: '2026-01-01T10:00:00Z',
      end_time: 'bad',
    });
    expect(validationResult(req).isEmpty()).toBe(false);
  });

  it('calls createEvent handler and returns 400 when validation errors exist', async () => {
    const req = await runValidators(createEventValidation, { title: '' });
    (req as any).user = { id: 'u1' };
    const res = mockRes();
    await createEvent(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
