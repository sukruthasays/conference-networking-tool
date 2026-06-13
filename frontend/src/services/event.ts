import api from './api';
import type { Event, CreateEventData } from '../types/index';

export const eventService = {
  getEvents: async (): Promise<Event[]> => {
    const response = await api.get<{ events: Event[] }>('/api/events');
    return response.data.events;
  },

  createEvent: async (data: CreateEventData): Promise<Event> => {
    const response = await api.post<{ event: Event }>('/api/events', data);
    return response.data.event;
  },

  rsvp: async (eventId: string, status: 'yes' | 'no' | 'maybe'): Promise<void> => {
    await api.post(`/api/events/${eventId}/rsvp`, { status });
  },
};
