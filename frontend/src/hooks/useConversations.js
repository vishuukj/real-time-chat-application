'use client';

import { useCallback, useEffect, useState } from 'react';
import { conversationApi, groupApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

export function useConversations(activeConversationId) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) {
      setConversations([]);
      setLoading(false);
      return;
    }
    setError('');
    try {
      const data = await conversationApi.list();
      setConversations(data.conversations || []);
    } catch (err) {
      setError(err.message || 'Failed to load conversations');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    conversationApi
      .list()
      .then((data) => {
        if (active) {
          setConversations(data.conversations || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load conversations');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const clearUnread = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
    );
  }, []);

  const upsertConversation = useCallback((conv) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === conv.id);
      const next = exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev];
      return next.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    });
  }, []);

  useEffect(() => {
    if (!socket || !user) return;

    const onReceiveMessage = (msg) => {
      const isMine = msg.sender?.id === user.id;
      const isActive = msg.conversation === activeConversationId;

      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === msg.conversation);
        if (idx === -1) {
          // New conversation not in list yet; reload from server
          load();
          return prev;
        }
        const target = prev[idx];
        const updated = {
          ...target,
          latestMessage: msg,
          updatedAt: msg.createdAt,
          unreadCount: isMine || isActive ? 0 : (target.unreadCount || 0) + 1,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    };

    const onConversationUpdated = ({ conversationId, removed }) => {
      if (removed && removed === user.id) {
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));
        return;
      }
      load();
    };

    const onMessageDeleted = ({ conversationId, messageId, scope }) => {
      if (scope === 'everyone') {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId && c.latestMessage?.id === messageId
              ? { ...c, latestMessage: { ...c.latestMessage, content: '', attachments: [], deletedForEveryone: true } }
              : c
          )
        );
      }
    };

    socket.on('receive_message', onReceiveMessage);
    socket.on('conversation_updated', onConversationUpdated);
    socket.on('message_deleted', onMessageDeleted);

    return () => {
      socket.off('receive_message', onReceiveMessage);
      socket.off('conversation_updated', onConversationUpdated);
      socket.off('message_deleted', onMessageDeleted);
    };
  }, [socket, user, activeConversationId, load]);

  const startDirect = useCallback(
    async (userId) => {
      const data = await conversationApi.createDirect(userId);
      upsertConversation(data.conversation);
      return data.conversation;
    },
    [upsertConversation]
  );

  const createGroup = useCallback(
    async (payload) => {
      const data = await groupApi.create(payload);
      upsertConversation(data.conversation);
      return data.conversation;
    },
    [upsertConversation]
  );

  const renameGroup = useCallback(
    async (id, groupName) => {
      const data = await groupApi.rename(id, groupName);
      upsertConversation(data.conversation);
      return data.conversation;
    },
    [upsertConversation]
  );

  const addGroupMembers = useCallback(
    async (id, members) => {
      const data = await groupApi.addMembers(id, members);
      upsertConversation(data.conversation);
      return data.conversation;
    },
    [upsertConversation]
  );

  const removeGroupMember = useCallback(
    async (id, memberId) => {
      const data = await groupApi.removeMember(id, memberId);
      if (memberId === user?.id || !data.conversation) {
        setConversations((prev) => prev.filter((c) => c.id !== id));
      } else {
        upsertConversation(data.conversation);
      }
      return data.conversation;
    },
    [user, upsertConversation]
  );

  return {
    conversations,
    loading,
    error,
    reload: load,
    clearUnread,
    startDirect,
    createGroup,
    renameGroup,
    addGroupMembers,
    removeGroupMember,
  };
}
