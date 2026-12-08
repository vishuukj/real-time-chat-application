'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSocket, resetSocket } from '@/lib/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(() => new Set());
  const [lastSeenMap, setLastSeenMap] = useState(() => ({}));

  useEffect(() => {
    if (!user) {
      resetSocket();
      return;
    }

    const s = getSocket();

    const onConnect = () => {
      setSocket(s);
      setConnected(true);
    };
    const onDisconnect = () => setConnected(false);
    const onPresenceList = ({ userIds = [] }) => {
      setOnlineUsers(new Set(userIds));
    };
    const onUserOnline = ({ userId }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.add(userId);
        return next;
      });
    };
    const onUserOffline = ({ userId, lastSeen }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
      if (lastSeen) {
        setLastSeenMap((prev) => ({ ...prev, [userId]: lastSeen }));
      }
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('presence_list', onPresenceList);
    s.on('user_online', onUserOnline);
    s.on('user_offline', onUserOffline);

    if (!s.connected) {
      s.connect();
    }

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('presence_list', onPresenceList);
      s.off('user_online', onUserOnline);
      s.off('user_offline', onUserOffline);
    };
  }, [user]);

  const activeSocket = user ? socket : null;
  const isConnected = Boolean(user && connected);
  const activeOnlineUsers = user ? onlineUsers : new Set();

  return (
    <SocketContext.Provider value={{ socket: activeSocket, connected: isConnected, onlineUsers: activeOnlineUsers, lastSeenMap }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
