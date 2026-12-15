import bcrypt from 'bcrypt';
import crypto from 'crypto';
import express from 'express';
import { BCRYPT_ROUNDS } from '../config.js';
import {
  destroyUserSessions,
  requireRole,
  sanitizeStudent,
} from '../middleware/auth.js';
import {
  removeFilesQuietly,
  uploadAvatarImage,
  validateUploadedImageMagicBytes,
} from '../middleware/upload.js';
import { readJson, updateJson } from '../utils/jsonStore.js';

const router = express.Router();

router.get('/', requireRole('admin'), async (req, res, next) => {
  try {
    const [students, resets, registrations, roster] = await Promise.all([
      readJson('students.json', []),
      readJson('password_resets.json', []),
      readJson('registration_requests.json', []),
      readJson('authorized_roster.json', []),
    ]);
    return res.json({
      students: students.map(sanitizeStudent),
      passwordResets: resets.filter((r) => r.status === 'Pending'),
      registrationRequests: registrations
        .filter((r) => r.status === 'Pending')
        .map(({ password_hash, ...safe }) => safe),
      authorizedRoster: roster,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/roster', requireRole('admin'), async (req, res, next) => {
  try {
    const collegeId = String(req.body?.college_id || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const phoneNumber = String(req.body?.phone_number || '').trim();
    const roomNumber = String(req.body?.room_number || '').trim();
    const hostelBlock = String(req.body?.hostel_block || 'Block B').trim();

    if (!collegeId || !name) {
      return res.status(400).json({ error: 'College ID and student name are required.' });
    }

    const roster = await readJson('authorized_roster.json', []);
    if (roster.some((r) => r.college_id.toLowerCase() === collegeId.toLowerCase())) {
      return res.status(409).json({ error: 'This College ID is already in the authorized roster.' });
    }

    const entry = {
      college_id: collegeId,
      name,
      phone_number: phoneNumber,
      room_number: roomNumber,
      hostel_block: hostelBlock,
      claimed: false,
    };

    await updateJson('authorized_roster.json', [], (list) => [entry, ...list]);
    return res.status(201).json({ entry });
  } catch (err) {
    return next(err);
  }
});

router.post('/registrations/:registrationId/approve', requireRole('admin'), async (req, res, next) => {
  try {
    const { registrationId } = req.params;
    const registrations = await readJson('registration_requests.json', []);
    const target = registrations.find(
      (r) => r.registration_id === registrationId && r.status === 'Pending'
    );
    if (!target) {
      return res.status(404).json({ error: 'Pending registration request not found.' });
    }

    const students = await readJson('students.json', []);
    if (students.some((s) => s.college_id.toLowerCase() === target.college_id.toLowerCase())) {
      return res.status(409).json({ error: 'A student with this College ID already exists.' });
    }

    const newStudent = {
      student_id: `STU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      name: target.name,
      college_id: target.college_id,
      phone_number: target.phone_number,
      password_hash: target.password_hash,
      room_number: target.room_number,
      hostel_block: target.hostel_block,
      avatar_url: '',
      role: 'student',
      disabled: false,
      created_at: new Date().toISOString(),
    };

    await updateJson('students.json', [], (list) => [newStudent, ...list]);
    await updateJson('registration_requests.json', [], (list) =>
      list.map((r) =>
        r.registration_id === registrationId
          ? { ...r, status: 'Approved', reviewed_at: new Date().toISOString() }
          : r
      )
    );

    return res.json({ student: sanitizeStudent(newStudent) });
  } catch (err) {
    return next(err);
  }
});

router.post('/registrations/:registrationId/reject', requireRole('admin'), async (req, res, next) => {
  try {
    const { registrationId } = req.params;
    let found = false;
    await updateJson('registration_requests.json', [], (list) =>
      list.map((r) => {
        if (r.registration_id === registrationId && r.status === 'Pending') {
          found = true;
          return { ...r, status: 'Rejected', reviewed_at: new Date().toISOString() };
        }
        return r;
      })
    );
    if (!found) {
      return res.status(404).json({ error: 'Pending registration request not found.' });
    }
    return res.json({ message: 'Registration request rejected.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const collegeId = String(req.body?.college_id || '').trim().toUpperCase();
    const phoneNumber = String(req.body?.phone_number || '').trim();
    const roomNumber = String(req.body?.room_number || '').trim();
    const hostelBlock = String(req.body?.hostel_block || 'Block A').trim();
    const password = String(req.body?.password || '');

    if (!name || !collegeId || !phoneNumber || !roomNumber || password.length < 6) {
      return res.status(400).json({
        error: 'Name, College ID, phone number, room number, and password (min 6 chars) are required.',
      });
    }

    const existing = await readJson('students.json', []);
    if (existing.some((s) => s.college_id.toLowerCase() === collegeId.toLowerCase())) {
      return res.status(409).json({ error: 'A student with this College ID already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const newStudent = {
      student_id: `STU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      name,
      college_id: collegeId,
      phone_number: phoneNumber,
      password_hash: passwordHash,
      room_number: roomNumber,
      hostel_block: hostelBlock,
      avatar_url: '',
      role: 'student',
      disabled: false,
      created_at: new Date().toISOString(),
    };

    await updateJson('students.json', [], (list) => [newStudent, ...list]);
    return res.status(201).json({ student: sanitizeStudent(newStudent) });
  } catch (err) {
    return next(err);
  }
});

router.put('/:studentId', requireRole('admin'), async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const { name, college_id, phone_number, room_number, hostel_block, disabled, new_password } =
      req.body || {};

    let updated = null;
    let shouldRevokeSessions = false;

    const allStudents = await readJson('students.json', []);
    if (
      college_id &&
      allStudents.some(
        (s) =>
          s.student_id !== studentId &&
          s.college_id.toLowerCase() === String(college_id).trim().toLowerCase()
      )
    ) {
      return res.status(409).json({ error: 'Another student already uses that College ID.' });
    }

    const newHash =
      typeof new_password === 'string' && new_password.length >= 6
        ? await bcrypt.hash(new_password, BCRYPT_ROUNDS)
        : null;

    await updateJson('students.json', [], (list) => {
      const idx = list.findIndex((s) => s.student_id === studentId);
      if (idx === -1) return list;

      const current = list[idx];
      const nextDisabled =
        typeof disabled === 'boolean' ? disabled : current.disabled;

      if (nextDisabled && !current.disabled) {
        shouldRevokeSessions = true;
      }

      updated = {
        ...current,
        name: name ? String(name).trim() : current.name,
        college_id: college_id ? String(college_id).trim().toUpperCase() : current.college_id,
        phone_number: phone_number ? String(phone_number).trim() : current.phone_number,
        room_number: room_number ? String(room_number).trim() : current.room_number,
        hostel_block: hostel_block ? String(hostel_block).trim() : current.hostel_block,
        disabled: nextDisabled,
        password_hash: newHash || current.password_hash,
      };
      list[idx] = updated;
      return list;
    });

    if (!updated) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    if (shouldRevokeSessions) {
      await destroyUserSessions(studentId);
    }

    if (newHash) {
      await updateJson('password_resets.json', [], (resets) =>
        resets.map((r) =>
          r.student_id === studentId && r.status === 'Pending'
            ? { ...r, status: 'Completed', resolved_at: new Date().toISOString() }
            : r
        )
      );
    }

    return res.json({ student: sanitizeStudent(updated) });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/me/profile',
  requireRole('student'),
  uploadAvatarImage.single('avatar'),
  async (req, res, next) => {
    try {
      if (req.file) {
        const valid = await validateUploadedImageMagicBytes(req.file.path);
        if (!valid) {
          await removeFilesQuietly([req.file.path]);
          return res.status(400).json({
            error: 'Invalid avatar image. Only JPG, PNG, and WEBP are allowed.',
          });
        }
      }

      const phoneNumber =
        typeof req.body?.phone_number === 'string' ? req.body.phone_number.trim() : null;

      let updated = null;
      await updateJson('students.json', [], (list) => {
        const idx = list.findIndex((s) => s.student_id === req.user.student_id);
        if (idx === -1) return list;

        updated = {
          ...list[idx],
          phone_number: phoneNumber || list[idx].phone_number,
          avatar_url: req.file ? `/uploads/avatars/${req.file.filename}` : list[idx].avatar_url,
        };
        list[idx] = updated;
        return list;
      });

      return res.json({ user: sanitizeStudent(updated) });
    } catch (err) {
      if (req.file) await removeFilesQuietly([req.file.path]);
      return next(err);
    }
  }
);

export default router;
