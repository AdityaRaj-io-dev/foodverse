import crypto from 'crypto';
import express from 'express';
import { MEAL_TYPES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  removeFilesQuietly,
  uploadMenuImage,
  validateUploadedImageMagicBytes,
} from '../middleware/upload.js';
import { readJson, updateJson } from '../utils/jsonStore.js';
import { notifyAllStudents } from '../utils/notificationService.js';

const router = express.Router();

function enrichWithRating(special, ratings) {
  const matching = ratings.filter(
    (r) =>
      (!special.meal || r.meal === special.meal) &&
      (!special.day || r.day === special.day)
  );
  const count = matching.length;
  const averageRating =
    count > 0
      ? Number(
          (matching.reduce((s, r) => s + Number(r.overall || 0), 0) / count).toFixed(1)
        )
      : 0;
  return {
    ...special,
    average_rating: averageRating,
    total_ratings: count,
  };
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [specials, ratings] = await Promise.all([
      readJson('specials.json', []),
      readJson('ratings.json', []),
    ]);

    const sorted = [...specials]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((s) => enrichWithRating(s, ratings));

    const todaysSpecial = sorted.find((s) => s.kind === 'today_special') || sorted[0] || null;
    const occasions = sorted.filter((s) => s.kind === 'occasion');

    return res.json({
      todaysSpecial,
      occasions,
      specials: sorted,
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole('admin'),
  uploadMenuImage.single('image'),
  async (req, res, next) => {
    try {
      if (req.file) {
        const valid = await validateUploadedImageMagicBytes(req.file.path);
        if (!valid) {
          await removeFilesQuietly([req.file.path]);
          return res.status(400).json({
            error: 'Invalid image file. Only JPG, PNG, and WEBP images are allowed.',
          });
        }
      }

      const title = String(req.body?.title || '').trim().slice(0, 120);
      const description = String(req.body?.description || '').trim().slice(0, 500);
      const badge = String(req.body?.badge || "Chef's Pick").trim().slice(0, 40);
      const kind = req.body?.kind === 'occasion' ? 'occasion' : 'today_special';
      const theme = String(req.body?.theme || 'chef-special').trim();
      const meal = MEAL_TYPES.includes(req.body?.meal) ? req.body.meal : 'Dinner';
      const day = String(req.body?.day || '').trim();
      const occasionDate = String(req.body?.occasion_date || '').trim();

      if (!title || !description) {
        if (req.file) await removeFilesQuietly([req.file.path]);
        return res.status(400).json({ error: 'Dish/occasion title and description are required.' });
      }

      const entry = {
        special_id: `SPC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        kind,
        title,
        description,
        badge,
        theme,
        meal,
        day,
        occasion_date: occasionDate,
        image: req.file
          ? `/uploads/menu/${req.file.filename}`
          : String(req.body?.image_url || '').trim(),
        created_by: req.user.name,
        created_at: new Date().toISOString(),
      };

      await updateJson('specials.json', [], (list) => [entry, ...list]);

      await notifyAllStudents({
        title: kind === 'occasion' ? `Special Occasion: ${title}` : `Today's Special: ${title}`,
        message: description,
        type: 'menu',
        link: '/',
      });

      return res.status(201).json({ special: entry });
    } catch (err) {
      if (req.file) await removeFilesQuietly([req.file.path]);
      return next(err);
    }
  }
);

router.delete('/:specialId', requireRole('admin'), async (req, res, next) => {
  try {
    const { specialId } = req.params;
    let deleted = false;
    await updateJson('specials.json', [], (list) => {
      const nextList = list.filter((s) => s.special_id !== specialId);
      deleted = nextList.length !== list.length;
      return nextList;
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Special entry not found.' });
    }
    return res.json({ message: 'Removed special entry.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
