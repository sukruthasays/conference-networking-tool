import { Router } from 'express';
import {
  getConversations,
  createConversation,
  getConversationMessages,
  sendMessage,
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

// Send a message via REST (used for system/invite messages)
router.post('/:conversationId/messages', sendMessage);

// Mark conversation as read
router.put('/:conversationId/read', markConversationAsRead);

export default router;
