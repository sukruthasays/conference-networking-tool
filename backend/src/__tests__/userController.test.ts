import { Request, Response } from 'express';
import {
  getProfile,
  updateProfile,
  uploadProfilePicture,
  getEventContacts,
  searchUsers,
} from '../controllers/userController';
import pool from '../config/database';

jest.mock('../socket/chatHandlers', () => ({
  getOnlineUsers: jest.fn().mockReturnValue(['u2']),
}));

const mockPool = pool as jest.Mocked<typeof pool>;

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('getProfile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 404 when user not found', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = { params: { userId: 'u99' } } as unknown as Request;
    const res = mockRes();
    await getProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('returns user when found', async () => {
    const user = { id: 'u1', email: 'a@b.com' };
    mockPool.query.mockResolvedValueOnce({ rows: [user] } as any);
    const req = { params: { userId: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getProfile(req, res);
    expect(res.json).toHaveBeenCalledWith({ user });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { params: { userId: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('updateProfile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined, body: { first_name: 'Jane' } } as unknown as Request;
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 400 when no fields provided', async () => {
    const req = { user: { id: 'u1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'No fields to update' });
  });

  it('updates profile when valid fields provided', async () => {
    const updatedUser = { id: 'u1', first_name: 'Jane' };
    mockPool.query.mockResolvedValueOnce({ rows: [updatedUser] } as any);
    const req = {
      user: { id: 'u1' },
      body: { first_name: 'Jane', bio: 'Hello' },
    } as unknown as Request;
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Profile updated successfully',
      user: updatedUser,
    });
  });

  it('updates skills and tags arrays', async () => {
    const updatedUser = { id: 'u1', skills: ['JS', 'TS'], tags: ['hiring'] };
    mockPool.query.mockResolvedValueOnce({ rows: [updatedUser] } as any);
    const req = {
      user: { id: 'u1' },
      body: { skills: ['JS', 'TS'], tags: ['hiring'] },
    } as unknown as Request;
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ user: updatedUser }));
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1' }, body: { bio: 'Hello' } } as unknown as Request;
    const res = mockRes();
    await updateProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('uploadProfilePicture', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined } as unknown as Request;
    const res = mockRes();
    await uploadProfilePicture(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 400 when no file', async () => {
    const req = { user: { id: 'u1' }, file: undefined } as unknown as Request;
    const res = mockRes();
    await uploadProfilePicture(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'No file uploaded' });
  });

  it('updates profile picture when file provided', async () => {
    const dbUser = { id: 'u1', profile_picture: '/uploads/profile-pictures/pic.jpg' };
    mockPool.query.mockResolvedValueOnce({ rows: [dbUser] } as any);
    const req = {
      user: { id: 'u1' },
      file: { filename: 'pic.jpg' },
    } as unknown as Request;
    const res = mockRes();
    await uploadProfilePicture(req, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      profile_picture: '/uploads/profile-pictures/pic.jpg',
    }));
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = {
      user: { id: 'u1' },
      file: { filename: 'pic.jpg' },
    } as unknown as Request;
    const res = mockRes();
    await uploadProfilePicture(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('getEventContacts', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined } as unknown as Request;
    const res = mockRes();
    await getEventContacts(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns contacts with online status', async () => {
    const rows = [
      { id: 'u2', first_name: 'Bob', last_name: 'Smith' },
      { id: 'u3', first_name: 'Carol', last_name: 'Jones' },
    ];
    mockPool.query.mockResolvedValueOnce({ rows } as any);
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getEventContacts(req, res);
    const result = (res.json as jest.Mock).mock.calls[0][0];
    expect(result.contacts[0]).toMatchObject({ id: 'u2', is_online: true });
    expect(result.contacts[1]).toMatchObject({ id: 'u3', is_online: false });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getEventContacts(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('searchUsers', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns users with no filters', async () => {
    const rows = [{ id: 'u2' }];
    mockPool.query.mockResolvedValueOnce({ rows } as any);
    const req = {
      user: { id: 'u1' },
      query: {},
    } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    expect(res.json).toHaveBeenCalledWith({ users: rows, count: 1 });
  });

  it('applies text query filter', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      query: { query: 'alice' },
    } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    const sql = (mockPool.query as jest.Mock).mock.calls[0][0] as string;
    expect(sql).toContain('ILIKE');
  });

  it('applies skills filter', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      query: { skills: ['JS'] },
    } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    const sql = (mockPool.query as jest.Mock).mock.calls[0][0] as string;
    expect(sql).toContain('skills &&');
  });

  it('applies tags filter', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      query: { tags: ['hiring'] },
    } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    const sql = (mockPool.query as jest.Mock).mock.calls[0][0] as string;
    expect(sql).toContain('tags &&');
  });

  it('applies company and industry filters', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      query: { company: 'Acme', industry: 'Tech' },
    } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    const sql = (mockPool.query as jest.Mock).mock.calls[0][0] as string;
    expect(sql).toContain('company ILIKE');
    expect(sql).toContain('industry ILIKE');
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1' }, query: {} } as unknown as Request;
    const res = mockRes();
    await searchUsers(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
