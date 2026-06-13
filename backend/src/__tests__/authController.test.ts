import { Request, Response } from 'express';
import { signup, login, getMe, linkedinCallback } from '../controllers/authController';
import pool from '../config/database';
import * as passwordUtils from '../utils/password';
import * as jwtUtils from '../utils/jwt';

jest.mock('../utils/password');
jest.mock('../utils/jwt');

const mockPool = pool as jest.Mocked<typeof pool>;
const mockHashPassword = passwordUtils.hashPassword as jest.MockedFunction<typeof passwordUtils.hashPassword>;
const mockComparePassword = passwordUtils.comparePassword as jest.MockedFunction<typeof passwordUtils.comparePassword>;
const mockGenerateToken = jwtUtils.generateToken as jest.MockedFunction<typeof jwtUtils.generateToken>;

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.redirect = jest.fn().mockReturnValue(res);
  return res;
};

const validSignupBody = {
  email: 'test@example.com',
  password: 'password123',
  first_name: 'Jane',
  last_name: 'Doe',
  bio: 'Hello',
  linkedin_url: undefined,
  company: 'Acme',
  industry: 'Tech',
  skills: ['JS'],
  tags: ['hiring'],
};

describe('signup', () => {
  beforeEach(() => jest.clearAllMocks());

  const makeReq = (body = validSignupBody) =>
    ({
      body,
    } as unknown as Request);

  it('returns 409 when email already exists', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'existing' }] } as any);
    const res = mockRes();
    await signup(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'User with this email already exists' });
  });

  it('creates user and returns 201 with token', async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] } as any) // no existing user
      .mockResolvedValueOnce({
        rows: [{
          id: 'new-id', email: validSignupBody.email,
          first_name: 'Jane', last_name: 'Doe',
          bio: 'Hello', linkedin_url: null, company: 'Acme',
          industry: 'Tech', skills: ['JS'], tags: ['hiring'],
        }],
      } as any);
    mockHashPassword.mockResolvedValue('hashed');
    mockGenerateToken.mockReturnValue('token123');

    const res = mockRes();
    await signup(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: 'token123' }));
  });

  it('returns 500 when db throws', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('db error'));
    const res = mockRes();
    await signup(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('login', () => {
  beforeEach(() => jest.clearAllMocks());

  const makeReq = (email = 'test@example.com', password = 'pw123') =>
    ({ body: { email, password } } as unknown as Request);

  it('returns 401 when user not found', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const res = mockRes();
    await login(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid email or password' });
  });

  it('returns 401 when user has no password_hash (LinkedIn-only)', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: '1', password_hash: null }] } as any);
    const res = mockRes();
    await login(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 401 when password does not match', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: '1', password_hash: 'hash' }] } as any);
    mockComparePassword.mockResolvedValue(false);
    const res = mockRes();
    await login(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid email or password' });
  });

  it('returns 200 with token on valid login', async () => {
    const user = {
      id: '1', email: 'test@example.com', password_hash: 'hash',
      first_name: 'Jane', last_name: 'Doe', bio: null, profile_picture: null,
      linkedin_url: null, company: null, industry: null, skills: [], tags: [],
    };
    mockPool.query.mockResolvedValueOnce({ rows: [user] } as any);
    mockComparePassword.mockResolvedValue(true);
    mockGenerateToken.mockReturnValue('mytoken');

    const res = mockRes();
    await login(makeReq(), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: 'mytoken' }));
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const res = mockRes();
    await login(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('getMe', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 404 when user not found', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = { user: { id: 'u1', email: 'a@b.com' } } as unknown as Request;
    const res = mockRes();
    await getMe(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('returns user data when found', async () => {
    const user = { id: 'u1', email: 'a@b.com', first_name: 'Jane', last_name: 'Doe' };
    mockPool.query.mockResolvedValueOnce({ rows: [user] } as any);
    const req = { user: { id: 'u1', email: 'a@b.com' } } as unknown as Request;
    const res = mockRes();
    await getMe(req, res);
    expect(res.json).toHaveBeenCalledWith({ user });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1', email: 'a@b.com' } } as unknown as Request;
    const res = mockRes();
    await getMe(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('linkedinCallback', () => {
  const frontendUrl = 'http://localhost:5173';

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.FRONTEND_URL = frontendUrl;
  });

  it('redirects with token when req.user present', async () => {
    mockGenerateToken.mockReturnValue('litoken');
    const req = { user: { id: 'u1', email: 'a@b.com' } } as unknown as Request;
    const res = mockRes();
    await linkedinCallback(req, res);
    expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('litoken'));
  });

  it('redirects to login with error when no req.user', async () => {
    const req = {} as unknown as Request;
    const res = mockRes();
    await linkedinCallback(req, res);
    expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('error=authentication_failed'));
  });
});
