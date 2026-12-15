import crypto from 'crypto';
import express from 'express';
import { MEAL_TYPES, REQUEST_STATUSES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyStudent } from '../utils/notificationService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const requests = await readJson('meal_requests.json', []);
    const sorted = [...requests].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    if (req.user.role === 'admin') {
      return res.json({ requests: sorted });
    }

    return res.json({
      requests: sorted.filter((r) => r.student_id === req.user.student_id),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireRole('student'), async (req, res, next) => {
  try {
    const meal = String(req.body?.meal || '').trim();
    const date = String(req.body?.date || '').trim();
    const expectedArrivalTime = String(req.body?.expected_arrival_time || '').trim();
    const message = String(req.body?.message || '').trim().slice(0, 500);

    if (!MEAL_TYPES.includes(meal)) {
      return res.status(400).json({ error: 'Please select a valid meal.' });
    }
    if (!date || !expectedArrivalTime) {
      return res.status(400).json({ error: 'Date and expected arrival time are required.' });
    }

    const now = new Date().toISOString();
    const newRequest = {
      request_id: `REQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      student_id: req.user.student_id,
      student_name: req.user.name,
      college_id: req.user.college_id,
      room_number: req.user.room_number,
      meal,
      date,
      expected_arrival_time: expectedArrivalTime,
      message,
      status: 'Pending',
      admin_note: '',
      created_at: now,
      updated_at: now,
    };

    await updateJson('meal_requests.json', [], (list) => [newRequest, ...list]);
    return res.status(201).json({ request: newRequest });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:requestId', requireRole('admin'), async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const status = String(req.body?.status || '').trim();
    const adminNote =
      typeof req.body?.admin_note === 'string' ? req.body.admin_note.trim().slice(0, 400) : null;

    if (!REQUEST_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid request status.' });
    }

    let updatedRequest = null;
    await updateJson('meal_requests.json', [], (list) => {
      const idx = list.findIndex((r) => r.request_id === requestId);
      if (idx === -1) return list;
      updatedRequest = {
        ...list[idx],
        status,
        admin_note: adminNote !== null ? adminNote : list[idx].admin_note,
        updated_at: new Date().toISOString(),
      };
      list[idx] = updatedRequest;
      return list;
    });

    if (!updatedRequest) {
      return res.status(404).json({ error: 'Meal request not found.' });
    }

    if (status === 'Approved' || status === 'Rejected' || status === 'Completed') {
      await notifyStudent({
        userId: updatedRequest.student_id,
        title: `Meal Request ${status}`,
        message: `Your ${updatedRequest.meal} save request for ${updatedRequest.date} (${updatedRequest.expected_arrival_time}) is now ${status}.${
          updatedRequest.admin_note ? ` Note: ${updatedRequest.admin_note}` : ''
        }`,
        type: 'request',
        link: '/meal-requests',
      });
    }

    return res.json({ request: updatedRequest });
  } catch (err) {
    return next(err);
  }
});

export default router;
