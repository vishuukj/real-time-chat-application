'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConversations } from '@/hooks/useConversations';
import { useMessages } from '@/hooks/useMessages';
import Sidebar from './Sidebar';
import ChatWindow from './ChatWindow';
import ProfileModal from './ProfileModal';
import GroupModal from './GroupModal';
import GroupInfoModal from './GroupInfoModal';

export default function ChatShell() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const { addToast } = useToast();

  const [activeId, setActiveId] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showGroupCreate, setShowGroupCreate] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);

  const {
    conversations,
    loading: convsLoading,
    error: convsError,
    reload: reloadConvs,
    clearUnread,
    startDirect,
    createGroup,
    renameGroup,
    addGroupMembers,
    removeGroupMember,
  } = useConversations(activeId);

  const handleMarkedRead = useCallback(
    (cid) => {
      clearUnread(cid);
    },
    [clearUnread]
  );

  const {
    messages,
    loading: msgsLoading,
    loadingMore,
    hasMore,
    error: msgsError,
    typingUsers,
    loadMore,
    sendMessage,
    emitTyping,
    deleteMessage,
  } = useMessages(activeId, handleMarkedRead);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const activeConversation = conversations.find((c) => c.id === activeId) || null;

  if (authLoading || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-sm">Loading workspace...</p>
        </div>
      </div>
    );
  }

  const handleStartDirect = async (userId) => {
    try {
      const conv = await startDirect(userId);
      setActiveId(conv.id);
    } catch (err) {
      addToast(err.message || 'Could not start conversation', 'error');
    }
  };

  const handleCreateGroup = async (payload) => {
    const conv = await createGroup(payload);
    setActiveId(conv.id);
    addToast(`Group "${conv.groupName}" created`, 'success');
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <main className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <div className={`${activeId ? 'hidden md:flex' : 'flex'} h-full w-full md:w-auto`}>
        <Sidebar
          conversations={conversations}
          loading={convsLoading}
          error={convsError}
          onRetry={reloadConvs}
          activeId={activeId}
          onSelect={(id) => setActiveId(id)}
          onStartDirect={handleStartDirect}
          onOpenGroupModal={() => setShowGroupCreate(true)}
          onOpenProfileModal={() => setShowProfile(true)}
          onLogout={handleLogout}
        />
      </div>

      <div className={`${activeId ? 'flex' : 'hidden md:flex'} h-full flex-1 min-w-0`}>
        <ChatWindow
          key={activeConversation?.id || 'empty'}
          conversation={activeConversation}
          messages={messages}
          loading={msgsLoading}
          loadingMore={loadingMore}
          hasMore={hasMore}
          error={msgsError}
          typingUsers={typingUsers}
          onLoadMore={loadMore}
          onSendMessage={sendMessage}
          onEmitTyping={emitTyping}
          onDeleteMessage={deleteMessage}
          onBackMobile={() => setActiveId(null)}
          onOpenGroupInfo={() => setShowGroupInfo(true)}
        />
      </div>

      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}
      {showGroupCreate && (
        <GroupModal onClose={() => setShowGroupCreate(false)} onCreate={handleCreateGroup} />
      )}
      {showGroupInfo && activeConversation?.isGroup && (
        <GroupInfoModal
          conversation={activeConversation}
          onClose={() => setShowGroupInfo(false)}
          onRename={renameGroup}
          onAddMembers={addGroupMembers}
          onRemoveMember={removeGroupMember}
        />
      )}
    </main>
  );
}
