import { Request } from 'express';

export interface UserProfile {
  id: string;
  email: string;
  password_hash?: string;
  first_name: string;
  last_name: string;
  bio?: string;
  profile_picture?: string;
  linkedin_url?: string;
  linkedin_id?: string;
  company?: string;
  industry?: string;
  skills: string[];
  tags: string[];
  created_at: Date;
  updated_at: Date;
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

export interface JWTPayload {
  id: string;
  email: string;
}

export interface LinkedInProfile {
  id: string;
  displayName: string;
  name: {
    givenName: string;
    familyName: string;
  };
  emails: Array<{ value: string }>;
  photos?: Array<{ value: string }>;
  _json: {
    vanityName?: string;
  };
}

export interface SignupRequest {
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

export interface LoginRequest {
  email: string;
  password: string;
}

export interface UpdateProfileRequest {
  first_name?: string;
  last_name?: string;
  bio?: string;
  linkedin_url?: string;
  company?: string;
  industry?: string;
  skills?: string[];
  tags?: string[];
}
