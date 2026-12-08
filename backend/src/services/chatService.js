const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { ApiError } = require('../middleware/errorHandler');
const storage = require('./storageService');
const { emitToUsers, presence } = require('./realtime');

const USER_FIELDS = 'name username avatar lastSeen';
const oid = (v) => new mongoose.Types.ObjectId(v.toString());
const sid = (v) => (v && v._id ? v._id : v).toString();

// ---------- serializers ----------
function serializeMessage(m) {
  const deleted = m.deletedForEveryone;
  return {
    id: m._id.toString(),
    conversation: sid(m.conversation),
    sender: m.sender && m.sender.username !== undefined
      ? { id: sid(m.sender), name: m.sender.name, username: m.sender.username, avatar: m.sender.avatar }
      : { id: sid(m.sender) },
    content: deleted ? '' : m.content,
    messageType: m.messageType,
    attachments: deleted ? [] : (m.attachments || []).map((a) => ({ url: a.url, mimeType: a.mimeType, size: a.size, originalName: a.originalName })),
    deliveredTo: (m.deliveredTo || []).map(sid),
    readBy: (m.readBy || []).map(sid),
    deletedForEveryone: !!deleted,
    createdAt: m.createdAt,
  };
}

function serializeUser(u) {
  return { id: sid(u), name: u.name, username: u.username, avatar: u.avatar, lastSeen: u.lastSeen };
}

// ---------- authorization ----------
async function getConversationForMember(conversationId, userId) {
  if (!mongoose.isValidObjectId(conversationId)) throw new ApiError(400, 'Invalid conversation id');
  const conv = await Conversation.findById(conversationId);
  if (!conv) throw new ApiError(404, 'Conversation not found');
  if (!conv.participants.some((p) => p.toString() === userId.toString())) {
    throw new ApiError(403, 'You are not a member of this conversation');
  }
  return conv;
}

// ---------- conversations ----------
async function unreadCount(conversationId, userId) {
  return Message.countDocuments({
    conversation: conversationId,
    sender: { $ne: userId },
    readBy: { $ne: userId },
    deletedFor: { $ne: userId },
    deletedForEveryone: false,
  });
}

async function serializeConversation(conv, viewerId) {
  await conv.populate('participants', USER_FIELDS);
  const last = await Message.findOne({ conversation: conv._id, deletedFor: { $ne: viewerId } })
    .sort({ createdAt: -1 })
    .populate('sender', 'name username avatar');
  return {
    id: conv._id.toString(),
    isGroup: conv.isGroup,
    groupName: conv.groupName,
    groupAdmin: conv.groupAdmin ? conv.groupAdmin.toString() : null,
    participants: conv.participants.map(serializeUser),
    latestMessage: last ? serializeMessage(last) : null,
    unreadCount: await unreadCount(conv._id, viewerId),
    updatedAt: conv.updatedAt,
    createdAt: conv.createdAt,
  };
}

async function listConversations(userId) {
  const convs = await Conversation.find({ participants: userId }).sort({ updatedAt: -1 }).limit(200);
  return Promise.all(convs.map((c) => serializeConversation(c, userId)));
}

async function getOrCreateDirect(userId, otherId) {
  if (userId.toString() === otherId.toString()) throw new ApiError(400, 'Cannot start a conversation with yourself');
  const other = await User.findById(otherId);
  if (!other) throw new ApiError(404, 'User not found');
  const directKey = [userId.toString(), otherId.toString()].sort().join('_');
  let conv = await Conversation.findOne({ directKey });
  let created = false;
  if (!conv) {
    try {
      conv = await Conversation.create({ participants: [userId, otherId], isGroup: false, directKey });
      created = true;
    } catch (e) {
      if (e.code !== 11000) throw e;
      conv = await Conversation.findOne({ directKey });
    }
  }
  return { conv, created };
}

// ---------- messages ----------
async function createMessage({ conversationId, senderId, content = '', attachments = [] }) {
  const conv = await getConversationForMember(conversationId, senderId);
  const text = (content || '').trim();
  if (!text && attachments.length === 0) throw new ApiError(400, 'Message cannot be empty');
  for (const a of attachments) {
    if (!storage.isTrustedUrl(a.url)) throw new ApiError(400, 'Attachment URL not allowed');
  }
  const msg = await Message.create({
    conversation: conv._id,
    sender: senderId,
    content: text,
    messageType: attachments.length ? 'image' : 'text',
    attachments,
    deliveredTo: [],
    readBy: [],
  });
  conv.latestMessage = msg._id;
  conv.updatedAt = new Date();
  await conv.save();

  // Deliver instantly to recipients who are currently online.
  const recipients = conv.participants.filter((p) => p.toString() !== senderId.toString());
  const onlineRecipients = presence.filterOnline(recipients.map(String));
  if (onlineRecipients.length) {
    msg.deliveredTo = onlineRecipients.map(oid);
    await msg.save();
  }
  await msg.populate('sender', 'name username avatar');
  const dto = serializeMessage(msg);
  emitToUsers(conv.participants, 'receive_message', dto);
  return { message: dto, conversation: conv, onlineRecipients };
}

async function listMessages(conversationId, userId, { limit = 30, before } = {}) {
  await getConversationForMember(conversationId, userId);
  const filter = { conversation: conversationId, deletedFor: { $ne: userId } };
  if (before) filter.createdAt = { $lt: new Date(before) };
  const docs = await Message.find(filter).sort({ createdAt: -1 }).limit(limit + 1).populate('sender', 'name username avatar');
  const hasMore = docs.length > limit;
  const page = docs.slice(0, limit).reverse();
  return {
    messages: page.map(serializeMessage),
    hasMore,
    nextBefore: hasMore && page.length ? page[0].createdAt.toISOString() : null,
  };
}

async function markRead(conversationId, userId) {
  const conv = await getConversationForMember(conversationId, userId);
  const filter = { conversation: conv._id, sender: { $ne: userId }, readBy: { $ne: userId } };
  const ids = (await Message.find(filter).select('_id').lean()).map((m) => m._id);
  if (ids.length) {
    await Message.updateMany({ _id: { $in: ids } }, { $addToSet: { readBy: userId, deliveredTo: userId } });
    emitToUsers(conv.participants, 'message_read', {
      conversationId: conv._id.toString(),
      messageIds: ids.map(String),
      userId: userId.toString(),
    }, userId);
  }
  return { conversationId: conv._id.toString(), messageIds: ids.map(String) };
}

async function markMessageRead(messageId, userId) {
  if (!mongoose.isValidObjectId(messageId)) throw new ApiError(400, 'Invalid message id');
  const msg = await Message.findById(messageId);
  if (!msg) throw new ApiError(404, 'Message not found');
  const conv = await getConversationForMember(msg.conversation, userId);
  if (msg.sender.toString() !== userId.toString()) {
    await Message.updateOne({ _id: msg._id }, { $addToSet: { readBy: userId, deliveredTo: userId } });
    emitToUsers(conv.participants, 'message_read', {
      conversationId: conv._id.toString(), messageIds: [msg._id.toString()], userId: userId.toString(),
    }, userId);
  }
  return { conversationId: conv._id.toString(), messageIds: [msg._id.toString()] };
}

// Mark one message delivered for the calling user (socket client ack).
async function markDelivered(messageId, userId) {
  if (!mongoose.isValidObjectId(messageId)) throw new ApiError(400, 'Invalid message id');
  const msg = await Message.findById(messageId);
  if (!msg) throw new ApiError(404, 'Message not found');
  const conv = await getConversationForMember(msg.conversation, userId);
  if (msg.sender.toString() === userId.toString()) return null;
  await Message.updateOne({ _id: msg._id }, { $addToSet: { deliveredTo: userId } });
  const payload = { conversationId: conv._id.toString(), messageIds: [msg._id.toString()], userId: userId.toString() };
  emitToUsers([msg.sender], 'message_delivered', payload);
  return payload;
}

// On connect: everything addressed to this user that was pending becomes delivered.
async function markAllDelivered(userId) {
  const convs = await Conversation.find({ participants: userId }).select('_id').lean();
  for (const c of convs) {
    const pending = await Message.find({ conversation: c._id, sender: { $ne: userId }, deliveredTo: { $ne: userId } })
      .select('_id sender').lean();
    if (!pending.length) continue;
    await Message.updateMany({ _id: { $in: pending.map((m) => m._id) } }, { $addToSet: { deliveredTo: userId } });
    const bySender = new Map();
    pending.forEach((m) => bySender.set(m.sender.toString(), [...(bySender.get(m.sender.toString()) || []), m._id.toString()]));
    for (const [sender, messageIds] of bySender) {
      emitToUsers([sender], 'message_delivered', { conversationId: c._id.toString(), messageIds, userId: userId.toString() });
    }
  }
}

async function deleteMessage(messageId, userId, scope) {
  if (!mongoose.isValidObjectId(messageId)) throw new ApiError(400, 'Invalid message id');
  const msg = await Message.findById(messageId);
  if (!msg) throw new ApiError(404, 'Message not found');
  const conv = await getConversationForMember(msg.conversation, userId);
  if (scope === 'everyone') {
    if (msg.sender.toString() !== userId.toString()) throw new ApiError(403, 'Only the sender can delete a message for everyone');
    msg.deletedForEveryone = true;
    msg.content = '';
    msg.attachments = [];
    await msg.save();
    emitToUsers(conv.participants, 'message_deleted', { conversationId: conv._id.toString(), messageId: msg._id.toString(), scope: 'everyone' });
  } else {
    await Message.updateOne({ _id: msg._id }, { $addToSet: { deletedFor: userId } });
    emitToUsers([userId], 'message_deleted', { conversationId: conv._id.toString(), messageId: msg._id.toString(), scope: 'me' });
  }
  return { id: msg._id.toString(), scope };
}

// ---------- groups ----------
async function validateMembers(ids, exclude = []) {
  const unique = [...new Set(ids.map(String))].filter((i) => !exclude.includes(i));
  const found = await User.find({ _id: { $in: unique } }).select('_id').lean();
  if (found.length !== unique.length) throw new ApiError(400, 'One or more members do not exist');
  return unique;
}

async function createGroup(adminId, groupName, members) {
  const ids = await validateMembers(members, [adminId.toString()]);
  if (!ids.length) throw new ApiError(400, 'A group needs at least one other member');
  const conv = await Conversation.create({ participants: [adminId, ...ids], isGroup: true, groupName, groupAdmin: adminId });
  return conv;
}

async function getGroupAsAdmin(groupId, userId) {
  const conv = await getConversationForMember(groupId, userId);
  if (!conv.isGroup) throw new ApiError(400, 'Not a group conversation');
  if (conv.groupAdmin.toString() !== userId.toString()) throw new ApiError(403, 'Only the group admin can do this');
  return conv;
}

async function renameGroup(groupId, userId, groupName) {
  const conv = await getGroupAsAdmin(groupId, userId);
  conv.groupName = groupName;
  await conv.save();
  return conv;
}

async function addMembers(groupId, userId, members) {
  const conv = await getGroupAsAdmin(groupId, userId);
  const ids = await validateMembers(members, conv.participants.map(String));
  conv.participants.push(...ids.map(oid));
  await conv.save();
  return { conv, added: ids };
}

async function removeMember(groupId, userId, targetId) {
  const conv = await getConversationForMember(groupId, userId);
  if (!conv.isGroup) throw new ApiError(400, 'Not a group conversation');
  const isSelf = userId.toString() === targetId.toString();
  if (!isSelf && conv.groupAdmin.toString() !== userId.toString()) throw new ApiError(403, 'Only the group admin can remove members');
  if (!conv.participants.some((p) => p.toString() === targetId.toString())) throw new ApiError(404, 'User is not a member');
  const before = [...conv.participants];
  conv.participants = conv.participants.filter((p) => p.toString() !== targetId.toString());
  if (conv.participants.length === 0) {
    await Message.deleteMany({ conversation: conv._id });
    await conv.deleteOne();
    return { conv: null, before };
  }
  if (conv.groupAdmin.toString() === targetId.toString()) conv.groupAdmin = conv.participants[0];
  await conv.save();
  return { conv, before };
}

module.exports = {
  getConversationForMember, serializeConversation, serializeMessage, listConversations, getOrCreateDirect,
  createMessage, listMessages, markRead, markMessageRead, markDelivered, markAllDelivered, deleteMessage,
  createGroup, renameGroup, addMembers, removeMember,
};
