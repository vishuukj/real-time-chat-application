const chat = require('../services/chatService');
const { asyncHandler } = require('../middleware/errorHandler');
const { emitToUsers } = require('../services/realtime');

exports.list = asyncHandler(async (req, res) => {
  res.json({ conversations: await chat.listConversations(req.user._id) });
});

exports.createDirect = asyncHandler(async (req, res) => {
  const { conv, created } = await chat.getOrCreateDirect(req.user._id, req.valid.body.userId);
  const dto = await chat.serializeConversation(conv, req.user._id);
  if (created) emitToUsers(conv.participants, 'conversation_updated', { conversationId: dto.id });
  res.status(created ? 201 : 200).json({ conversation: dto });
});

exports.get = asyncHandler(async (req, res) => {
  const conv = await chat.getConversationForMember(req.params.id, req.user._id);
  res.json({ conversation: await chat.serializeConversation(conv, req.user._id) });
});

exports.messages = asyncHandler(async (req, res) => {
  const { limit, before } = req.valid.query;
  res.json(await chat.listMessages(req.params.id, req.user._id, { limit, before }));
});

exports.send = asyncHandler(async (req, res) => {
  const { message } = await chat.createMessage({
    conversationId: req.params.id,
    senderId: req.user._id,
    content: req.valid.body.content,
    attachments: req.valid.body.attachments,
  });
  res.status(201).json({ message });
});

exports.markRead = asyncHandler(async (req, res) => {
  res.json(await chat.markRead(req.params.id, req.user._id));
});
