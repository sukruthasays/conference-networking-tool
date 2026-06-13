import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import pool from '../config/database';
import { JWTPayload } from '../types';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

// Store online users
const onlineUsers = new Map<string, string>(); // userId -> socketId

export const initializeSocketHandlers = (io: Server) => {
  // Authentication middleware
  io.use((socket: AuthenticatedSocket, next) => {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error('Authentication error'));
    }

    try {
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'your-secret-key'
      ) as JWTPayload;
      socket.userId = decoded.id;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.userId;

    if (!userId) {
      socket.disconnect();
      return;
    }

    console.log(`User connected: ${userId}`);

    // Add user to online users
    onlineUsers.set(userId, socket.id);

    // Broadcast online status to all connections
    io.emit('user:online', { userId });

    // Join user's conversation rooms
    socket.on('conversation:join', async (conversationId: string) => {
      try {
        // Verify user is participant in this conversation
        const result = await pool.query(
          'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
          [conversationId, userId]
        );

        if (result.rows.length > 0) {
          socket.join(conversationId);
          console.log(`User ${userId} joined conversation ${conversationId}`);
        }
      } catch (error) {
        console.error('Error joining conversation:', error);
      }
    });

    // Handle new message
    socket.on('message:send', async (data: {
      conversationId: string;
      content: string;
      messageType?: string;
    }) => {
      try {
        const { conversationId, content, messageType = 'text' } = data;

        // Verify user is participant
        const participantCheck = await pool.query(
          'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
          [conversationId, userId]
        );

        if (participantCheck.rows.length === 0) {
          socket.emit('error', { message: 'Not authorized' });
          return;
        }

        // Save message to database
        const messageResult = await pool.query(
          `INSERT INTO messages (conversation_id, sender_id, content, message_type)
           VALUES ($1, $2, $3, $4)
           RETURNING id, conversation_id, sender_id, content, message_type, created_at`,
          [conversationId, userId, content, messageType]
        );

        const message = messageResult.rows[0];

        // Get sender info
        const senderResult = await pool.query(
          'SELECT id, first_name, last_name, profile_picture FROM users WHERE id = $1',
          [userId]
        );

        const messageWithSender = {
          ...message,
          sender: senderResult.rows[0],
        };

        // Emit to all users in this conversation
        io.to(conversationId).emit('message:new', messageWithSender);

        // Send notification to offline users (future feature)
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle typing indicator
    socket.on('typing:start', (data: { conversationId: string }) => {
      socket.to(data.conversationId).emit('user:typing', {
        userId,
        conversationId: data.conversationId,
      });
    });

    socket.on('typing:stop', (data: { conversationId: string }) => {
      socket.to(data.conversationId).emit('user:stopped-typing', {
        userId,
        conversationId: data.conversationId,
      });
    });

    // Mark messages as read
    socket.on('messages:mark-read', async (data: { conversationId: string }) => {
      try {
        await pool.query(
          `UPDATE conversation_participants
           SET last_read_at = CURRENT_TIMESTAMP
           WHERE conversation_id = $1 AND user_id = $2`,
          [data.conversationId, userId]
        );

        // Notify other participants
        socket.to(data.conversationId).emit('messages:read', {
          userId,
          conversationId: data.conversationId,
        });
      } catch (error) {
        console.error('Error marking messages as read:', error);
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${userId}`);
      onlineUsers.delete(userId);

      // Broadcast offline status
      io.emit('user:offline', { userId });
    });
  });

  console.log('✅ Socket.io chat handlers initialized');
};

export const getOnlineUsers = () => Array.from(onlineUsers.keys());
