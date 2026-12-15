import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyAllStudents } from '../utils/notificationService.js';
import { registerSseClient } from '../utils/sseHub.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const notifications = await readJson('notifications.json', []);
    if (req.user.role === 'admin') {
      // Admin sees recent broadcast/system notifications summary
      return res.json({
        notifications: notifications.slice(0, 50),
        unreadCount: 0,
      });
    }

    const mine = notifications.filter((n) => n.user_id === req.user.student_id);
    const unreadCount = mine.filter((n) => !n.read).length;
    return res.json({ notifications: mine, unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.get('/stream', requireAuth, (req, res) => {
  const userId = req.user.role === 'admin' ? req.user.admin_id : req.user.student_id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keep-alive\n\n');
    } catch {
      // Ignore closed stream
    }
  }, 25000);

  const unregister = registerSseClient(userId, res);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregister();
  });
});

router.patch('/:notificationId/read', requireRole('student'), async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    let found = null;

    await updateJson('notifications.json', [], (list) =>
      list.map((n) => {
        if (n.notification_id === notificationId && n.user_id === req.user.student_id) {
          found = { ...n, read: true };
          return found;
        }
        return n;
      })
    );

    if (!found) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    return res.json({ notification: found });
  } catch (err) {
    return next(err);
  }
});

router.post('/mark-all-read', requireRole('student'), async (req, res, next) => {
  try {
    await updateJson('notifications.json', [], (list) =>
      list.map((n) =>
        n.user_id === req.user.student_id ? { ...n, read: true } : n
      )
    );
    return res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/broadcast', requireRole('admin'), async (req, res, next) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const message = String(req.body?.message || '').trim().slice(0, 600);
    const type = ['menu', 'announcement', 'info'].includes(req.body?.type)
      ? req.body.type
      : 'info';

    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }

    const sent = await notifyAllStudents({
      title,
      message,
      type,
      link: type === 'menu' ? '/' : '/notifications',
    });

    return res.status(201).json({ count: sent.length });
  } catch (err) {
    return next(err);
  }
});

export default router;
