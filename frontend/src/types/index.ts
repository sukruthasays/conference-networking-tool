interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  bio?: string;
  profile_picture?: string;
  linkedin_url?: string;
  company?: string;
  industry?: string;
  skills: string[];
  tags: string[];
  created_at?: string;
  updated_at?: string;
}

interface SignupData {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  bio?: string;
  linkedin_url?: string;
  company?: string;
  industry?: string;
  skills?: string[];
  tags?: string[];
}

interface LoginData {
  email: string;
  password: string;
}

interface AuthResponse {
  token: string;
  user: User;
  message?: string;
}

interface UpdateProfileData {
  first_name?: string;
  last_name?: string;
  bio?: string;
  linkedin_url?: string;
  company?: string;
  industry?: string;
  skills?: string[];
  tags?: string[];
}

interface Event {
  id: string;
  title: string;
  description?: string;
  location?: string;
  start_time: string;
  end_time?: string;
  created_by: string;
  creator_first_name: string;
  creator_last_name: string;
  my_rsvp?: 'yes' | 'no' | 'maybe' | null;
  created_at: string;
  updated_at: string;
}

interface CreateEventData {
  title: string;
  description?: string;
  location?: string;
  start_time: string;
  end_time?: string;
}

export type { User, SignupData, LoginData, AuthResponse, UpdateProfileData, Event, CreateEventData };
