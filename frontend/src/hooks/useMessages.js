'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { conversationApi, messageApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

export function useMessages(conversationId, onMarkedRead) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState(null);
  const [error, setError] = useState('');
  const [typingUsers, setTypingUsers] = useState([]);
  const typingTimers = useRef(new Map());

  const markConversationRead = useCallback(
    async (id) => {
      if (!id) return;
      try {
        if (socket?.connected) {
          socket.emit('message_read', { conversationId: id }, () => {});
        } else {
          await conversationApi.markRead(id);
        }
        onMarkedRead?.(id);
      } catch {
        // ignore transient read errors
      }
    },
    [socket, onMarkedRead]
  );

  useEffect(() => {
    let cancelled = false;
    const timers = typingTimers.current;
    timers.forEach((t) => clearTimeout(t));
    timers.clear();

    if (!conversationId) return;

    Promise.resolve().then(() => {
      if (cancelled) return;
      setTypingUsers([]);
      setLoading(true);
      setError('');
    });

    conversationApi
      .getMessages(conversationId, { limit: 30 })
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages || []);
        setHasMore(Boolean(data.hasMore));
        setNextBefore(data.nextBefore || null);
        if (socket?.connected) {
          socket.emit('join_conversation', { conversationId }, () => {});
        }
        markConversationRead(conversationId);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load messages');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, socket, markConversationRead]);

  const loadMore = useCallback(async () => {
    if (!conversationId || !hasMore || !nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await conversationApi.getMessages(conversationId, { limit: 30, before: nextBefore });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const older = (data.messages || []).filter((m) => !seen.has(m.id));
        return [...older, ...prev];
      });
      setHasMore(Boolean(data.hasMore));
      setNextBefore(data.nextBefore || null);
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, hasMore, nextBefore, loadingMore]);

  useEffect(() => {
    if (!socket || !user) return;

    const onReceiveMessage = (msg) => {
      if (msg.conversation !== conversationId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (msg.sender?.id !== user.id) {
        markConversationRead(conversationId);
      }
      setTypingUsers((prev) => prev.filter((id) => id !== msg.sender?.id));
    };

    const onTyping = ({ conversationId: cid, userId, isTyping }) => {
      if (cid !== conversationId || userId === user.id) return;
      const existing = typingTimers.current.get(userId);
      if (existing) clearTimeout(existing);

      if (isTyping) {
        setTypingUsers((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
        const timer = setTimeout(() => {
          setTypingUsers((prev) => prev.filter((id) => id !== userId));
          typingTimers.current.delete(userId);
        }, 4000);
        typingTimers.current.set(userId, timer);
      } else {
        setTypingUsers((prev) => prev.filter((id) => id !== userId));
        typingTimers.current.delete(userId);
      }
    };

    const onDelivered = ({ conversationId: cid, messageIds = [], userId }) => {
      if (cid !== conversationId) return;
      const set = new Set(messageIds);
      setMessages((prev) =>
        prev.map((m) =>
          set.has(m.id) && !m.deliveredTo?.includes(userId)
            ? { ...m, deliveredTo: [...(m.deliveredTo || []), userId] }
            : m
        )
      );
    };

    const onRead = ({ conversationId: cid, messageIds = [], userId }) => {
      if (cid !== conversationId) return;
      const set = new Set(messageIds);
      setMessages((prev) =>
        prev.map((m) => {
          if (!set.has(m.id)) return m;
          const deliveredTo = m.deliveredTo?.includes(userId) ? m.deliveredTo : [...(m.deliveredTo || []), userId];
          const readBy = m.readBy?.includes(userId) ? m.readBy : [...(m.readBy || []), userId];
          return { ...m, deliveredTo, readBy };
        })
      );
    };

    const onDeleted = ({ conversationId: cid, messageId, scope }) => {
      if (cid !== conversationId) return;
      if (scope === 'everyone') {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, content: '', attachments: [], deletedForEveryone: true } : m))
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      }
    };

    socket.on('receive_message', onReceiveMessage);
    socket.on('typing', onTyping);
    socket.on('message_delivered', onDelivered);
    socket.on('message_read', onRead);
    socket.on('message_deleted', onDeleted);

    return () => {
      socket.off('receive_message', onReceiveMessage);
      socket.off('typing', onTyping);
      socket.off('message_delivered', onDelivered);
      socket.off('message_read', onRead);
      socket.off('message_deleted', onDeleted);
    };
  }, [socket, user, conversationId, markConversationRead]);

  const sendMessage = useCallback(
    async ({ content = '', attachments = [] }) => {
      if (!conversationId) return null;
      if (socket?.connected) {
        return new Promise((resolve, reject) => {
          socket.emit('send_message', { conversationId, content, attachments }, (ack) => {
            if (!ack?.ok) return reject(new Error(ack?.error || 'Failed to send message'));
            setMessages((prev) => (prev.some((m) => m.id === ack.message.id) ? prev : [...prev, ack.message]));
            resolve(ack.message);
          });
        });
      }
      const data = await conversationApi.sendMessage(conversationId, { content, attachments });
      setMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]));
      return data.message;
    },
    [conversationId, socket]
  );

  const emitTyping = useCallback(
    (isTyping) => {
      if (!conversationId || !socket?.connected) return;
      socket.emit(isTyping ? 'typing_start' : 'typing_stop', { conversationId });
    },
    [conversationId, socket]
  );

  const deleteMessage = useCallback(async (messageId, scope = 'me') => {
    await messageApi.delete(messageId, scope);
    if (scope === 'everyone') {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, content: '', attachments: [], deletedForEveryone: true } : m))
      );
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  }, []);

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    error,
    typingUsers,
    loadMore,
    sendMessage,
    emitTyping,
    deleteMessage,
  };
}
