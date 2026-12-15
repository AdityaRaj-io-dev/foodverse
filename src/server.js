import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { FRONTEND_ORIGIN, PORT, UPLOADS_DIR } from './config.js';
import { attachSessionUser } from './middleware/auth.js';
import adminRoutes from './routes/admin.js';
import announcementsRoutes from './routes/announcements.js';
import authRoutes from './routes/auth.js';
import complaintsRoutes from './routes/complaints.js';
import menuRoutes from './routes/menu.js';
import moodsRoutes from './routes/moods.js';
import notificationsRoutes from './routes/notifications.js';
import ratingsRoutes from './routes/ratings.js';
import requestsRoutes from './routes/requests.js';
import specialsRoutes from './routes/specials.js';
import studentsRoutes from './routes/students.js';
import { ensureInitialStorage } from './seed.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve uploaded images safely
app.use('/uploads', express.static(UPLOADS_DIR));

// Populate req.user from HTTP-only session cookie
app.use(attachSessionUser);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/ratings', ratingsRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/complaints', complaintsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/moods', moodsRoutes);
app.use('/api/specials', specialsRoutes);

// Central error handler including multer upload validation errors
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded image exceeds the 5 MB size limit.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err && err.message && err.message.includes('Only JPG, PNG, and WEBP')) {
    return res.status(400).json({ error: err.message });
  }

  console.error('Unhandled API Error:', err);
  return res.status(500).json({ error: 'Internal server error. Please try again.' });
});

ensureInitialStorage()
  .then((initialized) => {
    if (initialized) {
      console.log('Initialized missing JSON storage files.');
    }
    app.listen(PORT, () => {
      console.log(`FoodVerse Backend running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start backend:', err);
    process.exit(1);
  });
