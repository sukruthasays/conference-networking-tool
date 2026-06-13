import api from './api';

export interface Conversation {
  id: string;
  name?: string;
  is_group: boolean;
  created_at: string;
  updated_at: string;
  participants: Array<{
    id: string;
    first_name: string;
    last_name: string;
    profile_picture?: string;
  }>;
  last_message?: {
    id: string;
    content: string;
    message_type: string;
    created_at: string;
    sender_id: string;
  };
  unread_count: number;
}

export interface Message {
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

export const conversationService = {
  getConversations: async (): Promise<Conversation[]> => {
    const response = await api.get<{ conversations: Conversation[] }>(
      '/api/conversations'
    );
    return response.data.conversations;
  },

  createConversation: async (participantIds: string[], name?: string, isGroup = false): Promise<Conversation> => {
    const response = await api.post<{ conversation: Conversation }>(
      '/api/conversations',
      { participantIds, name, isGroup }
    );
    return response.data.conversation;
  },

  getMessages: async (conversationId: string, limit = 50, offset = 0): Promise<Message[]> => {
    const response = await api.get<{ messages: Message[] }>(
      `/api/conversations/${conversationId}/messages`,
      { params: { limit, offset } }
    );
    return response.data.messages;
  },

  markAsRead: async (conversationId: string): Promise<void> => {
    await api.put(`/api/conversations/${conversationId}/read`);
  },
};
