import crypto from 'crypto';
import express from 'express';
import { DAYS_OF_WEEK, MEAL_TYPES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';

const router = express.Router();

function getDayFromDate(dateStr) {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const map = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return map[parsed.getDay()];
}

function validateStars(val) {
  const num = Number(val);
  return Number.isInteger(num) && num >= 1 && num <= 5;
}

function summarizeRatings(ratings) {
  const totalRatings = ratings.length;
  const overallAvg =
    totalRatings > 0
      ? Number(
          (
            ratings.reduce((sum, r) => sum + Number(r.overall || 0), 0) / totalRatings
          ).toFixed(1)
        )
      : 0;

  const byMeal = {};
  for (const meal of MEAL_TYPES) {
    const group = ratings.filter((r) => r.meal === meal);
    const count = group.length;
    byMeal[meal] = {
      count,
      overall:
        count > 0
          ? Number((group.reduce((s, r) => s + r.overall, 0) / count).toFixed(1))
          : 0,
      taste:
        count > 0
          ? Number((group.reduce((s, r) => s + r.taste, 0) / count).toFixed(1))
          : 0,
      quality:
        count > 0
          ? Number((group.reduce((s, r) => s + r.quality, 0) / count).toFixed(1))
          : 0,
      quantity:
        count > 0
          ? Number((group.reduce((s, r) => s + r.quantity, 0) / count).toFixed(1))
          : 0,
    };
  }

  // Most liked meals grouped by (day, meal)
  const dayMealMap = new Map();
  for (const r of ratings) {
    const key = `${r.day}::${r.meal}`;
    if (!dayMealMap.has(key)) {
      dayMealMap.set(key, { day: r.day, meal: r.meal, sum: 0, count: 0 });
    }
    const entry = dayMealMap.get(key);
    entry.sum += Number(r.overall || 0);
    entry.count += 1;
  }

  const mostLikedMeals = Array.from(dayMealMap.values())
    .map((e) => ({
      day: e.day,
      meal: e.meal,
      average_rating: Number((e.sum / e.count).toFixed(1)),
      total_ratings: e.count,
    }))
    .sort((a, b) => b.average_rating - a.average_rating || b.total_ratings - a.total_ratings)
    .slice(0, 6);

  return {
    total_ratings: totalRatings,
    overall_average: overallAvg,
    by_meal: byMeal,
    most_liked_meals: mostLikedMeals,
  };
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const ratings = await readJson('ratings.json', []);
    const sorted = [...ratings].sort(
      (a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at)
    );
    const summary = summarizeRatings(sorted);
    const myRatings =
      req.user.role === 'student'
        ? sorted.filter((r) => r.student_id === req.user.student_id)
        : [];

    return res.json({
      ratings: sorted,
      myRatings,
      summary,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireRole('student'), async (req, res, next) => {
  try {
    const meal = String(req.body?.meal || '').trim();
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).trim();
    const day = req.body?.day && DAYS_OF_WEEK.includes(req.body.day)
      ? req.body.day
      : getDayFromDate(date);
    const { taste, quality, quantity, overall } = req.body || {};
    const feedback = String(req.body?.feedback || '').trim().slice(0, 500);

    if (!MEAL_TYPES.includes(meal) || !day) {
      return res.status(400).json({ error: 'Valid meal and date are required.' });
    }

    if (![taste, quality, quantity, overall].every(validateStars)) {
      return res.status(400).json({
        error: 'Taste, food quality, quantity, and overall ratings must be integers from 1 to 5.',
      });
    }

    const existingList = await readJson('ratings.json', []);
    const duplicate = existingList.find(
      (r) =>
        r.student_id === req.user.student_id &&
        r.meal === meal &&
        r.date === date
    );

    if (duplicate) {
      return res.status(409).json({
        error: `You have already rated ${meal} for ${date}. Please edit your existing rating instead.`,
        existingRating: duplicate,
      });
    }

    const now = new Date().toISOString();
    const newRating = {
      rating_id: `RAT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      student_id: req.user.student_id,
      student_name: req.user.name,
      college_id: req.user.college_id,
      day,
      meal,
      date,
      taste: Number(taste),
      quality: Number(quality),
      quantity: Number(quantity),
      overall: Number(overall),
      feedback,
      created_at: now,
      updated_at: now,
    };

    await updateJson('ratings.json', [], (list) => [newRating, ...list]);
    return res.status(201).json({ rating: newRating });
  } catch (err) {
    return next(err);
  }
});

router.put('/:ratingId', requireRole('student'), async (req, res, next) => {
  try {
    const { ratingId } = req.params;
    const { taste, quality, quantity, overall } = req.body || {};
    const feedback = String(req.body?.feedback || '').trim().slice(0, 500);

    if (![taste, quality, quantity, overall].every(validateStars)) {
      return res.status(400).json({
        error: 'Taste, food quality, quantity, and overall ratings must be integers from 1 to 5.',
      });
    }

    let updatedRating = null;
    let forbidden = false;

    await updateJson('ratings.json', [], (list) => {
      const idx = list.findIndex((r) => r.rating_id === ratingId);
      if (idx === -1) return list;
      if (list[idx].student_id !== req.user.student_id) {
        forbidden = true;
        return list;
      }
      updatedRating = {
        ...list[idx],
        taste: Number(taste),
        quality: Number(quality),
        quantity: Number(quantity),
        overall: Number(overall),
        feedback,
        updated_at: new Date().toISOString(),
      };
      list[idx] = updatedRating;
      return list;
    });

    if (forbidden) {
      return res.status(403).json({ error: 'You can only edit your own ratings.' });
    }
    if (!updatedRating) {
      return res.status(404).json({ error: 'Rating not found.' });
    }

    return res.json({ rating: updatedRating });
  } catch (err) {
    return next(err);
  }
});

export default router;
