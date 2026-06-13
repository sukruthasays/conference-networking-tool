import { Request, Response } from 'express';
import {
  getConversations,
  createConversation,
  getConversationMessages,
  markConversationAsRead,
} from '../controllers/conversationController';
import pool from '../config/database';

const mockPool = pool as jest.Mocked<typeof pool>;

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('getConversations', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined } as unknown as Request;
    const res = mockRes();
    await getConversations(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns conversations', async () => {
    const rows = [{ id: 'c1' }];
    mockPool.query.mockResolvedValueOnce({ rows } as any);
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getConversations(req, res);
    expect(res.json).toHaveBeenCalledWith({ conversations: rows });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getConversations(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('createConversation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined, body: { participantIds: ['u2'] } } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 400 when participantIds is empty', async () => {
    const req = { user: { id: 'u1' }, body: { participantIds: [] } } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 400 when participantIds is missing', async () => {
    const req = { user: { id: 'u1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns existing DM conversation if it already exists', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'existing-conv' }] } as any);
    const req = {
      user: { id: 'u1' },
      body: { participantIds: ['u2'], isGroup: false },
    } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.json).toHaveBeenCalledWith({ conversation: { id: 'existing-conv' } });
  });

  it('creates a new DM conversation when none exists', async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] } as any) // no existing conv
      .mockResolvedValueOnce({ rows: [{ id: 'new-conv', name: null, is_group: false, created_at: new Date() }] } as any) // insert conv
      .mockResolvedValueOnce({ rows: [] } as any) // add creator
      .mockResolvedValueOnce({ rows: [] } as any); // add participant
    const req = {
      user: { id: 'u1' },
      body: { participantIds: ['u2'], isGroup: false },
    } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('creates a group conversation (no dedup check)', async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [{ id: 'grp-conv', name: 'My Group', is_group: true, created_at: new Date() }] } as any)
      .mockResolvedValueOnce({ rows: [] } as any)
      .mockResolvedValueOnce({ rows: [] } as any)
      .mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      body: { participantIds: ['u2', 'u3'], name: 'My Group', isGroup: true },
    } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = {
      user: { id: 'u1' },
      body: { participantIds: ['u2'] },
    } as unknown as Request;
    const res = mockRes();
    await createConversation(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('getConversationMessages', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined, params: { conversationId: 'c1' }, query: {} } as unknown as Request;
    const res = mockRes();
    await getConversationMessages(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 403 when user is not a participant', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      params: { conversationId: 'c1' },
      query: {},
    } as unknown as Request;
    const res = mockRes();
    await getConversationMessages(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('returns messages in reverse-chronological order corrected', async () => {
    const msg1 = { id: 'm1', content: 'hello' };
    const msg2 = { id: 'm2', content: 'world' };
    mockPool.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] } as any) // participant check
      .mockResolvedValueOnce({ rows: [msg2, msg1] } as any); // messages (DESC from DB)
    const req = {
      user: { id: 'u1' },
      params: { conversationId: 'c1' },
      query: {},
    } as unknown as Request;
    const res = mockRes();
    await getConversationMessages(req, res);
    // reversed so oldest first
    expect(res.json).toHaveBeenCalledWith({ messages: [msg1, msg2] });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = {
      user: { id: 'u1' },
      params: { conversationId: 'c1' },
      query: {},
    } as unknown as Request;
    const res = mockRes();
    await getConversationMessages(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('markConversationAsRead', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no userId', async () => {
    const req = { user: undefined, params: { conversationId: 'c1' } } as unknown as Request;
    const res = mockRes();
    await markConversationAsRead(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('marks as read and returns success', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
    const req = {
      user: { id: 'u1' },
      params: { conversationId: 'c1' },
    } as unknown as Request;
    const res = mockRes();
    await markConversationAsRead(req, res);
    expect(res.json).toHaveBeenCalledWith({ message: 'Marked as read' });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = {
      user: { id: 'u1' },
      params: { conversationId: 'c1' },
    } as unknown as Request;
    const res = mockRes();
    await markConversationAsRead(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
