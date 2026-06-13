import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { SocketContext } from '../context/SocketContext';
import { conversationService } from '../services/conversation';
import { userService } from '../services/user';
import Messages from '../pages/Messages';

vi.mock('../services/conversation');
vi.mock('../services/user');
vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../context/AuthContext';

const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;
const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockUserService = userService as jest.Mocked<typeof userService>;

const mockUser = {
  id: 'u1', email: 'alice@example.com', first_name: 'Alice', last_name: 'Smith',
  skills: [], tags: [],
};

const mockConversation = {
  id: 'c1', is_group: false, created_at: '2024-01-01', updated_at: '2024-01-01',
  participants: [{ id: 'u2', first_name: 'Bob', last_name: 'Jones', profile_picture: undefined }],
  last_message: { id: 'm0', content: 'Hey!', message_type: 'text', created_at: '2024-01-01', sender_id: 'u2' },
  unread_count: 1,
};

const mockGroupConversation = {
  id: 'c2', name: 'Team Chat', is_group: true, created_at: '2024-01-01', updated_at: '2024-01-01',
  participants: [
    { id: 'u2', first_name: 'Bob', last_name: 'Jones' },
    { id: 'u3', first_name: 'Carol', last_name: 'White' },
  ],
  last_message: undefined,
  unread_count: 0,
};

// Mock socket context value
const makeSocketCtx = (overrides = {}) => ({
  socket: null,
  connected: true,
  onlineUsers: ['u2'],
  sendMessage: vi.fn(),
  joinConversation: vi.fn(),
  leaveConversation: vi.fn(),
  startTyping: vi.fn(),
  stopTyping: vi.fn(),
  markAsRead: vi.fn(),
  onNewMessage: vi.fn(),
  onUserTyping: vi.fn(),
  onUserStoppedTyping: vi.fn(),
  onUserOnline: vi.fn(),
  onUserOffline: vi.fn(),
  ...overrides,
});

function renderMessages(socketCtx = makeSocketCtx()) {
  mockUseAuth.mockReturnValue({
    user: mockUser,
    loading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
  });
  return render(
    <MemoryRouter>
      <SocketContext.Provider value={socketCtx}>
        <Messages />
      </SocketContext.Provider>
    </MemoryRouter>
  );
}

describe('Messages page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConversationService.getConversations.mockResolvedValue([]);
    mockUserService.getEventContacts.mockResolvedValue([]);
  });

  it('renders Messages heading', async () => {
    renderMessages();
    await waitFor(() => expect(screen.getByText('Messages')).toBeInTheDocument());
  });

  it('shows loading conversations state', async () => {
    mockConversationService.getConversations.mockReturnValue(new Promise(() => {}));
    renderMessages();
    await waitFor(() => expect(screen.getByText('Loading conversations...')).toBeInTheDocument());
  });

  it('shows empty state when no conversations', async () => {
    renderMessages();
    await waitFor(() => expect(screen.getByText('No conversations yet')).toBeInTheDocument());
  });

  it('shows conversation list when loaded', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('Bob Jones')).toBeInTheDocument());
  });

  it('shows last message preview in conversation list', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('Hey!')).toBeInTheDocument());
  });

  it('shows unread badge when unread_count > 0', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('1')).toBeInTheDocument());
  });

  it('shows "You:" prefix when last message is from current user', async () => {
    const conv = { ...mockConversation, last_message: { ...mockConversation.last_message!, sender_id: 'u1' } };
    mockConversationService.getConversations.mockResolvedValue([conv]);
    renderMessages();
    await waitFor(() => expect(screen.getByText(/You: Hey!/)).toBeInTheDocument());
  });

  it('shows No messages yet when no last_message', async () => {
    const conv = { ...mockConversation, last_message: undefined };
    mockConversationService.getConversations.mockResolvedValue([conv]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('No messages yet')).toBeInTheDocument());
  });

  it('shows group conversation name', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockGroupConversation]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('Team Chat')).toBeInTheDocument());
  });

  it('shows online indicator for online participants', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    const ctx = makeSocketCtx({ onlineUsers: ['u2'] });
    renderMessages(ctx);
    await waitFor(() => expect(document.querySelector('.online-indicator')).toBeInTheDocument());
  });

  it('shows connection status', async () => {
    renderMessages();
    await waitFor(() => expect(screen.getByText(/Connected/)).toBeInTheDocument());
  });

  it('shows disconnected status when not connected', async () => {
    renderMessages(makeSocketCtx({ connected: false }));
    await waitFor(() => expect(screen.getByText(/Disconnected/)).toBeInTheDocument());
  });

  it('selects conversation and loads messages on click', async () => {
    const msgs = [{
      id: 'm1', conversation_id: 'c1', sender_id: 'u2',
      content: 'Hello world msg', message_type: 'text', created_at: '2024-01-01',
      sender: { id: 'u2', first_name: 'Bob', last_name: 'Jones' },
    }];
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue(msgs);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx();
    renderMessages(ctx);
    await waitFor(() => screen.getAllByText('Bob Jones').length > 0);
    // Click the conversation-item div
    const convItem = document.querySelector('.conversation-item') as HTMLElement;
    await userEvent.click(convItem);
    await waitFor(() => expect(screen.getByText('Hello world msg')).toBeInTheDocument());
    expect(ctx.joinConversation).toHaveBeenCalledWith('c1');
  });

  it('shows select a conversation when no active conversation', async () => {
    renderMessages();
    await waitFor(() => expect(screen.getByText('Select a conversation')).toBeInTheDocument());
  });

  it('sends message via socket on Enter key', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx();
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => screen.getByPlaceholderText('Type a message...'));
    await userEvent.type(screen.getByPlaceholderText('Type a message...'), 'Hi there{Enter}');
    expect(ctx.sendMessage).toHaveBeenCalledWith('c1', 'Hi there');
  });

  it('sends message via Send button', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx();
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => screen.getByPlaceholderText('Type a message...'));
    await userEvent.type(screen.getByPlaceholderText('Type a message...'), 'Hello!');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(ctx.sendMessage).toHaveBeenCalledWith('c1', 'Hello!');
  });

  it('calls startTyping when typing in message input', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx();
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => screen.getByPlaceholderText('Type a message...'));
    await userEvent.type(screen.getByPlaceholderText('Type a message...'), 'X');
    expect(ctx.startTyping).toHaveBeenCalledWith('c1');
  });

  it('opens and closes new chat modal', async () => {
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    expect(screen.getByText('New Chat')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '✕' }));
    expect(screen.queryByText('New Chat')).not.toBeInTheDocument();
  });

  it('shows New Chat button from empty state', async () => {
    renderMessages();
    await waitFor(() => screen.getByText('+ New Chat'));
    expect(screen.getByText('+ New Chat')).toBeInTheDocument();
  });

  // NewChatModal tests
  it('new chat modal shows contacts', async () => {
    mockUserService.getEventContacts.mockResolvedValue([
      { id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: true },
    ]);
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => expect(screen.getByText('Bob Jones')).toBeInTheDocument());
  });

  it('new chat modal shows empty state when no contacts', async () => {
    mockUserService.getEventContacts.mockResolvedValue([]);
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => expect(screen.getByText('No contacts found.')).toBeInTheDocument());
  });

  it('new chat modal shows error on contacts load failure', async () => {
    mockUserService.getEventContacts.mockRejectedValue(new Error('fail'));
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => expect(screen.getByText('Failed to load event contacts')).toBeInTheDocument());
  });

  it('starts direct message from new chat modal', async () => {
    mockUserService.getEventContacts.mockResolvedValue([
      { id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: false },
    ]);
    mockConversationService.createConversation.mockResolvedValue(mockConversation);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => screen.getByText('Bob Jones'));
    await userEvent.click(screen.getByText('Bob Jones'));
    await userEvent.click(screen.getByRole('button', { name: /start chat/i }));
    await waitFor(() => expect(mockConversationService.createConversation).toHaveBeenCalledWith(['u2'], undefined, false));
  });

  it('requires group name when creating group chat', async () => {
    mockUserService.getEventContacts.mockResolvedValue([
      { id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: false },
    ]);
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => screen.getByText('Group Chat'));
    await userEvent.click(screen.getByText('Group Chat'));
    await waitFor(() => screen.getByText('Bob Jones'));
    await userEvent.click(screen.getByText('Bob Jones'));
    await userEvent.click(screen.getByRole('button', { name: /create group/i }));
    await waitFor(() => expect(screen.getByText('Please enter a group name')).toBeInTheDocument());
  });

  it('cancels new chat modal from footer button', async () => {
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => screen.getByText('New Chat'));
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.queryByText('New Chat')).not.toBeInTheDocument();
  });

  it('contact with profile picture shows avatar img', async () => {
    mockUserService.getEventContacts.mockResolvedValue([
      { id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: false, profile_picture: '/img.jpg' },
    ]);
    renderMessages();
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => expect(document.querySelector('.contact-avatar')).toBeInTheDocument());
  });

  it('typing then sending clears the typing indicator', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx();
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => screen.getByPlaceholderText('Type a message...'));
    // Type then send immediately — exercises the typingTimeout clearance path
    fireEvent.change(screen.getByPlaceholderText('Type a message...'), { target: { value: 'Hi' } });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(ctx.sendMessage).toHaveBeenCalledWith('c1', 'Hi');
    expect(ctx.stopTyping).toHaveBeenCalledWith('c1');
  });

  it('shows conversation with participant profile picture', async () => {
    const convWithPic = {
      ...mockConversation,
      participants: [{ id: 'u2', first_name: 'Bob', last_name: 'Jones', profile_picture: '/bob.jpg' }],
    };
    mockConversationService.getConversations.mockResolvedValue([convWithPic]);
    renderMessages();
    await waitFor(() => expect(screen.getByRole('img')).toBeInTheDocument());
  });

  it('getConversationName returns Unknown for empty participants', async () => {
    const convNoParticipants = {
      ...mockConversation,
      is_group: false,
      participants: [],
      name: null,
    };
    mockConversationService.getConversations.mockResolvedValue([convNoParticipants]);
    renderMessages();
    await waitFor(() => expect(screen.getByText('Unknown')).toBeInTheDocument());
  });

  it('shows Online status for online participant in chat header', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx({ onlineUsers: ['u2'] });
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => expect(screen.getByText('● Online')).toBeInTheDocument());
  });

  it('shows Offline status in chat header when participant is offline', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    const ctx = makeSocketCtx({ onlineUsers: [] });
    renderMessages(ctx);
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => expect(screen.getByText('○ Offline')).toBeInTheDocument());
  });

  it('shows group member count in chat header', async () => {
    mockConversationService.getConversations.mockResolvedValue([mockGroupConversation]);
    mockConversationService.getMessages.mockResolvedValue([]);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    renderMessages();
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => expect(screen.getByText(/members/)).toBeInTheDocument());
  });

  it('shows message from other user with sender avatar placeholder', async () => {
    const msgs = [{
      id: 'm1', conversation_id: 'c1', sender_id: 'u2',
      content: 'Other message', message_type: 'text', created_at: '2024-01-01',
      sender: { id: 'u2', first_name: 'Bob', last_name: 'Jones', profile_picture: undefined },
    }];
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue(msgs);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    renderMessages();
    await waitFor(() => document.querySelector('.conversation-item'));
    await userEvent.click(document.querySelector('.conversation-item') as HTMLElement);
    await waitFor(() => expect(screen.getByText('Other message')).toBeInTheDocument());
  });

  it('shows message from other user with profile picture', async () => {
    const msgs = [{
      id: 'm1', conversation_id: 'c1', sender_id: 'u2',
      content: 'Pic message sender', message_type: 'text', created_at: '2024-01-01',
      sender: { id: 'u2', first_name: 'Bob', last_name: 'Jones', profile_picture: '/bob.jpg' },
    }];
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    mockConversationService.getMessages.mockResolvedValue(msgs);
    mockConversationService.markAsRead.mockResolvedValue(undefined);
    renderMessages();
    await waitFor(() => expect(screen.getByText('Bob Jones')).toBeInTheDocument(), { timeout: 3000 });
    const convItem = document.querySelector('.conversation-item') as HTMLElement;
    await userEvent.click(convItem);
    await waitFor(() => expect(screen.getByText('Pic message sender')).toBeInTheDocument(), { timeout: 3000 });
  });

  it('createConversation error does not crash', async () => {
    mockConversationService.createConversation.mockRejectedValue(new Error('fail'));
    mockConversationService.getMessages.mockResolvedValue([]);
    mockUserService.getEventContacts.mockResolvedValue([
      { id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: false },
    ]);
    mockConversationService.getConversations.mockResolvedValue([mockConversation]);
    renderMessages();
    // Open new chat modal
    await waitFor(() => screen.getByText('+ New'));
    await userEvent.click(screen.getByText('+ New'));
    await waitFor(() => screen.getAllByText('Bob Jones'));
    // Select the contact in modal (first occurrence is in the modal contacts list)
    const bobInModal = screen.getAllByText('Bob Jones').find(
      (el) => el.closest('.new-chat-modal')
    );
    if (bobInModal) await userEvent.click(bobInModal);
    const startBtn = screen.queryByRole('button', { name: /start chat/i });
    if (startBtn) await userEvent.click(startBtn);
    await waitFor(() => expect(mockConversationService.createConversation).toHaveBeenCalled());
  });
});
