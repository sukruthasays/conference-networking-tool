import { Request, Response } from 'express';
import pool from '../config/database';

export const getConversations = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Get all conversations for this user with latest message and unread count
    const result = await pool.query(
      `SELECT
        c.id,
        c.name,
        c.is_group,
        c.created_at,
        c.updated_at,
        (
          SELECT json_agg(json_build_object(
            'id', u.id,
            'first_name', u.first_name,
            'last_name', u.last_name,
            'profile_picture', u.profile_picture
          ))
          FROM conversation_participants cp
          JOIN users u ON cp.user_id = u.id
          WHERE cp.conversation_id = c.id AND cp.user_id != $1
        ) as participants,
        (
          SELECT json_build_object(
            'id', m.id,
            'content', m.content,
            'message_type', m.message_type,
            'created_at', m.created_at,
            'sender_id', m.sender_id
          )
          FROM messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.created_at DESC
          LIMIT 1
        ) as last_message,
        (
          SELECT COUNT(*)::int
          FROM messages m
          JOIN conversation_participants cp ON m.conversation_id = cp.conversation_id
          WHERE m.conversation_id = c.id
            AND cp.user_id = $1
            AND m.created_at > cp.last_read_at
            AND m.sender_id != $1
        ) as unread_count
      FROM conversations c
      JOIN conversation_participants cp ON c.id = cp.conversation_id
      WHERE cp.user_id = $1
      ORDER BY c.updated_at DESC`,
      [userId]
    );

    res.json({ conversations: result.rows });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ error: 'Failed to get conversations' });
  }
};

export const createConversation = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { participantIds, name, isGroup = false } = req.body;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!participantIds || participantIds.length === 0) {
      res.status(400).json({ error: 'At least one participant is required' });
      return;
    }

    // For one-on-one chats, check if conversation already exists
    if (!isGroup && participantIds.length === 1) {
      const existingConv = await pool.query(
        `SELECT c.id
         FROM conversations c
         JOIN conversation_participants cp1 ON c.id = cp1.conversation_id
         JOIN conversation_participants cp2 ON c.id = cp2.conversation_id
         WHERE c.is_group = false
           AND cp1.user_id = $1
           AND cp2.user_id = $2
           AND (
             SELECT COUNT(*) FROM conversation_participants WHERE conversation_id = c.id
           ) = 2`,
        [userId, participantIds[0]]
      );

      if (existingConv.rows.length > 0) {
        res.json({ conversation: { id: existingConv.rows[0].id } });
        return;
      }
    }

    // Create new conversation
    const convResult = await pool.query(
      `INSERT INTO conversations (name, is_group, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, name, is_group, created_at`,
      [name, isGroup, userId]
    );

    const conversation = convResult.rows[0];

    // Add creator as participant
    await pool.query(
      'INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1, $2)',
      [conversation.id, userId]
    );

    // Add other participants
    for (const participantId of participantIds) {
      await pool.query(
        'INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1, $2)',
        [conversation.id, participantId]
      );
    }

    res.status(201).json({ conversation });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: 'Failed to create conversation' });
  }
};

export const getConversationMessages = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { conversationId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Verify user is participant
    const participantCheck = await pool.query(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, userId]
    );

    if (participantCheck.rows.length === 0) {
      res.status(403).json({ error: 'Not authorized to view this conversation' });
      return;
    }

    // Get messages with sender info
    const result = await pool.query(
      `SELECT
        m.id,
        m.conversation_id,
        m.sender_id,
        m.content,
        m.message_type,
        m.created_at,
        json_build_object(
          'id', u.id,
          'first_name', u.first_name,
          'last_name', u.last_name,
          'profile_picture', u.profile_picture
        ) as sender
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.conversation_id = $1
      ORDER BY m.created_at DESC
      LIMIT $2 OFFSET $3`,
      [conversationId, parseInt(limit as string), parseInt(offset as string)]
    );

    // Reverse to get chronological order
    const messages = result.rows.reverse();

    res.json({ messages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to get messages' });
  }
};

export const sendMessage = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { conversationId } = req.params;
    const { content, messageType = 'text' } = req.body;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!content?.trim()) {
      res.status(400).json({ error: 'Message content is required' });
      return;
    }

    // Verify user is a participant
    const participantCheck = await pool.query(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, userId]
    );

    if (participantCheck.rows.length === 0) {
      res.status(403).json({ error: 'Not authorized to send to this conversation' });
      return;
    }

    const result = await pool.query(
      `INSERT INTO messages (conversation_id, sender_id, content, message_type)
       VALUES ($1, $2, $3, $4)
       RETURNING id, conversation_id, sender_id, content, message_type, created_at`,
      [conversationId, userId, content.trim(), messageType]
    );

    res.status(201).json({ message: result.rows[0] });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
};

export const markConversationAsRead = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { conversationId } = req.params;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    await pool.query(
      `UPDATE conversation_participants
       SET last_read_at = CURRENT_TIMESTAMP
       WHERE conversation_id = $1 AND user_id = $2`,
      [conversationId, userId]
    );

    res.json({ message: 'Marked as read' });
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
};
