import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Dashboard from '../pages/Dashboard';

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../context/AuthContext';

const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const mockLogout = vi.fn();
const mockUser = {
  id: 'u1', email: 'alice@example.com', first_name: 'Alice', last_name: 'Smith',
  bio: 'Conference speaker', profile_picture: undefined,
  company: 'Acme', industry: 'Tech', skills: ['JS', 'React'], tags: ['hiring'],
};

function renderDashboard(user = mockUser) {
  mockUseAuth.mockReturnValue({
    user,
    loading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: mockLogout,
    updateUser: vi.fn(),
  });
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/login" element={<div>Login</div>} />
        <Route path="/profile" element={<div>Profile</div>} />
        <Route path="/search" element={<div>Search</div>} />
        <Route path="/messages" element={<div>Messages</div>} />
        <Route path="/events" element={<div>Events</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Dashboard page', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows welcome message with user first name', () => {
    renderDashboard();
    expect(screen.getByText(/Welcome, Alice!/)).toBeInTheDocument();
  });

  it('shows user name and email in profile card', () => {
    renderDashboard();
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
  });

  it('shows bio when present', () => {
    renderDashboard();
    expect(screen.getByText('Conference speaker')).toBeInTheDocument();
  });

  it('shows skills', () => {
    renderDashboard();
    expect(screen.getByText('JS')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('shows tags', () => {
    renderDashboard();
    expect(screen.getByText('hiring')).toBeInTheDocument();
  });

  it('shows empty state for skills when none', () => {
    renderDashboard({ ...mockUser, skills: [] });
    expect(screen.getByText('No skills added yet')).toBeInTheDocument();
  });

  it('shows empty state for tags when none', () => {
    renderDashboard({ ...mockUser, tags: [] });
    expect(screen.getByText('No tags added yet')).toBeInTheDocument();
  });

  it('shows profile picture when available', () => {
    renderDashboard({ ...mockUser, profile_picture: '/img.jpg' });
    expect(screen.getByRole('img', { name: 'Profile' })).toBeInTheDocument();
  });

  it('shows initials placeholder when no profile picture', () => {
    renderDashboard();
    expect(screen.getByText('AS')).toBeInTheDocument();
  });

  it('navigates to profile on My Profile button click', async () => {
    renderDashboard();
    await userEvent.click(screen.getAllByText('My Profile')[0]);
    expect(screen.getByText('Profile')).toBeInTheDocument();
  });

  it('navigates to search on Search button click', async () => {
    renderDashboard();
    await userEvent.click(screen.getByText(/search for people/i));
    expect(screen.getByText('Search')).toBeInTheDocument();
  });

  it('navigates to messages on Messages button click', async () => {
    renderDashboard();
    await userEvent.click(screen.getByText(/messages/i));
    expect(screen.getByText('Messages')).toBeInTheDocument();
  });

  it('navigates to events on Upcoming Events click', async () => {
    renderDashboard();
    await userEvent.click(screen.getByText(/upcoming events/i));
    expect(screen.getByText('Events')).toBeInTheDocument();
  });

  it('calls logout and navigates to login', async () => {
    renderDashboard();
    await userEvent.click(screen.getByText('Logout'));
    expect(mockLogout).toHaveBeenCalled();
    expect(screen.getByText('Login')).toBeInTheDocument();
  });
});
