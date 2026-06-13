import MockAdapter from 'axios-mock-adapter';
import api from '../services/api';
import { authService } from '../services/auth';
import { conversationService } from '../services/conversation';
import { eventService } from '../services/event';
import { userService } from '../services/user';

const mock = new MockAdapter(api);

const mockUser = {
  id: 'u1',
  email: 'a@b.com',
  first_name: 'Alice',
  last_name: 'Smith',
  skills: [],
  tags: [],
};

const mockToken = 'test-token-abc';

beforeEach(() => {
  mock.reset();
  localStorage.clear();
});

// ─── api.ts interceptors ───────────────────────────────────────────────────

describe('api interceptor – request', () => {
  it('attaches Authorization header when token exists', async () => {
    localStorage.setItem('token', mockToken);
    mock.onGet('/health').reply(200, {});
    const res = await api.get('/health');
    expect(res.config.headers?.Authorization).toBe(`Bearer ${mockToken}`);
  });

  it('omits Authorization header when no token', async () => {
    mock.onGet('/health').reply(200, {});
    const res = await api.get('/health');
    expect(res.config.headers?.Authorization).toBeUndefined();
  });
});

describe('api interceptor – response error', () => {
  const originalHref = window.location.href;

  beforeEach(() => {
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { href: originalHref },
    });
    localStorage.setItem('token', 'should-be-cleared');
  });

  it('removes token and redirects on 401', async () => {
    mock.onGet('/test-401').reply(401);
    await expect(api.get('/test-401')).rejects.toThrow();
    expect(localStorage.getItem('token')).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('removes token and redirects on 403', async () => {
    mock.onGet('/test-403').reply(403);
    await expect(api.get('/test-403')).rejects.toThrow();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('does not redirect on other errors', async () => {
    mock.onGet('/test-500').reply(500);
    window.location.href = 'http://localhost/';
    await expect(api.get('/test-500')).rejects.toThrow();
    expect(window.location.href).toBe('http://localhost/');
  });
});

// ─── authService ──────────────────────────────────────────────────────────

describe('authService.signup', () => {
  it('stores token and returns response', async () => {
    mock.onPost('/auth/signup').reply(201, { token: mockToken, user: mockUser });
    const result = await authService.signup({
      email: 'a@b.com', password: 'pw123456', first_name: 'Alice', last_name: 'Smith',
    });
    expect(result.token).toBe(mockToken);
    expect(localStorage.getItem('token')).toBe(mockToken);
  });

  it('does not set localStorage when no token in response', async () => {
    mock.onPost('/auth/signup').reply(201, { user: mockUser });
    await authService.signup({
      email: 'a@b.com', password: 'pw123456', first_name: 'Alice', last_name: 'Smith',
    });
    expect(localStorage.getItem('token')).toBeNull();
  });
});

describe('authService.login', () => {
  it('stores token and returns response', async () => {
    mock.onPost('/auth/login').reply(200, { token: mockToken, user: mockUser });
    const result = await authService.login({ email: 'a@b.com', password: 'pw' });
    expect(result.user.id).toBe('u1');
    expect(localStorage.getItem('token')).toBe(mockToken);
  });
});

describe('authService.logout', () => {
  it('removes token from localStorage', () => {
    localStorage.setItem('token', 'tok');
    authService.logout();
    expect(localStorage.getItem('token')).toBeNull();
  });
});

describe('authService.getCurrentUser', () => {
  it('returns user from /auth/me', async () => {
    mock.onGet('/auth/me').reply(200, { user: mockUser });
    const user = await authService.getCurrentUser();
    expect(user.id).toBe('u1');
  });
});

describe('authService.getLinkedInAuthUrl', () => {
  it('returns URL containing /auth/linkedin', () => {
    const url = authService.getLinkedInAuthUrl();
    expect(url).toContain('/auth/linkedin');
  });
});

// ─── conversationService ──────────────────────────────────────────────────

const mockConversation = {
  id: 'c1', name: null, is_group: false,
  created_at: '2024-01-01', updated_at: '2024-01-01',
  participants: [], unread_count: 0,
};
const mockMessage = {
  id: 'm1', conversation_id: 'c1', sender_id: 'u1',
  content: 'hello', message_type: 'text', created_at: '2024-01-01',
  sender: { id: 'u1', first_name: 'Alice', last_name: 'Smith' },
};

describe('conversationService.getConversations', () => {
  it('returns conversations array', async () => {
    mock.onGet('/api/conversations').reply(200, { conversations: [mockConversation] });
    const result = await conversationService.getConversations();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('c1');
  });
});

describe('conversationService.createConversation', () => {
  it('creates a DM conversation', async () => {
    mock.onPost('/api/conversations').reply(201, { conversation: mockConversation });
    const result = await conversationService.createConversation(['u2']);
    expect(result.id).toBe('c1');
  });

  it('creates a group conversation with name', async () => {
    const group = { ...mockConversation, is_group: true, name: 'Team' };
    mock.onPost('/api/conversations').reply(201, { conversation: group });
    const result = await conversationService.createConversation(['u2', 'u3'], 'Team', true);
    expect(result.name).toBe('Team');
  });
});

describe('conversationService.getMessages', () => {
  it('returns messages array', async () => {
    mock.onGet('/api/conversations/c1/messages').reply(200, { messages: [mockMessage] });
    const result = await conversationService.getMessages('c1');
    expect(result[0].content).toBe('hello');
  });

  it('passes limit and offset query params', async () => {
    mock.onGet('/api/conversations/c1/messages').reply(200, { messages: [] });
    await conversationService.getMessages('c1', 10, 20);
    expect(mock.history.get[0].params).toMatchObject({ limit: 10, offset: 20 });
  });
});

describe('conversationService.markAsRead', () => {
  it('calls PUT endpoint', async () => {
    mock.onPut('/api/conversations/c1/read').reply(200, { message: 'ok' });
    await expect(conversationService.markAsRead('c1')).resolves.toBeUndefined();
  });
});

// ─── eventService ─────────────────────────────────────────────────────────

const mockEvent = {
  id: 'e1', title: 'Keynote', start_time: '2026-01-01T10:00:00Z',
  created_by: 'u1', creator_first_name: 'Alice', creator_last_name: 'Smith',
  created_at: '2024-01-01', updated_at: '2024-01-01',
};

describe('eventService.getEvents', () => {
  it('returns events array', async () => {
    mock.onGet('/api/events').reply(200, { events: [mockEvent] });
    const result = await eventService.getEvents();
    expect(result[0].title).toBe('Keynote');
  });
});

describe('eventService.createEvent', () => {
  it('creates event and returns it', async () => {
    mock.onPost('/api/events').reply(201, { event: mockEvent });
    const result = await eventService.createEvent({
      title: 'Keynote', start_time: '2026-01-01T10:00:00Z',
    });
    expect(result.id).toBe('e1');
  });
});

describe('eventService.rsvp', () => {
  it('sends rsvp request', async () => {
    mock.onPost('/api/events/e1/rsvp').reply(200, {});
    await expect(eventService.rsvp('e1', 'yes')).resolves.toBeUndefined();
    expect(mock.history.post[0].data).toContain('"yes"');
  });

  it('supports maybe and no statuses', async () => {
    mock.onPost('/api/events/e1/rsvp').reply(200, {});
    await eventService.rsvp('e1', 'maybe');
    mock.onPost('/api/events/e1/rsvp').reply(200, {});
    await eventService.rsvp('e1', 'no');
    expect(mock.history.post).toHaveLength(2);
  });
});

// ─── userService ──────────────────────────────────────────────────────────

describe('userService.getProfile', () => {
  it('returns user', async () => {
    mock.onGet('/api/users/u1').reply(200, { user: mockUser });
    const result = await userService.getProfile('u1');
    expect(result.id).toBe('u1');
  });
});

describe('userService.updateProfile', () => {
  it('updates and returns user', async () => {
    const updated = { ...mockUser, bio: 'New bio' };
    mock.onPut('/api/users/profile').reply(200, { user: updated });
    const result = await userService.updateProfile({ bio: 'New bio' });
    expect(result.bio).toBe('New bio');
  });
});

describe('userService.uploadProfilePicture', () => {
  it('uploads file and returns picture URL', async () => {
    mock.onPost('/api/users/profile/picture').reply(200, {
      profile_picture: '/uploads/profile-pictures/pic.jpg',
    });
    const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
    const result = await userService.uploadProfilePicture(file);
    expect(result).toBe('/uploads/profile-pictures/pic.jpg');
    expect(mock.history.post[0].headers?.['Content-Type']).toBe('multipart/form-data');
  });
});

describe('userService.getEventContacts', () => {
  it('returns contacts array', async () => {
    const contacts = [{ id: 'u2', first_name: 'Bob', last_name: 'Jones', is_online: true }];
    mock.onGet('/api/users/event-contacts').reply(200, { contacts });
    const result = await userService.getEventContacts();
    expect(result[0].id).toBe('u2');
  });
});

describe('userService.searchUsers', () => {
  it('returns users with no params', async () => {
    mock.onGet('/api/users/search').reply(200, { users: [mockUser] });
    const result = await userService.searchUsers({});
    expect(result).toHaveLength(1);
  });

  it('passes all filter params', async () => {
    mock.onGet('/api/users/search').reply(200, { users: [] });
    await userService.searchUsers({ query: 'alice', skills: ['JS'], tags: ['hiring'], limit: 5, offset: 10 });
    const params = mock.history.get[0].params;
    expect(params.query).toBe('alice');
    expect(params.skills).toEqual(['JS']);
    expect(params.limit).toBe(5);
    expect(params.offset).toBe(10);
  });
});
