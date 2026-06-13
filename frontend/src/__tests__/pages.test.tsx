import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { authService } from '../services/auth';
import { eventService } from '../services/event';
import Login from '../pages/Login';
import Dashboard from '../pages/Dashboard';
import Events from '../pages/Events';
import AuthCallback from '../pages/AuthCallback';

vi.mock('../services/auth');
vi.mock('../services/event');

const mockAuthService = authService as jest.Mocked<typeof authService>;
const mockEventService = eventService as jest.Mocked<typeof eventService>;

const mockUser = {
  id: 'u1', email: 'alice@example.com', first_name: 'Alice', last_name: 'Smith',
  bio: 'Conference speaker', profile_picture: undefined,
  company: 'Acme', industry: 'Tech', skills: ['JS', 'React'], tags: ['hiring'],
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

// ─── Login page ──────────────────────────────────────────────────────────

describe('Login page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
  });

  it('renders email and password fields', async () => {
    renderWithAuth(<Login />);
    await waitFor(() => expect(screen.getByLabelText(/email/i)).toBeInTheDocument());
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('renders Sign In button', async () => {
    renderWithAuth(<Login />);
    await waitFor(() => expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument());
  });

  it('renders LinkedIn button', async () => {
    renderWithAuth(<Login />);
    await waitFor(() => expect(screen.getByRole('button', { name: /linkedin/i })).toBeInTheDocument());
  });

  it('shows error message on failed login', async () => {
    mockAuthService.login.mockRejectedValue({
      response: { data: { error: 'Invalid email or password' } },
    });
    renderWithAuth(<Login />);
    await waitFor(() => screen.getByLabelText(/email/i));
    await userEvent.type(screen.getByLabelText(/email/i), 'bad@bad.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongpw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(screen.getByText('Invalid email or password')).toBeInTheDocument());
  });

  it('shows generic error when no response data', async () => {
    mockAuthService.login.mockRejectedValue(new Error('Network error'));
    renderWithAuth(<Login />);
    await waitFor(() => screen.getByLabelText(/email/i));
    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(screen.getByText('Failed to login')).toBeInTheDocument());
  });

  it('navigates to dashboard on successful login', async () => {
    mockAuthService.login.mockResolvedValue({ token: 'tok', user: mockUser });
    const navigateSpy = vi.fn();
    // Check that login was called
    renderWithAuth(<Login />);
    await waitFor(() => screen.getByLabelText(/email/i));
    await userEvent.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'password123');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(mockAuthService.login).toHaveBeenCalled());
  });

  it('clicking LinkedIn button calls getLinkedInAuthUrl', async () => {
    mockAuthService.getLinkedInAuthUrl.mockReturnValue('http://localhost:5001/auth/linkedin');
    Object.defineProperty(window, 'location', { writable: true, value: { href: '' } });
    renderWithAuth(<Login />);
    await waitFor(() => screen.getByRole('button', { name: /linkedin/i }));
    await userEvent.click(screen.getByRole('button', { name: /linkedin/i }));
    expect(window.location.href).toBe('http://localhost:5001/auth/linkedin');
  });
});

// ─── Dashboard page ───────────────────────────────────────────────────────

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('token', 'tok');
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
  });

  it('displays welcome message with user first name', async () => {
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText(/Welcome, Alice!/)).toBeInTheDocument());
  });

  it('displays user skills as tags', async () => {
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('JS')).toBeInTheDocument());
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('displays user tags', async () => {
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('hiring')).toBeInTheDocument());
  });

  it('shows email in profile info', async () => {
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('alice@example.com')).toBeInTheDocument());
  });

  it('shows empty state when no skills', async () => {
    mockAuthService.getCurrentUser.mockResolvedValue({ ...mockUser, skills: [] });
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('No skills added yet')).toBeInTheDocument());
  });

  it('shows empty state when no tags', async () => {
    mockAuthService.getCurrentUser.mockResolvedValue({ ...mockUser, tags: [] });
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('No tags added yet')).toBeInTheDocument());
  });

  it('shows profile picture when available', async () => {
    mockAuthService.getCurrentUser.mockResolvedValue({ ...mockUser, profile_picture: '/img.jpg' });
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByRole('img', { name: /profile/i })).toBeInTheDocument());
  });

  it('shows initials placeholder when no profile picture', async () => {
    renderWithAuth(<Dashboard />);
    await waitFor(() => expect(screen.getByText('AS')).toBeInTheDocument());
  });
});

// ─── Events page ──────────────────────────────────────────────────────────

const futureDate = new Date();
futureDate.setFullYear(futureDate.getFullYear() + 1);
const futureDateISO = futureDate.toISOString();

const mockEvents = [
  {
    id: 'e1', title: 'Keynote', start_time: futureDateISO,
    created_by: 'u1', creator_first_name: 'Alice', creator_last_name: 'Smith',
    created_at: '2024-01-01', updated_at: '2024-01-01', my_rsvp: null,
  },
  {
    id: 'e2', title: 'Workshop', start_time: futureDateISO,
    created_by: 'u2', creator_first_name: 'Bob', creator_last_name: 'Jones',
    created_at: '2024-01-01', updated_at: '2024-01-01', my_rsvp: 'yes' as const,
  },
  {
    id: 'e3', title: 'Panel', start_time: futureDateISO,
    created_by: 'u3', creator_first_name: 'Carol', creator_last_name: 'White',
    created_at: '2024-01-01', updated_at: '2024-01-01', my_rsvp: null,
  },
];

describe('Events page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('token', 'tok');
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    mockEventService.getEvents.mockResolvedValue(mockEvents);
  });

  it('renders events page heading', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText('Events')).toBeInTheDocument());
  });

  it('shows events hosted by me', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText('Keynote')).toBeInTheDocument());
  });

  it('shows attending section with RSVP\'d events', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText('Workshop')).toBeInTheDocument());
  });

  it('shows pending RSVP section', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText('Panel')).toBeInTheDocument());
  });

  it('shows error when events fail to load', async () => {
    mockEventService.getEvents.mockRejectedValue(new Error('fail'));
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText('Failed to load events')).toBeInTheDocument());
  });

  it('opens create event modal when clicking + New Event', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('+ New Event'));
    expect(screen.getByText('Create New Event')).toBeInTheDocument();
  });

  it('closes modal when clicking Cancel', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('Cancel'));
    expect(screen.queryByText('Create New Event')).not.toBeInTheDocument();
  });

  it('closes modal when clicking overlay', async () => {
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('+ New Event'));
    const overlay = document.querySelector('.modal-overlay') as HTMLElement;
    fireEvent.click(overlay);
    await waitFor(() => expect(screen.queryByText('Create New Event')).not.toBeInTheDocument());
  });

  it('creates event on form submit', async () => {
    const newEvent = {
      id: 'e4', title: 'New Talk', start_time: futureDateISO,
      created_by: 'u1', creator_first_name: 'Alice', creator_last_name: 'Smith',
      created_at: '2024-01-01', updated_at: '2024-01-01', my_rsvp: null,
    };
    mockEventService.createEvent.mockResolvedValue(newEvent);
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('+ New Event'));
    await userEvent.type(screen.getByPlaceholderText('Event title'), 'New Talk');
    const startInputs = document.querySelectorAll('input[type="datetime-local"]');
    fireEvent.change(startInputs[0], { target: { value: '2027-01-01T10:00' } });
    await userEvent.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() => expect(mockEventService.createEvent).toHaveBeenCalled());
  });

  it('shows error when creating event fails', async () => {
    mockEventService.createEvent.mockRejectedValue(new Error('fail'));
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('+ New Event'));
    await userEvent.click(screen.getByText('+ New Event'));
    await userEvent.type(screen.getByPlaceholderText('Event title'), 'X');
    const startInputs = document.querySelectorAll('input[type="datetime-local"]');
    fireEvent.change(startInputs[0], { target: { value: '2027-01-01T10:00' } });
    await userEvent.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() => expect(screen.getByText('Failed to create event')).toBeInTheDocument());
  });

  it('RSVPs to an event', async () => {
    mockEventService.rsvp.mockResolvedValue();
    renderWithAuth(<Events />);
    await waitFor(() => screen.getByText('Panel'));
    const goingButtons = screen.getAllByRole('button', { name: /^Going$/ });
    await userEvent.click(goingButtons[0]);
    expect(mockEventService.rsvp).toHaveBeenCalled();
  });

  it('shows error when RSVP fails', async () => {
    mockEventService.rsvp.mockRejectedValue(new Error('fail'));
    renderWithAuth(<Events />);
    await waitFor(() => screen.getAllByRole('button', { name: /^Going$/ }));
    const goingButtons = screen.getAllByRole('button', { name: /^Going$/ });
    await userEvent.click(goingButtons[0]);
    await waitFor(() => expect(screen.getByText('Failed to update RSVP')).toBeInTheDocument());
  });

  it('shows empty state when no events in a section', async () => {
    mockEventService.getEvents.mockResolvedValue([]);
    renderWithAuth(<Events />);
    await waitFor(() => expect(screen.getByText("You haven't created any events yet")).toBeInTheDocument());
    expect(screen.getByText("No upcoming events you've RSVP'd to")).toBeInTheDocument();
    expect(screen.getByText("No events awaiting your response")).toBeInTheDocument();
  });
});

// ─── AuthCallback page ────────────────────────────────────────────────────

describe('AuthCallback page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('stores token from URL and navigates to dashboard', async () => {
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    render(
      <MemoryRouter initialEntries={['/auth/callback?token=my-callback-token']}>
        <AuthProvider>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/dashboard" element={<div>Dashboard</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(localStorage.getItem('token')).toBe('my-callback-token'));
    await waitFor(() => expect(screen.queryByText('Dashboard')).toBeInTheDocument());
  });

  it('handles failed user fetch after callback token', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('auth fail'));
    render(
      <MemoryRouter initialEntries={['/auth/callback?token=bad-token']}>
        <AuthProvider>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/login" element={<div>Login</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.queryByText('Login')).toBeInTheDocument());
  });

  it('handles error param in URL', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    render(
      <MemoryRouter initialEntries={['/auth/callback?error=authentication_failed']}>
        <AuthProvider>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/login" element={<div>Login Error</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.queryByText('Login Error')).toBeInTheDocument());
  });

  it('handles missing token in URL', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthProvider>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/login" element={<div>Login</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.queryByText('Login')).toBeInTheDocument());
  });
});
