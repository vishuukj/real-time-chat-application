const { z } = require('zod');
const chat = require('../services/chatService');
const { storeImage } = require('../services/storageService');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');

const deleteQuery = z.object({ scope: z.enum(['me', 'everyone']).default('me') });

exports.remove = asyncHandler(async (req, res) => {
  const { scope } = deleteQuery.parse(req.query);
  res.json(await chat.deleteMessage(req.params.id, req.user._id, scope));
});

exports.read = asyncHandler(async (req, res) => {
  res.json(await chat.markMessageRead(req.params.id, req.user._id));
});

exports.upload = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded (field name: file)');
  res.status(201).json({ attachment: await storeImage(req.file) });
});
