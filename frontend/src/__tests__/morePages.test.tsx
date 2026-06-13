import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { authService } from '../services/auth';
import { userService } from '../services/user';
import { conversationService } from '../services/conversation';
import Signup from '../pages/Signup';
import Search from '../pages/Search';

vi.mock('../services/auth');
vi.mock('../services/user');
vi.mock('../services/conversation');

const mockAuthService = authService as jest.Mocked<typeof authService>;
const mockUserService = userService as jest.Mocked<typeof userService>;
const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;

const mockUser = {
  id: 'u1', email: 'alice@example.com', first_name: 'Alice', last_name: 'Smith',
  bio: 'Conference speaker', company: 'Acme', industry: 'Tech',
  skills: ['JS', 'React'], tags: ['hiring'],
  linkedin_url: 'https://linkedin.com/in/alice',
};

function renderWithAuth(ui: React.ReactElement, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        {ui}
      </AuthProvider>
    </MemoryRouter>
  );
}

// ─── Signup page ──────────────────────────────────────────────────────────

describe('Signup page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
  });

  it('renders the Create Account heading', async () => {
    renderWithAuth(<Signup />);
    expect(screen.getByRole('heading', { name: 'Create Account' })).toBeInTheDocument();
  });

  it('renders all required fields', async () => {
    renderWithAuth(<Signup />);
    expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/last name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toBeInTheDocument();
  });

  it('adds and removes skills', async () => {
    renderWithAuth(<Signup />);
    const skillsInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillsInput, 'JavaScript');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    expect(screen.getByText('JavaScript')).toBeInTheDocument();
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    await userEvent.click(removeButtons[0]);
    expect(screen.queryByText('JavaScript')).not.toBeInTheDocument();
  });

  it('adds skill on Enter key press', async () => {
    renderWithAuth(<Signup />);
    const skillsInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillsInput, 'React{Enter}');
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('does not add duplicate skills', async () => {
    renderWithAuth(<Signup />);
    const skillsInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillsInput, 'JS');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await userEvent.type(skillsInput, 'JS');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    expect(screen.getAllByText('JS')).toHaveLength(1);
  });

  it('adds and removes tags', async () => {
    renderWithAuth(<Signup />);
    const tagInput = screen.getByPlaceholderText(/add a tag and press enter/i);
    await userEvent.type(tagInput, 'hiring');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[1]);
    expect(screen.getByText('hiring')).toBeInTheDocument();
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    await userEvent.click(removeButtons[0]);
    expect(screen.queryByText('hiring')).not.toBeInTheDocument();
  });

  it('adds tag on Enter key press', async () => {
    renderWithAuth(<Signup />);
    const tagInput = screen.getByPlaceholderText(/add a tag and press enter/i);
    await userEvent.type(tagInput, 'speaker{Enter}');
    expect(screen.getByText('speaker')).toBeInTheDocument();
  });

  it('submits form and calls signup', async () => {
    mockAuthService.signup.mockResolvedValue({ token: 'tok', user: mockUser });
    renderWithAuth(<Signup />);
    await userEvent.type(screen.getByLabelText(/first name/i), 'Alice');
    await userEvent.type(screen.getByLabelText(/last name/i), 'Smith');
    await userEvent.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await userEvent.type(screen.getByLabelText(/^password/i), 'password123');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(mockAuthService.signup).toHaveBeenCalled());
  });

  it('shows error when signup fails', async () => {
    mockAuthService.signup.mockRejectedValue({
      response: { data: { error: 'Email already exists' } },
    });
    renderWithAuth(<Signup />);
    await userEvent.type(screen.getByLabelText(/first name/i), 'Alice');
    await userEvent.type(screen.getByLabelText(/last name/i), 'Smith');
    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com');
    await userEvent.type(screen.getByLabelText(/^password/i), 'password123');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(screen.getByText('Email already exists')).toBeInTheDocument());
  });

  it('shows generic error when no response data', async () => {
    mockAuthService.signup.mockRejectedValue(new Error('Network error'));
    renderWithAuth(<Signup />);
    await userEvent.type(screen.getByLabelText(/first name/i), 'Alice');
    await userEvent.type(screen.getByLabelText(/last name/i), 'Smith');
    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com');
    await userEvent.type(screen.getByLabelText(/^password/i), 'password123');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(screen.getByText('Failed to create account')).toBeInTheDocument());
  });

  it('LinkedIn signup button navigates to LinkedIn URL', async () => {
    mockAuthService.getLinkedInAuthUrl.mockReturnValue('http://localhost:5001/auth/linkedin');
    Object.defineProperty(window, 'location', { writable: true, value: { href: '' } });
    renderWithAuth(<Signup />);
    await userEvent.click(screen.getByRole('button', { name: /sign up with linkedin/i }));
    expect(window.location.href).toBe('http://localhost:5001/auth/linkedin');
  });
});

// ─── Search page ──────────────────────────────────────────────────────────

describe('Search page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    mockUserService.searchUsers.mockResolvedValue([]);
  });

  it('renders the search form', async () => {
    renderWithAuth(<Search />);
    expect(screen.getByLabelText(/search by name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/company/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/industry/i)).toBeInTheDocument();
  });

  it('searches and shows results', async () => {
    const users = [{ ...mockUser, id: 'u2', email: 'bob@example.com', first_name: 'Bob', last_name: 'Jones' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.type(screen.getByLabelText(/search by name/i), 'Bob');
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('Bob Jones')).toBeInTheDocument());
  });

  it('shows user company and industry in results', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones', company: 'Globex', industry: 'Finance' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText(/Globex/)).toBeInTheDocument());
    expect(screen.getByText(/Finance/)).toBeInTheDocument();
  });

  it('shows user bio in results', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones', bio: 'Cloud developer' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('Cloud developer')).toBeInTheDocument());
  });

  it('shows user profile picture in results', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones', profile_picture: '/img.jpg' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByRole('img')).toBeInTheDocument());
  });

  it('shows skills in result card', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones', skills: ['Python', 'ML'] }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('Python')).toBeInTheDocument());
  });

  it('shows +N more when skills exceed 5', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones',
      skills: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('+2 more')).toBeInTheDocument());
  });

  it('shows LinkedIn link in results when available', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByRole('link', { name: /linkedin/i })).toBeInTheDocument());
  });

  it('shows no-results message when empty', async () => {
    mockUserService.searchUsers.mockResolvedValue([]);
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText(/no users found/i)).toBeInTheDocument());
  });

  it('shows error when search fails', async () => {
    mockUserService.searchUsers.mockRejectedValue({
      response: { data: { error: 'Server error' } },
    });
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('Server error')).toBeInTheDocument());
  });

  it('shows generic error when no response data on search failure', async () => {
    mockUserService.searchUsers.mockRejectedValue(new Error('Network'));
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => expect(screen.getByText('Failed to search users')).toBeInTheDocument());
  });

  it('adds and removes skills filter', async () => {
    mockUserService.searchUsers.mockResolvedValue([]);
    renderWithAuth(<Search />);
    const skillInput = screen.getByPlaceholderText(/add skill and press enter/i);
    await userEvent.type(skillInput, 'React');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    expect(screen.getByText('React')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '×' }));
    expect(screen.queryByText('React')).not.toBeInTheDocument();
  });

  it('adds skill filter on Enter key', async () => {
    renderWithAuth(<Search />);
    const skillInput = screen.getByPlaceholderText(/add skill and press enter/i);
    await userEvent.type(skillInput, 'Python{Enter}');
    expect(screen.getByText('Python')).toBeInTheDocument();
  });

  it('adds and removes tags filter', async () => {
    renderWithAuth(<Search />);
    const tagInput = screen.getByPlaceholderText(/add tag and press enter/i);
    await userEvent.type(tagInput, 'hiring');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[1]);
    expect(screen.getByText('hiring')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '×' }));
    expect(screen.queryByText('hiring')).not.toBeInTheDocument();
  });

  it('adds tag on Enter key', async () => {
    renderWithAuth(<Search />);
    const tagInput = screen.getByPlaceholderText(/add tag and press enter/i);
    await userEvent.type(tagInput, 'speaker{Enter}');
    expect(screen.getByText('speaker')).toBeInTheDocument();
  });

  it('clear filters resets state', async () => {
    mockUserService.searchUsers.mockResolvedValue([{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones' }]);
    renderWithAuth(<Search />);
    await userEvent.type(screen.getByLabelText(/search by name/i), 'Bob');
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => screen.getByText('Bob Jones'));
    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(screen.queryByText('Bob Jones')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/search by name/i)).toHaveValue('');
  });

  it('Message button triggers conversation creation', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    mockConversationService.createConversation.mockResolvedValue({
      id: 'c1', is_group: false, created_at: '2024-01-01', updated_at: '2024-01-01',
      participants: [], unread_count: 0,
    });
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => screen.getByRole('button', { name: /message/i }));
    await userEvent.click(screen.getByRole('button', { name: /message/i }));
    await waitFor(() => expect(mockConversationService.createConversation).toHaveBeenCalledWith(['u2']));
  });

  it('shows error when starting chat fails', async () => {
    const users = [{ ...mockUser, id: 'u2', first_name: 'Bob', last_name: 'Jones' }];
    mockUserService.searchUsers.mockResolvedValue(users);
    mockConversationService.createConversation.mockRejectedValue(new Error('fail'));
    renderWithAuth(<Search />);
    await userEvent.click(screen.getByRole('button', { name: /search/i }));
    await waitFor(() => screen.getByRole('button', { name: /message/i }));
    await userEvent.click(screen.getByRole('button', { name: /message/i }));
    await waitFor(() => expect(screen.getByText('Failed to start conversation')).toBeInTheDocument());
  });
});
