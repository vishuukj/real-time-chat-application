'use client';

import { useEffect, useState } from 'react';
import { userApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useDebounce } from '@/hooks/useDebounce';
import { formatListTime, getConversationMeta } from '@/lib/format';
import Avatar from './Avatar';

export default function Sidebar({
  conversations,
  loading,
  error,
  onRetry,
  activeId,
  onSelect,
  onStartDirect,
  onOpenGroupModal,
  onOpenProfileModal,
  onLogout,
}) {
  const { user } = useAuth();
  const { onlineUsers, connected } = useSocket();
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query, 250);
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = debounced.trim();
    if (!q) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setSearching(true);
    });
    userApi
      .search(q)
      .then((data) => {
        if (!cancelled) setSearchResults(data.users || []);
      })
      .catch(() => {
        if (!cancelled) setSearchResults([]);
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const handlePickUser = async (targetUser) => {
    setQuery('');
    setSearchResults([]);
    await onStartDirect(targetUser.id);
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800/80 bg-slate-950/90 md:w-80 lg:w-96">
      {/* User header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
        <button
          type="button"
          onClick={onOpenProfileModal}
          className="flex items-center gap-3 rounded-xl p-1 text-left transition hover:bg-slate-900 min-w-0"
        >
          <Avatar name={user?.name} src={user?.avatar} size="md" online={connected} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">
              @{user?.username} · {connected ? 'Connected' : 'Reconnecting...'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenGroupModal}
            title="New Group"
            aria-label="New Group"
            className="rounded-xl p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="px-4 py-3">
        <div className="relative">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people by name or @username..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Search results or conversation list */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {query.trim() ? (
          <div className="space-y-1">
            <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              People
            </p>
            {searching ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">Searching...</p>
            ) : searchResults.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-500">No users found for &ldquo;{query.trim()}&rdquo;</p>
            ) : (
              searchResults.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handlePickUser(u)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-900"
                >
                  <Avatar name={u.name} src={u.avatar} size="md" online={onlineUsers.has(u.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{u.name}</p>
                    <p className="truncate text-xs text-slate-400">@{u.username}</p>
                  </div>
                  <span className="text-xs font-medium text-indigo-400">Message</span>
                </button>
              ))
            )}
          </div>
        ) : loading ? (
          <div className="space-y-2 px-2 pt-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl p-2.5 animate-pulse">
                <div className="h-10 w-10 rounded-full bg-slate-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-800" />
                  <div className="h-3 w-1/2 rounded bg-slate-900" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="m-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center">
            <p className="text-xs text-rose-200">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 rounded-lg bg-rose-500/20 px-3 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-300">No conversations yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Search for a user above or click + to start a group chat.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {conversations.map((c) => {
              const meta = getConversationMeta(c, user?.id);
              const isSelected = c.id === activeId;
              const isOnline = !meta.isGroup && meta.otherUser && onlineUsers.has(meta.otherUser.id);
              const last = c.latestMessage;
              let preview = 'No messages yet';
              if (last) {
                if (last.deletedForEveryone) {
                  preview = 'Message deleted';
                } else if (last.messageType === 'image' && !last.content) {
                  preview = '📷 Photo';
                } else {
                  preview = last.content;
                }
                if (c.isGroup && last.sender?.name && !last.deletedForEveryone) {
                  preview = `${last.sender.id === user?.id ? 'You' : last.sender.name.split(' ')[0]}: ${preview}`;
                }
              }

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'bg-indigo-600/20 ring-1 ring-indigo-500/40'
                      : 'hover:bg-slate-900/80'
                  }`}
                >
                  <Avatar name={meta.title} src={meta.avatar} size="md" online={isOnline} isGroup={meta.isGroup} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-white">{meta.title}</p>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {formatListTime(last?.createdAt || c.updatedAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-slate-400">{preview}</p>
                      {c.unreadCount > 0 && (
                        <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500 px-1.5 text-[11px] font-semibold text-white">
                          {c.unreadCount > 99 ? '99+' : c.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
