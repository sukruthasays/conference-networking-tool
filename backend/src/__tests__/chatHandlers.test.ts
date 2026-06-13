import { getOnlineUsers, initializeSocketHandlers } from '../socket/chatHandlers';
import pool from '../config/database';

const mockPool = pool as jest.Mocked<typeof pool>;

// Minimal socket/io mocks
const makeSocket = (userId?: string, token?: string) => {
  const socket: any = {
    userId,
    handshake: { auth: { token: token ?? 'valid-token' } },
    join: jest.fn(),
    emit: jest.fn(),
    to: jest.fn().mockReturnThis(),
    on: jest.fn(),
    disconnect: jest.fn(),
  };
  // Store event handlers keyed by event name
  socket.on.mockImplementation((event: string, handler: Function) => {
    socket._handlers = socket._handlers || {};
    socket._handlers[event] = handler;
  });
  return socket;
};

const makeIo = () => {
  const io: any = {
    emit: jest.fn(),
    to: jest.fn().mockReturnThis(),
    use: jest.fn(),
    on: jest.fn(),
  };
  io.use.mockImplementation((_middleware: Function) => {
    io._middleware = _middleware;
  });
  io.on.mockImplementation((event: string, handler: Function) => {
    if (event === 'connection') io._connectionHandler = handler;
  });
  return io;
};

jest.mock('jsonwebtoken', () => ({
  verify: jest.fn((token: string) => {
    if (token === 'valid-token') return { id: 'u1', email: 'a@b.com' };
    throw new Error('invalid');
  }),
}));

describe('getOnlineUsers', () => {
  it('returns an array', () => {
    expect(Array.isArray(getOnlineUsers())).toBe(true);
  });
});

describe('initializeSocketHandlers', () => {
  beforeEach(() => jest.clearAllMocks());

  it('registers middleware and connection handler', () => {
    const io = makeIo();
    initializeSocketHandlers(io);
    expect(io.use).toHaveBeenCalled();
    expect(io.on).toHaveBeenCalledWith('connection', expect.any(Function));
  });

  describe('auth middleware', () => {
    it('calls next with error when no token', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket(undefined, undefined);
      socket.handshake.auth.token = undefined;
      const next = jest.fn();
      io._middleware(socket, next);
      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('calls next with error on invalid token', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket(undefined, 'bad-token');
      const next = jest.fn();
      io._middleware(socket, next);
      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('sets userId and calls next() on valid token', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket(undefined, 'valid-token');
      const next = jest.fn();
      io._middleware(socket, next);
      expect(socket.userId).toBe('u1');
      expect(next).toHaveBeenCalledWith();
    });
  });

  describe('connection handler', () => {
    it('disconnects socket with no userId', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket(undefined);
      io._connectionHandler(socket);
      expect(socket.disconnect).toHaveBeenCalled();
    });

    it('broadcasts user:online on connect', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      expect(io.emit).toHaveBeenCalledWith('user:online', { userId: 'u1' });
    });

    it('adds user to online users', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u-new');
      io._connectionHandler(socket);
      expect(getOnlineUsers()).toContain('u-new');
    });

    it('handles conversation:join when user is participant', async () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      mockPool.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] } as any);
      await socket._handlers['conversation:join']('conv-1');
      expect(socket.join).toHaveBeenCalledWith('conv-1');
    });

    it('does not join conversation when user is not participant', async () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
      await socket._handlers['conversation:join']('conv-1');
      expect(socket.join).not.toHaveBeenCalled();
    });

    it('handles message:send when user is participant', async () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);

      const savedMessage = { id: 'm1', content: 'hello', message_type: 'text', created_at: new Date() };
      const senderUser = { id: 'u1', first_name: 'Alice', last_name: 'Smith' };
      mockPool.query
        .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] } as any) // participant check
        .mockResolvedValueOnce({ rows: [savedMessage] } as any)       // insert message
        .mockResolvedValueOnce({ rows: [senderUser] } as any);         // get sender

      await socket._handlers['message:send']({ conversationId: 'c1', content: 'hello' });
      expect(io.to).toHaveBeenCalledWith('c1');
      expect(io.emit).toHaveBeenCalledWith('message:new', expect.objectContaining({ sender: senderUser }));
    });

    it('emits error when message:send user is not participant', async () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
      await socket._handlers['message:send']({ conversationId: 'c1', content: 'hi' });
      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Not authorized' });
    });

    it('handles typing:start by emitting to room', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      socket._handlers['typing:start']({ conversationId: 'c1' });
      expect(socket.to).toHaveBeenCalledWith('c1');
    });

    it('handles typing:stop by emitting to room', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      socket._handlers['typing:stop']({ conversationId: 'c1' });
      expect(socket.to).toHaveBeenCalledWith('c1');
    });

    it('handles messages:mark-read', async () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u1');
      io._connectionHandler(socket);
      mockPool.query.mockResolvedValueOnce({ rows: [] } as any);
      await socket._handlers['messages:mark-read']({ conversationId: 'c1' });
      expect(socket.to).toHaveBeenCalledWith('c1');
    });

    it('removes user from online on disconnect and broadcasts user:offline', () => {
      const io = makeIo();
      initializeSocketHandlers(io);
      const socket = makeSocket('u-disc');
      io._connectionHandler(socket);
      expect(getOnlineUsers()).toContain('u-disc');
      socket._handlers['disconnect']();
      expect(getOnlineUsers()).not.toContain('u-disc');
      expect(io.emit).toHaveBeenCalledWith('user:offline', { userId: 'u-disc' });
    });
  });
});
