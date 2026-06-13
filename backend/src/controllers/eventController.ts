import { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import pool from '../config/database';

export const createEventValidation = [
  body('title').notEmpty().withMessage('Title is required'),
  body('start_time').isISO8601().withMessage('Valid start time is required'),
  body('end_time').optional().isISO8601().withMessage('End time must be a valid date'),
  body('description').optional().isString(),
  body('location').optional().isString(),
];

export const getEvents = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;

    const result = await pool.query(
      `SELECT
        e.*,
        u.first_name AS creator_first_name,
        u.last_name AS creator_last_name,
        r.status AS my_rsvp
       FROM events e
       JOIN users u ON u.id = e.created_by
       LEFT JOIN event_rsvps r ON r.event_id = e.id AND r.user_id = $1
       ORDER BY e.start_time ASC`,
      [userId]
    );

    res.json({ events: result.rows });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ error: 'Failed to get events' });
  }
};

export const createEvent = async (req: Request, res: Response): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { title, description, location, start_time, end_time } = req.body;

    const result = await pool.query(
      `INSERT INTO events (title, description, location, start_time, end_time, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [title, description || null, location || null, start_time, end_time || null, userId]
    );

    res.status(201).json({ event: result.rows[0] });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
};

export const rsvpEvent = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { eventId } = req.params;
    const { status } = req.body;

    if (!['yes', 'no', 'maybe'].includes(status)) {
      res.status(400).json({ error: 'Status must be yes, no, or maybe' });
      return;
    }

    const result = await pool.query(
      `INSERT INTO event_rsvps (event_id, user_id, status)
       VALUES ($1, $2, $3)
       ON CONFLICT (event_id, user_id) DO UPDATE SET status = $3
       RETURNING *`,
      [eventId, userId, status]
    );

    res.json({ rsvp: result.rows[0] });
  } catch (error) {
    console.error('RSVP error:', error);
    res.status(500).json({ error: 'Failed to RSVP' });
  }
};
