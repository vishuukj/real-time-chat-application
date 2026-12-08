const chat = require('../services/chatService');
const { asyncHandler } = require('../middleware/errorHandler');
const { emitToUsers } = require('../services/realtime');

async function respond(res, conv, viewerId, status = 200) {
  res.status(status).json({ conversation: await chat.serializeConversation(conv, viewerId) });
}

exports.create = asyncHandler(async (req, res) => {
  const conv = await chat.createGroup(req.user._id, req.valid.body.groupName, req.valid.body.members);
  emitToUsers(conv.participants, 'conversation_updated', { conversationId: conv._id.toString() });
  await respond(res, conv, req.user._id, 201);
});

exports.rename = asyncHandler(async (req, res) => {
  const conv = await chat.renameGroup(req.params.id, req.user._id, req.valid.body.groupName);
  emitToUsers(conv.participants, 'conversation_updated', { conversationId: conv._id.toString() });
  await respond(res, conv, req.user._id);
});

exports.addMembers = asyncHandler(async (req, res) => {
  const { conv } = await chat.addMembers(req.params.id, req.user._id, req.valid.body.members);
  emitToUsers(conv.participants, 'conversation_updated', { conversationId: conv._id.toString() });
  await respond(res, conv, req.user._id);
});

exports.removeMember = asyncHandler(async (req, res) => {
  const { conv, before } = await chat.removeMember(req.params.id, req.user._id, req.params.userId);
  // everyone previously in the group (including removed user) should refresh
  emitToUsers(before, 'conversation_updated', { conversationId: req.params.id, removed: req.params.userId });
  res.json({ message: 'Member removed', conversation: conv ? await chat.serializeConversation(conv, req.user._id).catch(() => null) : null });
});
