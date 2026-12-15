// Lightweight Server-Sent Events (SSE) hub for real-time notifications
const clients = new Map(); // userId -> Set<res>

export function registerSseClient(userId, res) {
  if (!clients.has(userId)) {
    clients.set(userId, new Set());
  }
  clients.get(userId).add(res);

  return () => {
    const set = clients.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) {
        clients.delete(userId);
      }
    }
  };
}

export function pushNotificationToUser(userId, notification) {
  const set = clients.get(userId);
  if (!set) return;
  const payload = `event: notification\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const res of set) {
    try {
      res.write(payload);
    } catch {
      // Ignore closed streams; cleanup runs on close
    }
  }
}

export function broadcastNotification(targetUserIds, notificationByUser) {
  for (const userId of targetUserIds) {
    const notif = notificationByUser.get(userId);
    if (notif) {
      pushNotificationToUser(userId, notif);
    }
  }
}
