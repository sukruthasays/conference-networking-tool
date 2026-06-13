import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { authService } from '../services/auth';

vi.mock('../services/auth');

const mockAuthService = authService as jest.Mocked<typeof authService>;

const mockUser = {
  id: 'u1',
  email: 'a@b.com',
  first_name: 'Alice',
  last_name: 'Smith',
  skills: [],
  tags: [],
};

const TestConsumer: React.FC = () => {
  const { user, loading, login, signup, logout, updateUser } = useAuth();

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <span data-testid="user">{user ? user.first_name : 'no-user'}</span>
      <button onClick={() => login({ email: 'a@b.com', password: 'pw' })}>Login</button>
      <button onClick={() => signup({ email: 'a@b.com', password: 'pw', first_name: 'Alice', last_name: 'Smith' })}>Signup</button>
      <button onClick={logout}>Logout</button>
      <button onClick={() => updateUser({ ...mockUser, first_name: 'Updated' })}>Update</button>
    </div>
  );
};

const renderWithAuth = () =>
  render(
    <AuthProvider>
      <TestConsumer />
    </AuthProvider>
  );

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('resolves to no user when no token in localStorage', async () => {
    // no token — getCurrentUser shouldn't be called, loading resolves quickly
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('no-user'));
  });

  it('loads current user when token exists in localStorage', async () => {
    localStorage.setItem('token', 'valid-token');
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('Alice'));
  });

  it('clears token and stays as no-user when getCurrentUser fails', async () => {
    localStorage.setItem('token', 'bad-token');
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('Unauthorized'));
    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('no-user'));
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('login sets user', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    mockAuthService.login.mockResolvedValue({ token: 'tok', user: mockUser });
    renderWithAuth();
    await waitFor(() => screen.getByTestId('user'));
    await userEvent.click(screen.getByText('Login'));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('Alice'));
  });

  it('signup sets user', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    mockAuthService.signup.mockResolvedValue({ token: 'tok', user: mockUser });
    renderWithAuth();
    await waitFor(() => screen.getByTestId('user'));
    await userEvent.click(screen.getByText('Signup'));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('Alice'));
  });

  it('logout clears user', async () => {
    localStorage.setItem('token', 'valid-token');
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    mockAuthService.logout.mockImplementation(() => localStorage.removeItem('token'));
    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('Alice'));
    await userEvent.click(screen.getByText('Logout'));
    expect(screen.getByTestId('user').textContent).toBe('no-user');
  });

  it('updateUser updates user in context', async () => {
    localStorage.setItem('token', 'valid-token');
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser);
    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('Alice'));
    await userEvent.click(screen.getByText('Update'));
    expect(screen.getByTestId('user').textContent).toBe('Updated');
  });

  it('throws when useAuth is used outside AuthProvider', () => {
    const Bad: React.FC = () => {
      useAuth();
      return null;
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Bad />)).toThrow('useAuth must be used within an AuthProvider');
    spy.mockRestore();
  });
});
