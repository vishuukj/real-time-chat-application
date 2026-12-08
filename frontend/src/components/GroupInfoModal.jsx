'use client';

import { useEffect, useState } from 'react';
import { userApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useDebounce } from '@/hooks/useDebounce';
import Avatar from './Avatar';

export default function GroupInfoModal({
  conversation,
  onClose,
  onRename,
  onAddMembers,
  onRemoveMember,
}) {
  const { user } = useAuth();
  const { onlineUsers } = useSocket();
  const isAdmin = conversation?.groupAdmin === user?.id;

  const [name, setName] = useState(conversation?.groupName || '');
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query, 250);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = debounced.trim();
    if (!q || !isAdmin) return;
    let cancelled = false;
    userApi
      .search(q)
      .then((data) => {
        if (cancelled) return;
        const memberIds = new Set((conversation?.participants || []).map((p) => p.id));
        setResults((data.users || []).filter((u) => !memberIds.has(u.id)));
      })
      .catch(() => !cancelled && setResults([]));
    return () => {
      cancelled = true;
    };
  }, [debounced, isAdmin, conversation]);

  const handleRename = async (e) => {
    e.preventDefault();
    if (!name.trim() || name.trim() === conversation.groupName) return;
    setBusy(true);
    setError('');
    try {
      await onRename(conversation.id, name.trim());
    } catch (err) {
      setError(err.message || 'Failed to rename group');
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async (memberId) => {
    setBusy(true);
    setError('');
    try {
      await onAddMembers(conversation.id, [memberId]);
      setQuery('');
      setResults([]);
    } catch (err) {
      setError(err.message || 'Failed to add member');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (memberId) => {
    setBusy(true);
    setError('');
    try {
      await onRemoveMember(conversation.id, memberId);
      if (memberId === user?.id) onClose();
    } catch (err) {
      setError(err.message || 'Failed to remove member');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Group Info</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        {isAdmin ? (
          <form onSubmit={handleRename} className="mb-5 flex gap-2">
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              Rename
            </button>
          </form>
        ) : (
          <p className="mb-4 text-base font-medium text-slate-100">{conversation?.groupName}</p>
        )}

        {isAdmin && (
          <div className="mb-5">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-slate-400">
              Add Member
            </label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users to add..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
            {results.length > 0 && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 divide-y divide-slate-800/70">
                {results.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleAdd(u.id)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2">
                      <Avatar name={u.name} src={u.avatar} size="sm" />
                      <div>
                        <p className="text-sm text-slate-100">{u.name}</p>
                        <p className="text-xs text-slate-400">@{u.username}</p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-indigo-400">+ Add</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            Members ({conversation?.participants?.length || 0})
          </p>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 divide-y divide-slate-800/70">
            {(conversation?.participants || []).map((m) => (
              <div key={m.id} className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={m.name} src={m.avatar} size="sm" online={onlineUsers.has(m.id)} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {m.name} {m.id === user?.id ? '(You)' : ''}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      @{m.username}
                      {m.id === conversation.groupAdmin ? ' · Admin' : ''}
                    </p>
                  </div>
                </div>
                {(isAdmin && m.id !== user?.id) || m.id === user?.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemove(m.id)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-rose-400 transition hover:bg-rose-500/10"
                  >
                    {m.id === user?.id ? 'Leave' : 'Remove'}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
