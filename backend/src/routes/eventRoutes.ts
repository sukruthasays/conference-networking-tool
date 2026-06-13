import { Router } from 'express';
import { getEvents, createEvent, createEventValidation, rsvpEvent } from '../controllers/eventController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getEvents);
router.post('/', createEventValidation, createEvent);
router.post('/:eventId/rsvp', rsvpEvent);

export default router;
