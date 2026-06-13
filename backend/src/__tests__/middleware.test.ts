import { Request, Response, NextFunction } from 'express';
import { authenticateToken } from '../middleware/auth';
import { generateToken } from '../utils/jwt';

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const mockNext: NextFunction = jest.fn();

describe('authenticateToken middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no authorization header', () => {
    const req = { headers: {} } as Request;
    const res = mockRes();
    authenticateToken(req, res, mockNext);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Access token required' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 when authorization header has no token part', () => {
    const req = { headers: { authorization: 'Bearer' } } as Request;
    const res = mockRes();
    authenticateToken(req, res, mockNext);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 403 when token is invalid', () => {
    const req = { headers: { authorization: 'Bearer bad.token' } } as Request;
    const res = mockRes();
    authenticateToken(req, res, mockNext);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
  });

  it('calls next() and attaches user for a valid token', () => {
    const token = generateToken({ id: 'u1', email: 'a@b.com' });
    const req = { headers: { authorization: `Bearer ${token}` } } as Request;
    const res = mockRes();
    authenticateToken(req, res, mockNext);
    expect(mockNext).toHaveBeenCalled();
    expect((req as any).user).toMatchObject({ id: 'u1', email: 'a@b.com' });
  });
});
