import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  getMessages,
  markMessagesRead,
  getUnreadCount,
} from '../controllers/chat.controller.js';

const router = Router();

// All chat endpoints require authentication.
router.use(protect);

// Retrieve conversation history.
router.get(
  '/:bookingId/messages',
  getMessages,
);

// Mark received messages as read.
router.patch(
  '/:bookingId/read',
  markMessagesRead,
);

// Retrieve conversation unread count.
router.get(
  '/:bookingId/unread',
  getUnreadCount,
);

export default router;
