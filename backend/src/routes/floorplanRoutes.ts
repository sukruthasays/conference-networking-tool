import { Router } from 'express';
import { getOrCreateFloorPlan } from '../controllers/floorplanController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/:eventId/floorplan', getOrCreateFloorPlan);

export default router;
