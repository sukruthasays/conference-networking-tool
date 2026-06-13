import { Request, Response } from 'express';
import { getEvents, createEvent, rsvpEvent } from '../controllers/eventController';
import pool from '../config/database';

const mockPool = pool as jest.Mocked<typeof pool>;

const mockRes = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('getEvents', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns events list', async () => {
    const rows = [{ id: 'e1', title: 'Keynote' }];
    mockPool.query.mockResolvedValueOnce({ rows } as any);
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getEvents(req, res);
    expect(res.json).toHaveBeenCalledWith({ events: rows });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const req = { user: { id: 'u1' } } as unknown as Request;
    const res = mockRes();
    await getEvents(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('createEvent', () => {
  beforeEach(() => jest.clearAllMocks());

  const makeReq = (body: object) =>
    ({
      user: { id: 'u1' },
      body,
    } as unknown as Request);

  it('returns 401 when no userId', async () => {
    const req = { user: undefined, body: { title: 'Test', start_time: '2026-01-01T10:00:00Z' } } as unknown as Request;
    const res = mockRes();
    await createEvent(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('creates event and returns 201', async () => {
    const newEvent = { id: 'e1', title: 'Workshop', start_time: '2026-01-01T10:00:00Z' };
    mockPool.query.mockResolvedValueOnce({ rows: [newEvent] } as any);
    const res = mockRes();
    await createEvent(makeReq({ title: 'Workshop', start_time: '2026-01-01T10:00:00Z' }), res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ event: newEvent });
  });

  it('stores null for optional fields when not provided', async () => {
    const newEvent = { id: 'e1', title: 'Workshop' };
    mockPool.query.mockResolvedValueOnce({ rows: [newEvent] } as any);
    const res = mockRes();
    await createEvent(makeReq({ title: 'Workshop', start_time: '2026-01-01T10:00:00Z' }), res);
    const values = (mockPool.query as jest.Mock).mock.calls[0][1];
    expect(values[1]).toBeNull(); // description
    expect(values[2]).toBeNull(); // location
    expect(values[4]).toBeNull(); // end_time
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const res = mockRes();
    await createEvent(makeReq({ title: 'X', start_time: '2026-01-01T00:00:00Z' }), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('rsvpEvent', () => {
  beforeEach(() => jest.clearAllMocks());

  const makeReq = (status: string) =>
    ({
      user: { id: 'u1' },
      params: { eventId: 'e1' },
      body: { status },
    } as unknown as Request);

  it('returns 401 when no userId', async () => {
    const req = {
      user: undefined,
      params: { eventId: 'e1' },
      body: { status: 'yes' },
    } as unknown as Request;
    const res = mockRes();
    await rsvpEvent(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 400 when status is invalid', async () => {
    const res = mockRes();
    await rsvpEvent(makeReq('invalid'), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Status must be yes, no, or maybe' });
  });

  it('accepts "yes" status', async () => {
    const rsvp = { id: 'r1', status: 'yes' };
    mockPool.query.mockResolvedValueOnce({ rows: [rsvp] } as any);
    const res = mockRes();
    await rsvpEvent(makeReq('yes'), res);
    expect(res.json).toHaveBeenCalledWith({ rsvp });
  });

  it('accepts "maybe" status', async () => {
    const rsvp = { id: 'r1', status: 'maybe' };
    mockPool.query.mockResolvedValueOnce({ rows: [rsvp] } as any);
    const res = mockRes();
    await rsvpEvent(makeReq('maybe'), res);
    expect(res.json).toHaveBeenCalledWith({ rsvp });
  });

  it('accepts "no" status', async () => {
    const rsvp = { id: 'r1', status: 'no' };
    mockPool.query.mockResolvedValueOnce({ rows: [rsvp] } as any);
    const res = mockRes();
    await rsvpEvent(makeReq('no'), res);
    expect(res.json).toHaveBeenCalledWith({ rsvp });
  });

  it('returns 500 on db error', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('fail'));
    const res = mockRes();
    await rsvpEvent(makeReq('yes'), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
