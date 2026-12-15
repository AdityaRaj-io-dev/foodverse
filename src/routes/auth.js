import bcrypt from 'bcrypt';
import crypto from 'crypto';
import express from 'express';
import { ALLOW_STUDENT_REGISTRATION, BCRYPT_ROUNDS } from '../config.js';
import {
  clearSessionCookie,
  createSession,
  destroySession,
  requireAuth,
  sanitizeAdmin,
  sanitizeStudent,
  setSessionCookie,
} from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';

const router = express.Router();

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

router.get('/config', (req, res) => {
  res.json({
    registrationEnabled: ALLOW_STUDENT_REGISTRATION,
  });
});

router.post('/student/login', async (req, res, next) => {
  try {
    const collegeId = String(req.body?.college_id || '').trim();
    const password = String(req.body?.password || '');
    const rememberMe = Boolean(req.body?.remember_me);

    if (!collegeId || !password) {
      return res.status(400).json({ error: 'Please enter both your College ID and password.' });
    }

    const students = await readJson('students.json', []);
    const student = students.find(
      (s) => s.college_id.toLowerCase() === collegeId.toLowerCase()
    );

    if (!student) {
      const pendingReqs = await readJson('registration_requests.json', []);
      const pending = pendingReqs.find(
        (r) =>
          r.college_id.toLowerCase() === collegeId.toLowerCase() &&
          r.status === 'Pending'
      );
      if (pending) {
        return res.status(403).json({
          error:
            'Your registration is waiting for Mess Administrator approval. Please check back soon.',
        });
      }
      return res.status(401).json({ error: 'Invalid College ID or password.' });
    }

    if (student.disabled) {
      return res.status(403).json({
        error: 'Your student account is currently disabled. Please contact the Mess Administrator.',
      });
    }

    const match = await bcrypt.compare(password, student.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid College ID or password.' });
    }

    const { token, ttlMs } = await createSession({
      userId: student.student_id,
      role: 'student',
      rememberMe,
    });
    setSessionCookie(res, token, ttlMs);

    return res.json({ user: sanitizeStudent(student) });
  } catch (err) {
    return next(err);
  }
});

// Student self-registration with authorized roster validation + admin approval fallback
router.post('/student/register', async (req, res, next) => {
  try {
    if (!ALLOW_STUDENT_REGISTRATION) {
      return res.status(403).json({
        error: 'Student self-registration is currently disabled. Please contact the Mess Administrator.',
      });
    }

    const collegeId = String(req.body?.college_id || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const phoneNumber = String(req.body?.phone_number || '').trim();
    const roomNumber = String(req.body?.room_number || '').trim();
    const hostelBlock = String(req.body?.hostel_block || 'Block B').trim();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirm_password || '');

    if (!collegeId || !name || !phoneNumber || !roomNumber) {
      return res.status(400).json({
        error: 'Please fill in your College ID, full name, phone number, and room number.',
      });
    }

    if (!/^[A-Z0-9-]{4,20}$/.test(collegeId)) {
      return res.status(400).json({
        error: 'College ID must be 4–20 alphanumeric characters.',
      });
    }

    const cleanPhone = normalizePhone(phoneNumber);
    if (cleanPhone.length < 10) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit phone number for verification.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        error: 'Please choose a password that is at least 6 characters long.',
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        error: 'Passwords do not match. Please verify both fields.',
      });
    }

    const [students, roster, pendingReqs] = await Promise.all([
      readJson('students.json', []),
      readJson('authorized_roster.json', []),
      readJson('registration_requests.json', []),
    ]);

    if (students.some((s) => s.college_id.toLowerCase() === collegeId.toLowerCase())) {
      return res.status(409).json({
        error: 'This College ID already has an account. Please sign in instead.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const now = new Date().toISOString();

    const rosterEntry = roster.find(
      (r) => r.college_id.toLowerCase() === collegeId.toLowerCase()
    );
    const phoneVerified =
      rosterEntry &&
      (!rosterEntry.phone_number || normalizePhone(rosterEntry.phone_number) === cleanPhone);

    if (rosterEntry && phoneVerified) {
      const newStudent = {
        student_id: `STU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        name: rosterEntry.name || name,
        college_id: collegeId,
        phone_number: phoneNumber,
        password_hash: passwordHash,
        room_number: roomNumber || rosterEntry.room_number || 'TBD',
        hostel_block: hostelBlock || rosterEntry.hostel_block || 'Block B',
        avatar_url: '',
        role: 'student',
        disabled: false,
        created_at: now,
      };

      await updateJson('students.json', [], (list) => [newStudent, ...list]);
      await updateJson('authorized_roster.json', [], (list) =>
        list.map((r) =>
          r.college_id.toLowerCase() === collegeId.toLowerCase()
            ? { ...r, claimed: true, claimed_at: now }
            : r
        )
      );

      const { token, ttlMs } = await createSession({
        userId: newStudent.student_id,
        role: 'student',
        rememberMe: true,
      });
      setSessionCookie(res, token, ttlMs);

      return res.status(201).json({
        status: 'approved',
        message: 'Verified against the hostel roster. Welcome to FoodVerse!',
        user: sanitizeStudent(newStudent),
      });
    }

    if (
      pendingReqs.some(
        (r) => r.college_id.toLowerCase() === collegeId.toLowerCase() && r.status === 'Pending'
      )
    ) {
      return res.status(409).json({
        error:
          'A registration request for this College ID is already pending admin approval.',
      });
    }

    const regRequest = {
      registration_id: `REG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      college_id: collegeId,
      name,
      phone_number: phoneNumber,
      room_number: roomNumber,
      hostel_block: hostelBlock,
      password_hash: passwordHash,
      roster_match: Boolean(rosterEntry),
      status: 'Pending',
      created_at: now,
    };

    await updateJson('registration_requests.json', [], (list) => [regRequest, ...list]);

    return res.status(202).json({
      status: 'pending_approval',
      message: rosterEntry
        ? 'College ID matched, but your phone number differed from the roster. Sent to the Mess Administrator for approval.'
        : 'Registration submitted. Once the Mess Administrator verifies your College ID, you can sign in.',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/login', async (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const rememberMe = Boolean(req.body?.remember_me);

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Admin ID or email and password are required.' });
    }

    const admins = await readJson('admins.json', []);
    const admin = admins.find(
      (a) =>
        a.username.toLowerCase() === identifier.toLowerCase() ||
        (a.email && a.email.toLowerCase() === identifier.toLowerCase())
    );

    if (!admin || admin.disabled) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const match = await bcrypt.compare(password, admin.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const { token, ttlMs } = await createSession({
      userId: admin.admin_id,
      role: 'admin',
      rememberMe,
    });
    setSessionCookie(res, token, ttlMs);

    return res.json({ user: sanitizeAdmin(admin) });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    await destroySession(req.sessionToken);
    clearSessionCookie(res);
    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', (req, res) => {
  return res.json({ user: req.user || null });
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const collegeId = String(req.body?.college_id || '').trim();
    const phone = String(req.body?.phone_number || '').trim();

    if (!collegeId || !phone) {
      return res.status(400).json({
        error: 'Please enter both your College ID and registered phone number.',
      });
    }

    const students = await readJson('students.json', []);
    const student = students.find(
      (s) => s.college_id.toLowerCase() === collegeId.toLowerCase()
    );

    if (student) {
      const normalizedInputPhone = normalizePhone(phone);
      const normalizedStoredPhone = normalizePhone(student.phone_number);
      if (normalizedInputPhone && normalizedInputPhone === normalizedStoredPhone) {
        await updateJson('password_resets.json', [], (list) => [
          {
            reset_id: `RST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            student_id: student.student_id,
            college_id: student.college_id,
            student_name: student.name,
            status: 'Pending',
            requested_at: new Date().toISOString(),
          },
          ...list,
        ]);
      }
    }

    return res.json({
      message:
        'If your College ID and registered phone number match our records, a password reset request has been sent to the Mess Administrator.',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.current_password || '');
    const newPassword = String(req.body?.new_password || '');

    if (!currentPassword || newPassword.length < 6) {
      return res.status(400).json({
        error: 'Current password and a new password (min 6 characters) are required.',
      });
    }

    if (req.user.role === 'admin') {
      let updated = false;
      await updateJson('admins.json', [], async (admins) => {
        const idx = admins.findIndex((a) => a.admin_id === req.user.admin_id);
        if (idx === -1) return admins;
        const ok = await bcrypt.compare(currentPassword, admins[idx].password_hash);
        if (!ok) return admins;
        admins[idx].password_hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
        updated = true;
        return admins;
      });
      if (!updated) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      return res.json({ message: 'Admin password updated successfully.' });
    }

    let updated = false;
    await updateJson('students.json', [], async (students) => {
      const idx = students.findIndex((s) => s.student_id === req.user.student_id);
      if (idx === -1) return students;
      const ok = await bcrypt.compare(currentPassword, students[idx].password_hash);
      if (!ok) return students;
      students[idx].password_hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
      updated = true;
      return students;
    });

    if (!updated) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
