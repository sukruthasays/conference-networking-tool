import api from './api';
import type { User, UpdateProfileData } from '../types/index';

export interface EventContact {
  id: string;
  first_name: string;
  last_name: string;
  profile_picture?: string;
  company?: string;
  industry?: string;
  is_online: boolean;
}

export const userService = {
  getProfile: async (userId: string): Promise<User> => {
    const response = await api.get<{ user: User }>(`/api/users/${userId}`);
    return response.data.user;
  },

  updateProfile: async (data: UpdateProfileData): Promise<User> => {
    const response = await api.put<{ user: User }>('/api/users/profile', data);
    return response.data.user;
  },

  uploadProfilePicture: async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('profile_picture', file);

    const response = await api.post<{ profile_picture: string }>(
      '/api/users/profile/picture',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data.profile_picture;
  },

  getEventContacts: async (): Promise<EventContact[]> => {
    const response = await api.get<{ contacts: EventContact[] }>('/api/users/event-contacts');
    return response.data.contacts;
  },

  searchUsers: async (params: {
    query?: string;
    skills?: string[];
    tags?: string[];
    limit?: number;
    offset?: number;
  }): Promise<User[]> => {
    const response = await api.get<{ users: User[] }>('/api/users/search', {
      params,
    });
    return response.data.users;
  },
};
