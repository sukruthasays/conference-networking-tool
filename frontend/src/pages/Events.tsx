import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { eventService } from '../services/event';
import type { Event, CreateEventData } from '../types/index';
import './Events.css';

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};

const RsvpButtons: React.FC<{
  event: Event;
  onRsvp: (eventId: string, status: 'yes' | 'no' | 'maybe') => void;
}> = ({ event, onRsvp }) => (
  <div className="rsvp-buttons">
    {(['yes', 'maybe', 'no'] as const).map((s) => (
      <button
        key={s}
        className={`rsvp-btn ${event.my_rsvp === s ? `active-${s}` : ''}`}
        onClick={() => onRsvp(event.id, s)}
      >
        {s === 'yes' ? 'Going' : s === 'maybe' ? 'Maybe' : 'Decline'}
      </button>
    ))}
  </div>
);

const EventCard: React.FC<{
  event: Event;
  currentUserId: string;
  onRsvp: (eventId: string, status: 'yes' | 'no' | 'maybe') => void;
}> = ({ event, currentUserId, onRsvp }) => {
  const isOwner = event.created_by === currentUserId;

  return (
    <div className="event-card">
      <div className="event-info">
        <h4>{event.title}</h4>
        <div className="event-meta">
          <span>📅 {formatDate(event.start_time)} at {formatTime(event.start_time)}</span>
          {event.end_time && <span>– {formatTime(event.end_time)}</span>}
          {event.location && <span>📍 {event.location}</span>}
        </div>
        {event.description && <p className="event-description">{event.description}</p>}
        {!isOwner && (
          <p className="event-creator">
            By {event.creator_first_name} {event.creator_last_name}
          </p>
        )}
      </div>
      <div className="event-actions">
        {event.my_rsvp && (
          <span className={`rsvp-badge ${event.my_rsvp}`}>
            {event.my_rsvp === 'yes' ? 'Going' : event.my_rsvp === 'maybe' ? 'Maybe' : 'Declined'}
          </span>
        )}
        {!isOwner && <RsvpButtons event={event} onRsvp={onRsvp} />}
        <Link
          to={`/events/${event.id}/floorplan`}
          className="btn-floorplan"
          title="Open virtual floor plan"
        >
          🗺️ Floor Plan
        </Link>
      </div>
    </div>
  );
};

const emptyForm: CreateEventData = {
  title: '',
  description: '',
  location: '',
  start_time: '',
  end_time: '',
};

const Events: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState<CreateEventData>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    try {
      const data = await eventService.getEvents();
      setEvents(data);
    } catch {
      setError('Failed to load events');
    } finally {
      setLoading(false);
    }
  };

  const handleRsvp = async (eventId: string, status: 'yes' | 'no' | 'maybe') => {
    try {
      await eventService.rsvp(eventId, status);
      setEvents((prev) =>
        prev.map((e) => (e.id === eventId ? { ...e, my_rsvp: status } : e))
      );
    } catch {
      setError('Failed to update RSVP');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: CreateEventData = {
        title: formData.title,
        start_time: formData.start_time,
        ...(formData.description && { description: formData.description }),
        ...(formData.location && { location: formData.location }),
        ...(formData.end_time && { end_time: formData.end_time }),
      };
      const newEvent = await eventService.createEvent(payload);
      setEvents((prev) => [newEvent, ...prev]);
      setShowModal(false);
      setFormData(emptyForm);
    } catch {
      setError('Failed to create event');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const now = new Date();
  const myEvents = events.filter((e) => e.created_by === user?.id);
  const rsvpdUpcoming = events.filter(
    (e) => e.created_by !== user?.id && e.my_rsvp === 'yes' && new Date(e.start_time) >= now
  );
  const pendingEvents = events.filter(
    (e) => e.created_by !== user?.id && !e.my_rsvp && new Date(e.start_time) >= now
  );

  return (
    <div className="events-page">
      <header className="events-header">
        <h1>Conference Networking Tool</h1>
        <div className="header-actions">
          <button onClick={() => setShowModal(true)} className="btn-primary">
            + New Event
          </button>
          <button onClick={() => navigate('/dashboard')} className="btn-secondary">
            Home
          </button>
          <button onClick={handleLogout} className="btn-logout">
            Logout
          </button>
        </div>
      </header>

      <div className="events-content">
        <h2>Events</h2>
        <p>Manage and discover events at the conference</p>

        {error && <div className="error-message">{error}</div>}

        {loading ? (
          <p>Loading events...</p>
        ) : (
          <>
            <div className="events-section">
              <div className="section-header">
                <h3>Events Hosted By Me</h3>
                <span className="section-count">{myEvents.length}</span>
              </div>
              {myEvents.length === 0 ? (
                <p className="empty-state">You haven't created any events yet</p>
              ) : (
                myEvents.map((e) => (
                  <EventCard key={e.id} event={e} currentUserId={user!.id} onRsvp={handleRsvp} />
                ))
              )}
            </div>

            <div className="events-section">
              <div className="section-header">
                <h3>Attending</h3>
                <span className="section-count">{rsvpdUpcoming.length}</span>
              </div>
              {rsvpdUpcoming.length === 0 ? (
                <p className="empty-state">No upcoming events you've RSVP'd to</p>
              ) : (
                rsvpdUpcoming.map((e) => (
                  <EventCard key={e.id} event={e} currentUserId={user!.id} onRsvp={handleRsvp} />
                ))
              )}
            </div>

            <div className="events-section">
              <div className="section-header">
                <h3>Pending RSVP</h3>
                <span className="section-count">{pendingEvents.length}</span>
              </div>
              {pendingEvents.length === 0 ? (
                <p className="empty-state">No events awaiting your response</p>
              ) : (
                pendingEvents.map((e) => (
                  <EventCard key={e.id} event={e} currentUserId={user!.id} onRsvp={handleRsvp} />
                ))
              )}
            </div>
          </>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Create New Event</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  placeholder="Event title"
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="What's this event about?"
                />
              </div>
              <div className="form-group">
                <label>Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="e.g. Hall B, Room 204"
                />
              </div>
              <div className="form-group">
                <label>Start Time *</label>
                <input
                  type="datetime-local"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>End Time</label>
                <input
                  type="datetime-local"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Events;
