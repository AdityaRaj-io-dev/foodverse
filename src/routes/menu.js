import crypto from 'crypto';
import express from 'express';
import { DAYS_OF_WEEK, MEAL_TYPES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  removeFilesQuietly,
  uploadMenuImage,
  validateUploadedImageMagicBytes,
} from '../middleware/upload.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyAllStudents } from '../utils/notificationService.js';

const router = express.Router();

function getTodayName() {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  const map = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return map[jsDay];
}

function validateDayMeal(day, meal) {
  return DAYS_OF_WEEK.includes(day) && MEAL_TYPES.includes(meal);
}

function computeMealRatingStats(ratings) {
  const stats = {};
  for (const day of DAYS_OF_WEEK) {
    stats[day] = {};
    for (const meal of MEAL_TYPES) {
      const matching = ratings.filter((r) => r.day === day && r.meal === meal);
      const count = matching.length;
      const avg =
        count > 0
          ? Number(
              (
                matching.reduce((sum, r) => sum + Number(r.overall || 0), 0) / count
              ).toFixed(1)
            )
          : 0;
      stats[day][meal] = { average_rating: avg, total_ratings: count };
    }
  }
  return stats;
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [menu, ratings] = await Promise.all([
      readJson('menu.json', { timings: {}, days: {} }),
      readJson('ratings.json', []),
    ]);
    const ratingStats = computeMealRatingStats(ratings);
    return res.json({
      menu,
      ratingStats,
      today: getTodayName(),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/today', requireAuth, async (req, res, next) => {
  try {
    const today = getTodayName();
    const [menu, ratings, announcements] = await Promise.all([
      readJson('menu.json', { timings: {}, days: {} }),
      readJson('ratings.json', []),
      readJson('announcements.json', []),
    ]);
    const ratingStats = computeMealRatingStats(ratings);
    return res.json({
      day: today,
      date: new Date().toISOString(),
      meals: menu.days?.[today] || {},
      ratingStats: ratingStats[today] || {},
      announcements: announcements.slice(0, 5),
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/timings', requireRole('admin'), async (req, res, next) => {
  try {
    const incoming = req.body?.timings || {};
    const updatedMenu = await updateJson('menu.json', { timings: {}, days: {} }, (menu) => {
      for (const meal of MEAL_TYPES) {
        if (typeof incoming[meal] === 'string' && incoming[meal].trim()) {
          const timingVal = incoming[meal].trim();
          menu.timings[meal] = timingVal;
          for (const day of DAYS_OF_WEEK) {
            if (menu.days?.[day]?.[meal]) {
              menu.days[day][meal].timing = timingVal;
            }
          }
        }
      }
      return menu;
    });

    await notifyAllStudents({
      title: 'Meal Timings Updated',
      message: 'Mess meal serving timings have been updated. Please check your dashboard.',
      type: 'menu',
      link: '/',
    });

    return res.json({ menu: updatedMenu });
  } catch (err) {
    return next(err);
  }
});

router.put('/:day/:meal', requireRole('admin'), async (req, res, next) => {
  try {
    const { day, meal } = req.params;
    if (!validateDayMeal(day, meal)) {
      return res.status(400).json({ error: 'Invalid day or meal type.' });
    }

    const timing = typeof req.body?.timing === 'string' ? req.body.timing.trim() : null;
    const specialNote =
      typeof req.body?.special_note === 'string' ? req.body.special_note.trim() : null;

    const updatedMenu = await updateJson('menu.json', { timings: {}, days: {} }, (menu) => {
      const slot = menu.days?.[day]?.[meal];
      if (!slot) return menu;
      if (timing) slot.timing = timing;
      if (specialNote !== null) slot.special_note = specialNote;
      return menu;
    });

    if (day === getTodayName()) {
      await notifyAllStudents({
        title: `Today's ${meal} Updated`,
        message: `${day} ${meal} details have been updated by the Mess Supervisor.`,
        type: 'menu',
        link: '/',
      });
    }

    return res.json({ meal: updatedMenu.days[day][meal] });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/:day/:meal/items',
  requireRole('admin'),
  uploadMenuImage.single('image'),
  async (req, res, next) => {
    try {
      const { day, meal } = req.params;
      if (!validateDayMeal(day, meal)) {
        if (req.file) await removeFilesQuietly([req.file.path]);
        return res.status(400).json({ error: 'Invalid day or meal type.' });
      }

      if (req.file) {
        const valid = await validateUploadedImageMagicBytes(req.file.path);
        if (!valid) {
          await removeFilesQuietly([req.file.path]);
          return res.status(400).json({ error: 'Uploaded file is not a valid JPG, PNG, or WEBP image.' });
        }
      }

      const name = String(req.body?.name || '').trim();
      const category = String(req.body?.category || 'Main').trim();
      const description = String(req.body?.description || '').trim();

      if (!name) {
        if (req.file) await removeFilesQuietly([req.file.path]);
        return res.status(400).json({ error: 'Food item name is required.' });
      }

      const newItem = {
        item_id: `ITM-${crypto.randomBytes(4).toString('hex')}`,
        name,
        category,
        description,
        image: req.file ? `/uploads/menu/${req.file.filename}` : '',
      };

      await updateJson('menu.json', { timings: {}, days: {} }, (menu) => {
        menu.days[day][meal].items.push(newItem);
        return menu;
      });

      if (day === getTodayName()) {
        await notifyAllStudents({
          title: `Today's ${meal} Menu Changed`,
          message: `Added "${name}" to today's ${meal} menu.`,
          type: 'menu',
          link: '/',
        });
      }

      return res.status(201).json({ item: newItem });
    } catch (err) {
      if (req.file) await removeFilesQuietly([req.file.path]);
      return next(err);
    }
  }
);

router.put(
  '/:day/:meal/items/:itemId',
  requireRole('admin'),
  uploadMenuImage.single('image'),
  async (req, res, next) => {
    try {
      const { day, meal, itemId } = req.params;
      if (!validateDayMeal(day, meal)) {
        if (req.file) await removeFilesQuietly([req.file.path]);
        return res.status(400).json({ error: 'Invalid day or meal type.' });
      }

      if (req.file) {
        const valid = await validateUploadedImageMagicBytes(req.file.path);
        if (!valid) {
          await removeFilesQuietly([req.file.path]);
          return res.status(400).json({ error: 'Uploaded file is not a valid JPG, PNG, or WEBP image.' });
        }
      }

      let updatedItem = null;
      await updateJson('menu.json', { timings: {}, days: {} }, (menu) => {
        const items = menu.days?.[day]?.[meal]?.items || [];
        const idx = items.findIndex((i) => i.item_id === itemId);
        if (idx === -1) return menu;

        const existing = items[idx];
        updatedItem = {
          ...existing,
          name: req.body?.name ? String(req.body.name).trim() : existing.name,
          category: req.body?.category ? String(req.body.category).trim() : existing.category,
          description:
            typeof req.body?.description === 'string'
              ? req.body.description.trim()
              : existing.description,
          image: req.file
            ? `/uploads/menu/${req.file.filename}`
            : req.body?.remove_image === 'true'
            ? ''
            : existing.image,
        };
        items[idx] = updatedItem;
        return menu;
      });

      if (!updatedItem) {
        if (req.file) await removeFilesQuietly([req.file.path]);
        return res.status(404).json({ error: 'Menu item not found.' });
      }

      if (day === getTodayName()) {
        await notifyAllStudents({
          title: `Today's ${meal} Menu Updated`,
          message: `Updated "${updatedItem.name}" in today's ${meal} menu.`,
          type: 'menu',
          link: '/',
        });
      }

      return res.json({ item: updatedItem });
    } catch (err) {
      if (req.file) await removeFilesQuietly([req.file.path]);
      return next(err);
    }
  }
);

router.delete('/:day/:meal/items/:itemId', requireRole('admin'), async (req, res, next) => {
  try {
    const { day, meal, itemId } = req.params;
    if (!validateDayMeal(day, meal)) {
      return res.status(400).json({ error: 'Invalid day or meal type.' });
    }

    let removedName = '';
    await updateJson('menu.json', { timings: {}, days: {} }, (menu) => {
      const items = menu.days?.[day]?.[meal]?.items || [];
      const target = items.find((i) => i.item_id === itemId);
      if (target) {
        removedName = target.name;
        menu.days[day][meal].items = items.filter((i) => i.item_id !== itemId);
      }
      return menu;
    });

    if (!removedName) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }

    if (day === getTodayName()) {
      await notifyAllStudents({
        title: `Today's ${meal} Menu Updated`,
        message: `Removed "${removedName}" from today's ${meal} menu.`,
        type: 'menu',
        link: '/',
      });
    }

    return res.json({ message: 'Menu item deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
