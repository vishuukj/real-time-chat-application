'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useToast } from '@/context/ToastContext';
import { formatLastSeen, formatTime, getConversationMeta } from '@/lib/format';
import Avatar from './Avatar';

function ReceiptTicks({ msg, conversation, currentUserId }) {
  if (msg.sender?.id !== currentUserId || msg.deletedForEveryone) return null;
  const others = (conversation?.participants || []).filter((p) => p.id !== currentUserId);
  const read = others.some((p) => msg.readBy?.includes(p.id));
  const delivered = others.some((p) => msg.deliveredTo?.includes(p.id));

  if (read) return <span title="Read" className="text-[11px] font-semibold text-sky-400">✓✓</span>;
  if (delivered) return <span title="Delivered" className="text-[11px] text-slate-400">✓✓</span>;
  return <span title="Sent" className="text-[11px] text-slate-500">✓</span>;
}

export default function ChatWindow({
  conversation,
  messages,
  loading,
  loadingMore,
  hasMore,
  error,
  typingUsers,
  onLoadMore,
  onSendMessage,
  onEmitTyping,
  onDeleteMessage,
  onBackMobile,
  onOpenGroupInfo,
}) {
  const { user } = useAuth();
  const { onlineUsers, lastSeenMap } = useSocket();
  const { addToast } = useToast();

  const [text, setText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [menuMessageId, setMenuMessageId] = useState(null);
  const [lightboxUrl, setLightboxUrl] = useState('');

  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const prevLengthRef = useRef(0);

  useEffect(() => {
    // Scroll to bottom when conversation changes or new messages arrive at the end
    if (messages.length > prevLengthRef.current || prevLengthRef.current === 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevLengthRef.current = messages.length;
  }, [messages.length, conversation?.id]);

  if (!conversation) {
    return (
      <div className="hidden flex-1 flex-col items-center justify-center bg-slate-950/60 p-8 text-center md:flex">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 text-indigo-400">
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
            />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-white">Select a conversation</h2>
        <p className="mt-1.5 max-w-xs text-sm text-slate-400">
          Choose an existing chat on the left or search for someone to start messaging in real time.
        </p>
      </div>
    );
  }

  const meta = getConversationMeta(conversation, user?.id);
  const otherOnline = !meta.isGroup && meta.otherUser && onlineUsers.has(meta.otherUser.id);
  const otherLastSeen = meta.otherUser ? lastSeenMap[meta.otherUser.id] || meta.otherUser.lastSeen : null;

  const typingNames = typingUsers
    .map((id) => conversation.participants?.find((p) => p.id === id)?.name?.split(' ')[0] || 'Someone')
    .filter(Boolean);

  const handleTextChange = (e) => {
    setText(e.target.value);
    onEmitTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onEmitTyping(false), 1800);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { attachment } = await uploadApi.uploadImage(file);
      setPendingAttachment(attachment);
    } catch (err) {
      addToast(err.message || 'Image upload failed', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if ((!trimmed && !pendingAttachment) || sending || uploading) return;
    setSending(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    onEmitTyping(false);

    try {
      await onSendMessage({
        content: trimmed,
        attachments: pendingAttachment ? [pendingAttachment] : [],
      });
      setText('');
      setPendingAttachment(null);
    } catch (err) {
      addToast(err.message || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId, scope) => {
    setMenuMessageId(null);
    try {
      await onDeleteMessage(messageId, scope);
      addToast(scope === 'everyone' ? 'Deleted for everyone' : 'Deleted for you', 'info');
    } catch (err) {
      addToast(err.message || 'Could not delete message', 'error');
    }
  };

  return (
    <section className="flex h-full flex-1 flex-col bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950 to-slate-950">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/80 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to conversations"
            className="rounded-xl p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <Avatar name={meta.title} src={meta.avatar} size="md" online={otherOnline} isGroup={meta.isGroup} />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">{meta.title}</h2>
            <p className="truncate text-xs text-slate-400">
              {typingNames.length > 0 ? (
                <span className="text-indigo-400">
                  {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
                </span>
              ) : meta.isGroup ? (
                `${conversation.participants?.length || 0} members`
              ) : otherOnline ? (
                <span className="text-emerald-400">Online</span>
              ) : (
                formatLastSeen(otherLastSeen)
              )}
            </p>
          </div>
        </div>

        {meta.isGroup && (
          <button
            type="button"
            onClick={onOpenGroupInfo}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            Group Info
          </button>
        )}
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" onClick={() => setMenuMessageId(null)}>
        {hasMore && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="rounded-full border border-slate-800 bg-slate-900/90 px-4 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-60"
            >
              {loadingMore ? 'Loading...' : 'Load older messages'}
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3 pt-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={`flex ${i % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
                <div className="h-12 w-52 animate-pulse rounded-2xl bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-sm rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center text-sm text-rose-200">
            {error}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-16 text-center">
            <p className="text-sm font-medium text-slate-300">No messages yet</p>
            <p className="mt-1 text-xs text-slate-500">Say hello to start the conversation.</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.sender?.id === user?.id;
            const menuOpen = menuMessageId === m.id;
            return (
              <div key={m.id} className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                {meta.isGroup && !isMine && m.sender?.name && (
                  <span className="mb-1 ml-1 text-[11px] font-medium text-slate-400">{m.sender.name}</span>
                )}
                <div className={`relative flex items-end gap-1.5 max-w-[82%] sm:max-w-[70%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                      m.deletedForEveryone
                        ? 'border border-slate-800 bg-slate-900/60 italic text-slate-500'
                        : isMine
                        ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white'
                        : 'border border-slate-800/90 bg-slate-900/90 text-slate-100'
                    }`}
                  >
                    {m.deletedForEveryone ? (
                      <span>This message was deleted</span>
                    ) : (
                      <>
                        {m.attachments?.length > 0 && (
                          <div className="mb-1.5 space-y-1.5">
                            {m.attachments.map((att, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setLightboxUrl(att.url)}
                                className="block overflow-hidden rounded-xl border border-white/10"
                              >
                                <img
                                  src={att.url}
                                  alt={att.originalName || 'Attachment'}
                                  className="max-h-64 w-auto rounded-xl object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                        {m.content && <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>}
                      </>
                    )}
                    <div className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${isMine ? 'text-indigo-100/80' : 'text-slate-400'}`}>
                      <span>{formatTime(m.createdAt)}</span>
                      <ReceiptTicks msg={m} conversation={conversation} currentUserId={user?.id} />
                    </div>
                  </div>

                  {/* Message actions trigger */}
                  <button
                    type="button"
                    aria-label="Message options"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuMessageId(menuOpen ? null : m.id);
                    }}
                    className="rounded-lg p-1 text-slate-500 opacity-0 transition hover:bg-slate-800 hover:text-slate-200 group-hover:opacity-100 focus:opacity-100"
                  >
                    ⋮
                  </button>

                  {menuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-full z-20 mt-1 w-44 rounded-xl border border-slate-800 bg-slate-900 p-1 shadow-xl ${
                        isMine ? 'right-0' : 'left-0'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id, 'me')}
                        className="w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800"
                      >
                        Delete for me
                      </button>
                      {isMine && !m.deletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id, 'everyone')}
                          className="w-full rounded-lg px-3 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/10"
                        >
                          Delete for everyone
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Pending attachment preview */}
      {pendingAttachment && (
        <div className="border-t border-slate-800/80 bg-slate-900/70 px-4 py-2.5">
          <div className="inline-flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950 p-2">
            <img src={pendingAttachment.url} alt="Preview" className="h-12 w-12 rounded-lg object-cover" />
            <span className="max-w-[180px] truncate text-xs text-slate-300">
              {pendingAttachment.originalName || 'Image ready'}
            </span>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSend} className="border-t border-slate-800/80 bg-slate-950/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <label
            title="Attach image"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {uploading ? (
              <span className="text-xs">...</span>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={handleFileChange}
            />
          </label>

          <input
            type="text"
            value={text}
            onChange={handleTextChange}
            placeholder="Write a message..."
            maxLength={4000}
            className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />

          <button
            type="submit"
            disabled={(!text.trim() && !pendingAttachment) || sending || uploading}
            aria-label="Send message"
            className="flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-400 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <img src={lightboxUrl} alt="Full size" className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain" />
        </div>
      )}
    </section>
  );
}
