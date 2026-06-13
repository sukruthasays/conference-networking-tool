import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { conversationService } from '../services/conversation';
import type { Conversation, Message } from '../services/conversation';
import { userService } from '../services/user';
import type { EventContact } from '../services/user';
import './Messages.css';

type ChatMode = 'direct' | 'group';

const NewChatModal: React.FC<{
  onClose: () => void;
  onStart: (participantIds: string[], name?: string, isGroup?: boolean) => void;
}> = ({ onClose, onStart }) => {
  const [mode, setMode] = useState<ChatMode>('direct');
  const [contacts, setContacts] = useState<EventContact[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [groupName, setGroupName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    userService.getEventContacts()
      .then(setContacts)
      .catch(() => setError('Failed to load event contacts'))
      .finally(() => setLoading(false));
  }, []);

  const toggle = (id: string) => {
    if (mode === 'direct') {
      setSelected(new Set([id]));
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
      });
    }
  };

  const handleStart = () => {
    if (selected.size === 0) return;
    if (mode === 'group' && !groupName.trim()) {
      setError('Please enter a group name');
      return;
    }
    onStart(Array.from(selected), mode === 'group' ? groupName.trim() : undefined, mode === 'group');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="new-chat-modal" onClick={(e) => e.stopPropagation()}>
        <div className="new-chat-header">
          <h3>New Chat</h3>
          <button className="close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="chat-mode-tabs">
          <button
            className={`mode-tab ${mode === 'direct' ? 'active' : ''}`}
            onClick={() => { setMode('direct'); setSelected(new Set()); }}
          >
            Direct Message
          </button>
          <button
            className={`mode-tab ${mode === 'group' ? 'active' : ''}`}
            onClick={() => { setMode('group'); setSelected(new Set()); }}
          >
            Group Chat
          </button>
        </div>

        {mode === 'group' && (
          <div className="group-name-input">
            <input
              type="text"
              placeholder="Group name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>
        )}

        {error && <div className="modal-error">{error}</div>}

        <div className="contacts-list">
          {loading ? (
            <p className="contacts-hint">Loading contacts...</p>
          ) : contacts.length === 0 ? (
            <div className="contacts-empty">
              <p>No contacts found.</p>
              <p className="contacts-hint">RSVP to events to connect with other attendees.</p>
            </div>
          ) : (
            <>
              <p className="contacts-hint">
                {mode === 'direct' ? 'Select someone to chat with' : 'Select people to add to your group'}
              </p>
              {contacts.map((contact) => (
                <div
                  key={contact.id}
                  className={`contact-row ${selected.has(contact.id) ? 'selected' : ''}`}
                  onClick={() => toggle(contact.id)}
                >
                  <div className="contact-avatar-wrap">
                    {contact.profile_picture ? (
                      <img src={contact.profile_picture} alt="" className="contact-avatar" />
                    ) : (
                      <div className="contact-avatar-placeholder">
                        {contact.first_name[0]}
                      </div>
                    )}
                    {contact.is_online && <span className="contact-online-dot" />}
                  </div>
                  <div className="contact-info">
                    <span className="contact-name">{contact.first_name} {contact.last_name}</span>
                    {contact.company && <span className="contact-sub">{contact.company}</span>}
                  </div>
                  {contact.is_online && <span className="online-label">Online</span>}
                  {selected.has(contact.id) && <span className="check-mark">✓</span>}
                </div>
              ))}
            </>
          )}
        </div>

        <div className="new-chat-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-start-chat"
            onClick={handleStart}
            disabled={selected.size === 0}
          >
            {mode === 'direct' ? 'Start Chat' : `Create Group (${selected.size})`}
          </button>
        </div>
      </div>
    </div>
  );
};

const Messages: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    connected,
    onlineUsers,
    sendMessage,
    joinConversation,
    startTyping,
    stopTyping,
    markAsRead,
    onNewMessage,
    onUserTyping,
    onUserStoppedTyping,
  } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const [showNewChat, setShowNewChat] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!connected) return;

    onNewMessage((message: Message) => {
      if (activeConversation && message.conversation_id === activeConversation.id) {
        setMessages((prev) => [...prev, message]);
        markAsRead(activeConversation.id);
      }
      loadConversations();
    });

    onUserTyping((data) => {
      if (activeConversation && data.conversationId === activeConversation.id) {
        setTypingUsers((prev) => new Set(prev).add(data.userId));
      }
    });

    onUserStoppedTyping((data) => {
      setTypingUsers((prev) => {
        const newSet = new Set(prev);
        newSet.delete(data.userId);
        return newSet;
      });
    });
  }, [connected, activeConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const convs = await conversationService.getConversations();
      setConversations(convs);
    } catch (error) {
      console.error('Failed to load conversations:', error);
    } finally {
      setLoading(false);
    }
  };

  const selectConversation = async (conversation: Conversation) => {
    setActiveConversation(conversation);
    joinConversation(conversation.id);

    try {
      const msgs = await conversationService.getMessages(conversation.id);
      setMessages(msgs);
      markAsRead(conversation.id);
      await conversationService.markAsRead(conversation.id);
      loadConversations();
    } catch (error) {
      console.error('Failed to load messages:', error);
    }
  };

  const handleStartChat = async (participantIds: string[], name?: string, isGroup = false) => {
    try {
      const conversation = await conversationService.createConversation(participantIds, name, isGroup);
      setShowNewChat(false);
      await loadConversations();
      selectConversation(conversation);
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }
  };

  const handleSendMessage = () => {
    if (!messageInput.trim() || !activeConversation || sendingMessage) return;

    setSendingMessage(true);
    sendMessage(activeConversation.id, messageInput);
    setMessageInput('');
    setSendingMessage(false);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      stopTyping(activeConversation.id);
    }
  };

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessageInput(e.target.value);

    if (!activeConversation) return;

    startTyping(activeConversation.id);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      stopTyping(activeConversation.id);
    }, 2000);
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getConversationName = (conversation: Conversation) => {
    if (conversation.is_group && conversation.name) {
      return conversation.name;
    }
    if (conversation.participants && conversation.participants.length > 0) {
      const participant = conversation.participants[0];
      return `${participant.first_name} ${participant.last_name}`;
    }
    return 'Unknown';
  };

  const isUserOnline = (userId: string) => onlineUsers.includes(userId);

  return (
    <div className="messages-page">
      <header className="messages-header">
        <h1>Messages</h1>
        <div className="header-info">
          <span className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
            {connected ? '● Connected' : '○ Disconnected'}
          </span>
          <button onClick={() => navigate('/dashboard')} className="btn-secondary">
            ← Back
          </button>
        </div>
      </header>

      <div className="messages-container">
        <div className="conversations-sidebar">
          <div className="sidebar-header">
            <h2>Chats</h2>
            <button className="btn-new-chat" onClick={() => setShowNewChat(true)}>
              + New
            </button>
          </div>

          {loading ? (
            <div className="loading">Loading conversations...</div>
          ) : conversations.length === 0 ? (
            <div className="empty-state">
              <p>No conversations yet</p>
              <p className="hint">Start a chat with event attendees!</p>
            </div>
          ) : (
            <div className="conversations-list">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`conversation-item ${activeConversation?.id === conv.id ? 'active' : ''}`}
                  onClick={() => selectConversation(conv)}
                >
                  <div className="conversation-avatar">
                    {conv.participants?.[0]?.profile_picture ? (
                      <img
                        src={conv.participants[0].profile_picture}
                        alt={getConversationName(conv)}
                      />
                    ) : (
                      <div className="avatar-placeholder">
                        {getConversationName(conv)[0]}
                      </div>
                    )}
                    {!conv.is_group &&
                      conv.participants?.[0] &&
                      isUserOnline(conv.participants[0].id) && (
                        <span className="online-indicator" />
                      )}
                  </div>

                  <div className="conversation-info">
                    <div className="conversation-header-row">
                      <h3>{getConversationName(conv)}</h3>
                      {conv.last_message && (
                        <span className="message-time">
                          {formatTime(conv.last_message.created_at)}
                        </span>
                      )}
                    </div>
                    <div className="conversation-preview-row">
                      {conv.last_message ? (
                        <p className="last-message">
                          {conv.last_message.sender_id === user?.id && 'You: '}
                          {conv.last_message.content}
                        </p>
                      ) : (
                        <p className="no-messages">No messages yet</p>
                      )}
                      {conv.unread_count > 0 && (
                        <span className="unread-badge">{conv.unread_count}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="chat-window">
          {!activeConversation ? (
            <div className="no-conversation-selected">
              <h2>Select a conversation</h2>
              <p>Choose a conversation or start a new one</p>
              <button className="btn-start-chat-empty" onClick={() => setShowNewChat(true)}>
                + New Chat
              </button>
            </div>
          ) : (
            <>
              <div className="chat-header">
                <div className="chat-header-info">
                  <h2>{getConversationName(activeConversation)}</h2>
                  {!activeConversation.is_group &&
                    activeConversation.participants?.[0] &&
                    (isUserOnline(activeConversation.participants[0].id) ? (
                      <span className="status-text">● Online</span>
                    ) : (
                      <span className="status-text offline">○ Offline</span>
                    ))}
                  {activeConversation.is_group && (
                    <span className="status-text group-label">
                      {activeConversation.participants.length + 1} members
                    </span>
                  )}
                </div>
              </div>

              <div className="messages-list">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`message ${
                      message.sender_id === user?.id ? 'own-message' : 'other-message'
                    }`}
                  >
                    {message.sender_id !== user?.id && (
                      <div className="message-avatar">
                        {message.sender.profile_picture ? (
                          <img src={message.sender.profile_picture} alt="" />
                        ) : (
                          <div className="avatar-placeholder-small">
                            {message.sender.first_name[0]}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="message-content">
                      {message.sender_id !== user?.id && (
                        <span className="message-sender">
                          {message.sender.first_name}
                        </span>
                      )}
                      <div className="message-bubble">{message.content}</div>
                      <span className="message-time">{formatTime(message.created_at)}</span>
                    </div>
                  </div>
                ))}

                {typingUsers.size > 0 && (
                  <div className="typing-indicator">
                    <span>typing...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <div className="message-input-container">
                <input
                  type="text"
                  value={messageInput}
                  onChange={handleTyping}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Type a message..."
                  disabled={!connected}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!messageInput.trim() || !connected || sendingMessage}
                  className="btn-send"
                >
                  Send
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onStart={handleStartChat}
        />
      )}
    </div>
  );
};

export default Messages;
