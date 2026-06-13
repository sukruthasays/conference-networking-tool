import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { userService } from '../services/user';
import Profile from '../pages/Profile';

vi.mock('../services/user');
vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../context/AuthContext';

const mockUserService = userService as jest.Mocked<typeof userService>;
const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const mockUser = {
  id: 'u1', email: 'alice@example.com', first_name: 'Alice', last_name: 'Smith',
  bio: 'Conference speaker', company: 'Acme', industry: 'Tech',
  skills: ['JS', 'React'], tags: ['hiring'],
  linkedin_url: 'https://linkedin.com/in/alice',
};

const mockUpdateUser = vi.fn();

function renderProfile(user = mockUser) {
  mockUseAuth.mockReturnValue({
    user,
    loading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    updateUser: mockUpdateUser,
  });
  return render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>
  );
}

describe('Profile page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserService.updateProfile.mockResolvedValue(mockUser);
    mockUserService.uploadProfilePicture.mockResolvedValue('/uploads/pic.jpg');
  });

  it('shows user profile info', () => {
    renderProfile();
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
  });

  it('shows company and industry', () => {
    renderProfile();
    expect(screen.getByText(/Acme/)).toBeInTheDocument();
    expect(screen.getByText(/Tech/)).toBeInTheDocument();
  });

  it('shows bio', () => {
    renderProfile();
    expect(screen.getByText('Conference speaker')).toBeInTheDocument();
  });

  it('shows LinkedIn link', () => {
    renderProfile();
    expect(screen.getByRole('link', { name: /linkedin/i })).toBeInTheDocument();
  });

  it('shows skills', () => {
    renderProfile();
    expect(screen.getByText('JS')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('shows tags', () => {
    renderProfile();
    expect(screen.getByText('hiring')).toBeInTheDocument();
  });

  it('shows empty state for skills when none', () => {
    renderProfile({ ...mockUser, skills: [] });
    expect(screen.getByText('No skills added yet')).toBeInTheDocument();
  });

  it('shows empty state for tags when none', () => {
    renderProfile({ ...mockUser, tags: [] });
    expect(screen.getByText('No tags added yet')).toBeInTheDocument();
  });

  it('shows profile picture when available', () => {
    renderProfile({ ...mockUser, profile_picture: '/img.jpg' });
    expect(screen.getByRole('img', { name: 'Profile' })).toBeInTheDocument();
  });

  it('shows initials when no profile picture', () => {
    renderProfile();
    expect(screen.getByText('AS')).toBeInTheDocument();
  });

  it('enters edit mode and shows form', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('cancel exits edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });

  it('saves profile changes', async () => {
    const updatedUser = { ...mockUser, bio: 'Updated bio' };
    mockUserService.updateProfile.mockResolvedValue(updatedUser);
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const bioField = screen.getByLabelText(/^bio/i);
    await userEvent.clear(bioField);
    await userEvent.type(bioField, 'Updated bio');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mockUserService.updateProfile).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument());
  });

  it('shows error when save fails with response data', async () => {
    mockUserService.updateProfile.mockRejectedValue({
      response: { data: { error: 'Validation error' } },
    });
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(screen.getByText(/Validation error/)).toBeInTheDocument());
  });

  it('shows generic error when save fails without response data', async () => {
    mockUserService.updateProfile.mockRejectedValue(new Error('Network'));
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(screen.getByText(/Failed to update profile/)).toBeInTheDocument());
  });

  it('adds skill in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const skillInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillInput, 'Vue');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    expect(screen.getByText('Vue')).toBeInTheDocument();
  });

  it('removes skill in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    await userEvent.click(removeButtons[0]);
    expect(screen.queryByText('JS')).not.toBeInTheDocument();
  });

  it('adds skill on Enter key in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const skillInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillInput, 'Svelte{Enter}');
    expect(screen.getByText('Svelte')).toBeInTheDocument();
  });

  it('does not add duplicate skills', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const skillInput = screen.getByPlaceholderText(/add a skill and press enter/i);
    await userEvent.type(skillInput, 'JS');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    // Still only one JS
    expect(screen.getAllByText('JS')).toHaveLength(1);
  });

  it('adds tag in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const tagInput = screen.getByPlaceholderText(/add a tag and press enter/i);
    await userEvent.type(tagInput, 'speaker');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[1]);
    expect(screen.getByText('speaker')).toBeInTheDocument();
  });

  it('removes tag in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    // First × button belongs to skills, second to tags
    await userEvent.click(removeButtons[removeButtons.length - 1]);
    expect(screen.queryByText('hiring')).not.toBeInTheDocument();
  });

  it('adds tag on Enter key in edit mode', async () => {
    renderProfile();
    await userEvent.click(screen.getByText('Edit Profile'));
    const tagInput = screen.getByPlaceholderText(/add a tag and press enter/i);
    await userEvent.type(tagInput, 'mentoring{Enter}');
    expect(screen.getByText('mentoring')).toBeInTheDocument();
  });

  it('uploads profile picture on file change', async () => {
    mockUserService.uploadProfilePicture.mockResolvedValue('/uploads/new-pic.jpg');
    renderProfile();
    const fileInput = document.getElementById('profile-picture-input') as HTMLInputElement;
    const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => expect(mockUserService.uploadProfilePicture).toHaveBeenCalledWith(file));
    expect(mockUpdateUser).toHaveBeenCalled();
  });

  it('shows error when upload fails', async () => {
    mockUserService.uploadProfilePicture.mockRejectedValue({
      response: { data: { error: 'Upload failed' } },
    });
    renderProfile();
    const fileInput = document.getElementById('profile-picture-input') as HTMLInputElement;
    const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText(/Upload failed/)).toBeInTheDocument());
  });

  it('shows generic upload error when no response data', async () => {
    mockUserService.uploadProfilePicture.mockRejectedValue(new Error('Network'));
    renderProfile();
    const fileInput = document.getElementById('profile-picture-input') as HTMLInputElement;
    const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText(/Failed to upload profile picture/)).toBeInTheDocument());
  });

  it('does nothing when file change has no file', async () => {
    renderProfile();
    const fileInput = document.getElementById('profile-picture-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(mockUserService.uploadProfilePicture).not.toHaveBeenCalled();
  });
});
