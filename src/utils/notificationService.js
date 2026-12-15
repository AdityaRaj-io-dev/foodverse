import crypto from 'crypto';
import { readJson, updateJson } from './jsonStore.js';
import { broadcastNotification, pushNotificationToUser } from './sseHub.js';

function makeNotification({ userId, title, message, type, link = '/notifications' }) {
  return {
    notification_id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    user_id: userId,
    title,
    message,
    type, // 'menu' | 'announcement' | 'request' | 'complaint' | 'info'
    link,
    read: false,
    created_at: new Date().toISOString(),
  };
}

export async function notifyStudent({ userId, title, message, type, link }) {
  const notif = makeNotification({ userId, title, message, type, link });
  await updateJson('notifications.json', [], (list) => [notif, ...list].slice(0, 1000));
  pushNotificationToUser(userId, notif);
  return notif;
}

export async function notifyAllStudents({ title, message, type, link }) {
  const students = await readJson('students.json', []);
  const activeStudents = students.filter((s) => !s.disabled);
  if (activeStudents.length === 0) return [];

  const created = [];
  const byUser = new Map();

  for (const student of activeStudents) {
    const notif = makeNotification({
      userId: student.student_id,
      title,
      message,
      type,
      link,
    });
    created.push(notif);
    byUser.set(student.student_id, notif);
  }

  await updateJson('notifications.json', [], (list) => [...created, ...list].slice(0, 2000));
  broadcastNotification(
    activeStudents.map((s) => s.student_id),
    byUser
  );

  return created;
}
