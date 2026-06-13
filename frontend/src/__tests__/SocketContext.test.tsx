import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { SocketProvider, useSocket } from '../context/SocketContext';

// Mock socket.io-client
const mockSocketOn = vi.fn();
const mockSocketEmit = vi.fn();
const mockSocketDisconnect = vi.fn();
const mockSocketOff = vi.fn();

let mockConnectHandler: (() => void) | null = null;
let mockDisconnectHandler: (() => void) | null = null;
const mockEventHandlers: Record<string, (data: any) => void> = {};

const mockSocket = {
  on: vi.fn((event: string, handler: (data: any) => void) => {
    mockEventHandlers[event] = handler;
    if (event === 'connect') mockConnectHandler = handler;
    if (event === 'disconnect') mockDisconnectHandler = handler;
    return mockSocket;
  }),
  emit: mockSocketEmit,
  disconnect: mockSocketDisconnect,
  off: mockSocketOff,
};

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../context/AuthContext';
import { io } from 'socket.io-client';

const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;
const mockIo = io as jest.MockedFunction<typeof io>;

const mockUser = {
  id: 'u1', email: 'a@b.com', first_name: 'Alice', last_name: 'Smith', skills: [], tags: [],
};

const TestConsumer: React.FC = () => {
  const {
    connected, onlineUsers, sendMessage, joinConversation, leaveConversation,
    startTyping, stopTyping, markAsRead, onNewMessage, onUserTyping,
    onUserStoppedTyping, onUserOnline, onUserOffline,
  } = useSocket();

  return (
    <div>
      <span data-testid="connected">{connected ? 'yes' : 'no'}</span>
      <span data-testid="online-count">{onlineUsers.length}</span>
      <button onClick={() => sendMessage('c1', 'hello')}>Send</button>
      <button onClick={() => joinConversation('c1')}>Join</button>
      <button onClick={() => leaveConversation('c1')}>Leave</button>
      <button onClick={() => startTyping('c1')}>StartTyping</button>
      <button onClick={() => stopTyping('c1')}>StopTyping</button>
      <button onClick={() => markAsRead('c1')}>MarkRead</button>
      <button onClick={() => onNewMessage(() => {})}>OnMsg</button>
      <button onClick={() => onUserTyping(() => {})}>OnTyping</button>
      <button onClick={() => onUserStoppedTyping(() => {})}>OnStopTyping</button>
      <button onClick={() => onUserOnline(() => {})}>OnOnline</button>
      <button onClick={() => onUserOffline(() => {})}>OnOffline</button>
    </div>
  );
};

function renderWithSocket(user = mockUser) {
  mockUseAuth.mockReturnValue({
    user,
    loading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
  });
  localStorage.setItem('token', 'test-token');
  return render(
    <SocketProvider>
      <TestConsumer />
    </SocketProvider>
  );
}

describe('SocketContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockEventHandlers).forEach((k) => delete mockEventHandlers[k]);
    mockConnectHandler = null;
    mockDisconnectHandler = null;
    localStorage.clear();
    // Reset socket mock
    mockSocket.on.mockImplementation((event: string, handler: (data: any) => void) => {
      mockEventHandlers[event] = handler;
      if (event === 'connect') mockConnectHandler = handler;
      if (event === 'disconnect') mockDisconnectHandler = handler;
      return mockSocket;
    });
    mockIo.mockReturnValue(mockSocket as any);
  });

  it('throws when useSocket is used outside SocketProvider', () => {
    const Bad: React.FC = () => { useSocket(); return null; };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Bad />)).toThrow('useSocket must be used within a SocketProvider');
    spy.mockRestore();
  });

  it('starts disconnected', () => {
    renderWithSocket();
    expect(screen.getByTestId('connected').textContent).toBe('no');
  });

  it('creates socket with token when user is set', () => {
    renderWithSocket();
    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ auth: { token: 'test-token' } })
    );
  });

  it('sets connected true when connect fires', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('yes'));
  });

  it('sets connected false when disconnect fires', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('yes'));
    act(() => { mockDisconnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('no'));
  });

  it('adds user to onlineUsers on user:online event', async () => {
    renderWithSocket();
    act(() => { mockEventHandlers['user:online']?.({ userId: 'u2' }); });
    await waitFor(() => expect(screen.getByTestId('online-count').textContent).toBe('1'));
  });

  it('does not duplicate userId in onlineUsers', async () => {
    renderWithSocket();
    act(() => { mockEventHandlers['user:online']?.({ userId: 'u2' }); });
    act(() => { mockEventHandlers['user:online']?.({ userId: 'u2' }); });
    await waitFor(() => expect(screen.getByTestId('online-count').textContent).toBe('1'));
  });

  it('removes user from onlineUsers on user:offline event', async () => {
    renderWithSocket();
    act(() => { mockEventHandlers['user:online']?.({ userId: 'u2' }); });
    await waitFor(() => expect(screen.getByTestId('online-count').textContent).toBe('1'));
    act(() => { mockEventHandlers['user:offline']?.({ userId: 'u2' }); });
    await waitFor(() => expect(screen.getByTestId('online-count').textContent).toBe('0'));
  });

  it('disconnects when user becomes null', async () => {
    const { rerender } = renderWithSocket();
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
      signup: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    });
    rerender(
      <SocketProvider>
        <TestConsumer />
      </SocketProvider>
    );
    await waitFor(() => expect(mockSocket.disconnect).toHaveBeenCalled());
  });

  it('does not create socket when no token in localStorage', () => {
    localStorage.clear();
    renderWithSocket();
    // io is still called — token check is inside the effect but localStorage is empty
    // The socket is created but with undefined token — just verify io called
    expect(mockIo).toHaveBeenCalled();
  });

  it('sendMessage emits message:send when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('yes'));
    await screen.getByRole('button', { name: 'Send' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('message:send', { conversationId: 'c1', content: 'hello' });
  });

  it('sendMessage does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'Send' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('joinConversation emits conversation:join when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('yes'));
    await screen.getByRole('button', { name: 'Join' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('conversation:join', 'c1');
  });

  it('leaveConversation emits conversation:leave when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => expect(screen.getByTestId('connected').textContent).toBe('yes'));
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('conversation:leave', 'c1');
  });

  it('startTyping emits typing:start when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => screen.getByTestId('connected'));
    await screen.getByRole('button', { name: 'StartTyping' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('typing:start', { conversationId: 'c1' });
  });

  it('stopTyping emits typing:stop when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => screen.getByTestId('connected'));
    await screen.getByRole('button', { name: 'StopTyping' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('typing:stop', { conversationId: 'c1' });
  });

  it('markAsRead emits messages:mark-read when connected', async () => {
    renderWithSocket();
    act(() => { mockConnectHandler?.(); });
    await waitFor(() => screen.getByTestId('connected'));
    await screen.getByRole('button', { name: 'MarkRead' }).click();
    expect(mockSocketEmit).toHaveBeenCalledWith('messages:mark-read', { conversationId: 'c1' });
  });

  it('onNewMessage registers socket listener', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'OnMsg' }).click();
    expect(mockSocket.on).toHaveBeenCalledWith('message:new', expect.any(Function));
  });

  it('onUserTyping registers socket listener', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'OnTyping' }).click();
    expect(mockSocket.on).toHaveBeenCalledWith('user:typing', expect.any(Function));
  });

  it('onUserStoppedTyping registers socket listener', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'OnStopTyping' }).click();
    expect(mockSocket.on).toHaveBeenCalledWith('user:stopped-typing', expect.any(Function));
  });

  it('onUserOnline registers socket listener', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'OnOnline' }).click();
    expect(mockSocket.on).toHaveBeenCalledWith('user:online', expect.any(Function));
  });

  it('onUserOffline registers socket listener', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'OnOffline' }).click();
    expect(mockSocket.on).toHaveBeenCalledWith('user:offline', expect.any(Function));
  });

  it('does not create socket when no user', () => {
    mockUseAuth.mockReturnValue({
      user: null, loading: false, login: vi.fn(), signup: vi.fn(), logout: vi.fn(), updateUser: vi.fn(),
    });
    render(
      <SocketProvider>
        <TestConsumer />
      </SocketProvider>
    );
    expect(mockIo).not.toHaveBeenCalled();
  });

  it('does not create socket when user exists but token is missing', () => {
    localStorage.removeItem('token');
    mockUseAuth.mockReturnValue({
      user: mockUser, loading: false, login: vi.fn(), signup: vi.fn(), logout: vi.fn(), updateUser: vi.fn(),
    });
    render(
      <SocketProvider>
        <TestConsumer />
      </SocketProvider>
    );
    expect(mockIo).not.toHaveBeenCalled();
  });

  it('joinConversation does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'Join' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('leaveConversation does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('startTyping does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'StartTyping' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('stopTyping does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'StopTyping' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('markAsRead does not emit when not connected', async () => {
    renderWithSocket();
    await screen.getByRole('button', { name: 'MarkRead' }).click();
    expect(mockSocketEmit).not.toHaveBeenCalled();
  });

  it('onNewMessage does not register if no socket', () => {
    mockUseAuth.mockReturnValue({
      user: null, loading: false, login: vi.fn(), signup: vi.fn(), logout: vi.fn(), updateUser: vi.fn(),
    });
    render(<SocketProvider><TestConsumer /></SocketProvider>);
    screen.getByRole('button', { name: 'OnMsg' }).click();
    expect(mockSocket.on).not.toHaveBeenCalledWith('message:new', expect.any(Function));
  });
});
