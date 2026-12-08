const { z } = require('zod');
const mongoose = require('mongoose');

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v) && /^[a-f\d]{24}$/i.test(v), 'Invalid id');

const register = z.object({
  name: z.string().trim().min(1).max(60),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, '3-30 chars: letters, numbers, underscore'),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});

const login = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

const updateProfile = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/).optional(),
    avatar: z.string().url().max(500).optional().or(z.literal('')),
  })
  .strict();

const searchUsers = z.object({ q: z.string().trim().min(1).max(50) });

const createConversation = z.object({ userId: objectId });

const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.string().datetime().optional(),
});

const sendMessage = z.object({
  content: z.string().trim().max(4000).default(''),
  attachments: z
    .array(z.object({ url: z.string().url().max(500), mimeType: z.string().max(100), size: z.number().int().nonnegative().optional(), originalName: z.string().max(200).optional() }))
    .max(5)
    .default([]),
});

const createGroup = z.object({
  groupName: z.string().trim().min(1).max(80),
  members: z.array(objectId).min(1).max(100),
});

const renameGroup = z.object({ groupName: z.string().trim().min(1).max(80) });
const addMembers = z.object({ members: z.array(objectId).min(1).max(100) });

const socketSend = z.object({
  conversationId: objectId,
  content: z.string().trim().max(4000).default(''),
  attachments: sendMessage.shape.attachments,
  clientId: z.string().max(64).optional(),
});
const socketConv = z.object({ conversationId: objectId });
const socketMsg = z.object({ messageId: objectId });

module.exports = {
  objectId, register, login, updateProfile, searchUsers, createConversation, pagination,
  sendMessage, createGroup, renameGroup, addMembers, socketSend, socketConv, socketMsg,
};
