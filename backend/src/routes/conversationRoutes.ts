import { Router } from 'express';
import {
  getConversations,
  createConversation,
  getConversationMessages,
  markConversationAsRead,
} from '../controllers/conversationController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Get all conversations for current user
router.get('/', getConversations);

// Create new conversation
router.post('/', createConversation);

// Get messages for a conversation
router.get('/:conversationId/messages', getConversationMessages);

// Mark conversation as read
router.put('/:conversationId/read', markConversationAsRead);

export default router;
