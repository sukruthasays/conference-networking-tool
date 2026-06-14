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

interface UserSnippet {
  id: string;
  first_name: string;
  last_name: string;
  profile_picture?: string;
}

interface TableSeat {
  seat_index: number;
  user: UserSnippet;
}

interface RoundTable {
  id: string;
  label: string;
  position_x: number;
  position_y: number;
  radius: number;
  capacity: number;
  seats: TableSeat[];
}

interface FloorPlanData {
  id: string;
  event_id: string;
  width: number;
  height: number;
  tables: RoundTable[];
}

interface CursorState {
  userId: string;
  x: number;
  y: number;
  user: UserSnippet;
}

interface SeatState {
  tableId: string;
  seatIndex: number;
  user: UserSnippet;
}

export type {
  User, SignupData, LoginData, AuthResponse, UpdateProfileData, Event, CreateEventData,
  UserSnippet, TableSeat, RoundTable, FloorPlanData, CursorState, SeatState,
};
