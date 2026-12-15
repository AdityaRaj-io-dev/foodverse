import crypto from 'crypto';
import {
  NODE_ENV,
  REMEMBER_ME_DAYS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_HOURS,
} from '../config.js';
import { readJson, updateJson } from '../utils/jsonStore.js';

export function sanitizeStudent(student) {
  if (!student) return null;
  const { password_hash, ...safe } = student;
  return safe;
}

export function sanitizeAdmin(admin) {
  if (!admin) return null;
  const { password_hash, ...safe } = admin;
  return safe;
}

export async function createSession({ userId, role, rememberMe = false }) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const ttlMs = rememberMe
    ? REMEMBER_ME_DAYS * 24 * 60 * 60 * 1000
    : SESSION_TTL_HOURS * 60 * 60 * 1000;

  const session = {
    token,
    user_id: userId,
    role,
    remember_me: Boolean(rememberMe),
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + ttlMs).toISOString(),
  };

  await updateJson('sessions.json', [], (sessions) => {
    const active = sessions.filter((s) => new Date(s.expires_at).getTime() > now);
    active.push(session);
    return active;
  });

  return { token, ttlMs, session };
}

export async function destroySession(token) {
  if (!token) return;
  await updateJson('sessions.json', [], (sessions) =>
    sessions.filter((s) => s.token !== token)
  );
}

export async function destroyUserSessions(userId) {
  await updateJson('sessions.json', [], (sessions) =>
    sessions.filter((s) => s.user_id !== userId)
  );
}

export function setSessionCookie(res, token, ttlMs) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: NODE_ENV === 'production',
    maxAge: ttlMs,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: NODE_ENV === 'production',
    path: '/',
  });
}

export async function attachSessionUser(req, res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token) {
      req.user = null;
      return next();
    }

    const sessions = await readJson('sessions.json', []);
    const session = sessions.find((s) => s.token === token);
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      if (session) {
        await destroySession(token);
      }
      clearSessionCookie(res);
      req.user = null;
      return next();
    }

    if (session.role === 'admin') {
      const admins = await readJson('admins.json', []);
      const admin = admins.find((a) => a.admin_id === session.user_id);
      if (!admin || admin.disabled) {
        clearSessionCookie(res);
        req.user = null;
        return next();
      }
      req.user = sanitizeAdmin(admin);
      req.sessionToken = token;
      return next();
    }

    const students = await readJson('students.json', []);
    const student = students.find((st) => st.student_id === session.user_id);
    if (!student || student.disabled) {
      await destroySession(token);
      clearSessionCookie(res);
      req.user = null;
      return next();
    }

    req.user = sanitizeStudent(student);
    req.sessionToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  return next();
}

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.role !== role) {
      return res.status(403).json({ error: `Access denied: ${role} role required` });
    }
    return next();
  };
}
