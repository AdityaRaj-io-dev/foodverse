import crypto from 'crypto';
import express from 'express';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  removeFilesQuietly,
  uploadComplaintImages,
  validateUploadedImageMagicBytes,
} from '../middleware/upload.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyStudent } from '../utils/notificationService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const complaints = await readJson('complaints.json', []);
    const sorted = [...complaints].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    if (req.user.role === 'admin') {
      return res.json({ complaints: sorted });
    }

    return res.json({
      complaints: sorted.filter((c) => c.student_id === req.user.student_id),
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole('student'),
  uploadComplaintImages.fields([
    { name: 'image1', maxCount: 1 },
    { name: 'image2', maxCount: 1 },
  ]),
  async (req, res, next) => {
    const uploadedFiles = [
      ...(req.files?.image1 || []),
      ...(req.files?.image2 || []),
    ];

    try {
      for (const file of uploadedFiles) {
        const valid = await validateUploadedImageMagicBytes(file.path);
        if (!valid) {
          await removeFilesQuietly(uploadedFiles.map((f) => f.path));
          return res.status(400).json({
            error: 'Invalid image file detected. Only genuine JPG, PNG, and WEBP images are allowed.',
          });
        }
      }

      const category = String(req.body?.category || '').trim();
      const description = String(req.body?.description || '').trim().slice(0, 1500);

      if (!COMPLAINT_CATEGORIES.includes(category)) {
        await removeFilesQuietly(uploadedFiles.map((f) => f.path));
        return res.status(400).json({ error: 'Please select a valid complaint category.' });
      }
      if (description.length < 10) {
        await removeFilesQuietly(uploadedFiles.map((f) => f.path));
        return res.status(400).json({
          error: 'Please describe the issue in at least 10 characters.',
        });
      }

      const year = new Date().getFullYear();
      const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const now = new Date().toISOString();

      const complaint = {
        complaint_id: `CMP-${year}-${suffix}`,
        student_id: req.user.student_id,
        student_name: req.user.name,
        college_id: req.user.college_id,
        room_number: req.user.room_number,
        category,
        description,
        images: uploadedFiles.map((f) => `/uploads/complaints/${f.filename}`),
        status: 'Submitted',
        admin_response: '',
        created_at: now,
        updated_at: now,
      };

      await updateJson('complaints.json', [], (list) => [complaint, ...list]);
      return res.status(201).json({ complaint });
    } catch (err) {
      await removeFilesQuietly(uploadedFiles.map((f) => f.path));
      return next(err);
    }
  }
);

router.patch('/:complaintId', requireRole('admin'), async (req, res, next) => {
  try {
    const { complaintId } = req.params;
    const status = String(req.body?.status || '').trim();
    const adminResponse =
      typeof req.body?.admin_response === 'string'
        ? req.body.admin_response.trim().slice(0, 1000)
        : null;

    if (!COMPLAINT_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid complaint status.' });
    }

    let updatedComplaint = null;
    await updateJson('complaints.json', [], (list) => {
      const idx = list.findIndex((c) => c.complaint_id === complaintId);
      if (idx === -1) return list;
      updatedComplaint = {
        ...list[idx],
        status,
        admin_response:
          adminResponse !== null ? adminResponse : list[idx].admin_response,
        updated_at: new Date().toISOString(),
      };
      list[idx] = updatedComplaint;
      return list;
    });

    if (!updatedComplaint) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    await notifyStudent({
      userId: updatedComplaint.student_id,
      title:
        status === 'Resolved'
          ? `Complaint Resolved (${updatedComplaint.complaint_id})`
          : `Complaint Updated (${updatedComplaint.complaint_id})`,
      message: `Your ${updatedComplaint.category} complaint status is now "${status}".${
        updatedComplaint.admin_response ? ` Response: ${updatedComplaint.admin_response}` : ''
      }`,
      type: 'complaint',
      link: '/my-complaints',
    });

    return res.json({ complaint: updatedComplaint });
  } catch (err) {
    return next(err);
  }
});

export default router;
