import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  message_type: string;
  created_at: string;
  sender: {
    id: string;
    first_name: string;
    last_name: string;
    profile_picture?: string;
  };
}

interface SocketContextType {
  socket: Socket | null;
  connected: boolean;
  onlineUsers: string[];
  sendMessage: (conversationId: string, content: string) => void;
  joinConversation: (conversationId: string) => void;
  leaveConversation: (conversationId: string) => void;
  startTyping: (conversationId: string) => void;
  stopTyping: (conversationId: string) => void;
  markAsRead: (conversationId: string) => void;
  onNewMessage: (callback: (message: Message) => void) => void;
  onUserTyping: (callback: (data: { userId: string; conversationId: string }) => void) => void;
  onUserStoppedTyping: (callback: (data: { userId: string; conversationId: string }) => void) => void;
  onUserOnline: (callback: (data: { userId: string }) => void) => void;
  onUserOffline: (callback: (data: { userId: string }) => void) => void;
}

export const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setConnected(false);
      }
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    const newSocket = io(import.meta.env.VITE_API_URL || 'http://localhost:5001', {
      auth: { token },
    });

    newSocket.on('connect', () => {
      console.log('Socket connected');
      setConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setConnected(false);
    });

    newSocket.on('user:online', (data: { userId: string }) => {
      setOnlineUsers((prev) => [...new Set([...prev, data.userId])]);
    });

    newSocket.on('user:offline', (data: { userId: string }) => {
      setOnlineUsers((prev) => prev.filter((id) => id !== data.userId));
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user]);

  const sendMessage = (conversationId: string, content: string) => {
    if (socket && connected) {
      socket.emit('message:send', { conversationId, content });
    }
  };

  const joinConversation = (conversationId: string) => {
    if (socket && connected) {
      socket.emit('conversation:join', conversationId);
    }
  };

  const leaveConversation = (conversationId: string) => {
    if (socket && connected) {
      socket.emit('conversation:leave', conversationId);
    }
  };

  const startTyping = (conversationId: string) => {
    if (socket && connected) {
      socket.emit('typing:start', { conversationId });
    }
  };

  const stopTyping = (conversationId: string) => {
    if (socket && connected) {
      socket.emit('typing:stop', { conversationId });
    }
  };

  const markAsRead = (conversationId: string) => {
    if (socket && connected) {
      socket.emit('messages:mark-read', { conversationId });
    }
  };

  const onNewMessage = (callback: (message: Message) => void) => {
    if (socket) {
      socket.on('message:new', callback);
    }
  };

  const onUserTyping = (callback: (data: { userId: string; conversationId: string }) => void) => {
    if (socket) {
      socket.on('user:typing', callback);
    }
  };

  const onUserStoppedTyping = (callback: (data: { userId: string; conversationId: string }) => void) => {
    if (socket) {
      socket.on('user:stopped-typing', callback);
    }
  };

  const onUserOnline = (callback: (data: { userId: string }) => void) => {
    if (socket) {
      socket.on('user:online', callback);
    }
  };

  const onUserOffline = (callback: (data: { userId: string }) => void) => {
    if (socket) {
      socket.on('user:offline', callback);
    }
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        onlineUsers,
        sendMessage,
        joinConversation,
        leaveConversation,
        startTyping,
        stopTyping,
        markAsRead,
        onNewMessage,
        onUserTyping,
        onUserStoppedTyping,
        onUserOnline,
        onUserOffline,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
