import crypto from 'crypto';
import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyAllStudents } from '../utils/notificationService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const announcements = await readJson('announcements.json', []);
    const sorted = [...announcements].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
    return res.json({ announcements: sorted });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const message = String(req.body?.message || '').trim().slice(0, 600);
    const priority = req.body?.priority === 'highlight' ? 'highlight' : 'normal';

    if (!title || !message) {
      return res.status(400).json({ error: 'Announcement title and message are required.' });
    }

    const announcement = {
      announcement_id: `ANN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      title,
      message,
      priority,
      created_by: req.user.name,
      created_at: new Date().toISOString(),
    };

    await updateJson('announcements.json', [], (list) => [announcement, ...list]);

    await notifyAllStudents({
      title: `Announcement: ${title}`,
      message,
      type: 'announcement',
      link: '/',
    });

    return res.status(201).json({ announcement });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:announcementId', requireRole('admin'), async (req, res, next) => {
  try {
    const { announcementId } = req.params;
    let deleted = false;
    await updateJson('announcements.json', [], (list) => {
      const nextList = list.filter((a) => a.announcement_id !== announcementId);
      deleted = nextList.length !== list.length;
      return nextList;
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Announcement not found.' });
    }
    return res.json({ message: 'Announcement deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
