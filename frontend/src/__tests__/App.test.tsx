import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { authService } from '../services/auth';

vi.mock('../services/auth');
vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({
    on: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    off: vi.fn(),
  })),
}));

const mockAuthService = authService as jest.Mocked<typeof authService>;

describe('App routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('redirects unauthenticated user from / to /login page', async () => {
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('no token'));
    render(<App />);
    // Should end up on login page (has Sign In button)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });
  });

  it('shows loading state initially', () => {
    mockAuthService.getCurrentUser.mockResolvedValue({
      id: 'u1', email: 'a@b.com', first_name: 'Alice', last_name: 'Smith', skills: [], tags: [],
    });
    localStorage.setItem('token', 'tok');
    render(<App />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });
});

describe('ProtectedRoute', () => {
  it('shows loading while auth resolves', () => {
    // getCurrentUser never resolves — stays in loading
    mockAuthService.getCurrentUser.mockReturnValue(new Promise(() => {}));
    localStorage.setItem('token', 'tok');
    render(<App />);
    expect(screen.getAllByText('Loading...')).toHaveLength(1);
  });
});
