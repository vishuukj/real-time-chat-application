const express = require('express');
const multer = require('multer');
const env = require('../config/env');
const { requireAuth, validate } = require('../middleware/auth');
const s = require('../middleware/schemas');
const users = require('../controllers/userController');
const convs = require('../controllers/conversationController');
const msgs = require('../controllers/messageController');
const groups = require('../controllers/groupController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)),
});

const userRouter = express.Router();
userRouter.use(requireAuth);
userRouter.get('/search', validate(s.searchUsers, 'query'), users.search);
userRouter.get('/profile', users.getProfile);
userRouter.patch('/profile', validate(s.updateProfile), users.updateProfile);

const convRouter = express.Router();
convRouter.use(requireAuth);
convRouter.get('/', convs.list);
convRouter.post('/', validate(s.createConversation), convs.createDirect);
convRouter.get('/:id', convs.get);
convRouter.get('/:id/messages', validate(s.pagination, 'query'), convs.messages);
convRouter.post('/:id/messages', validate(s.sendMessage), convs.send);
convRouter.post('/:id/read', convs.markRead);

const msgRouter = express.Router();
msgRouter.use(requireAuth);
msgRouter.delete('/:id', msgs.remove);
msgRouter.post('/:id/read', msgs.read);

const groupRouter = express.Router();
groupRouter.use(requireAuth);
groupRouter.post('/', validate(s.createGroup), groups.create);
groupRouter.patch('/:id', validate(s.renameGroup), groups.rename);
groupRouter.post('/:id/members', validate(s.addMembers), groups.addMembers);
groupRouter.delete('/:id/members/:userId', groups.removeMember);

const uploadRouter = express.Router();
uploadRouter.use(requireAuth);
uploadRouter.post('/', upload.single('file'), msgs.upload);

module.exports = { userRouter, convRouter, msgRouter, groupRouter, uploadRouter };
