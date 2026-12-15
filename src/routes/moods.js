import crypto from 'crypto';
import express from 'express';
import { MEAL_TYPES } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { readJson, updateJson } from '../utils/jsonStore.js';

const router = express.Router();
const ALLOWED_MOODS = ['loved', 'okay', 'better'];

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const date = String(req.query?.date || new Date().toISOString().slice(0, 10)).trim();
    const meal = req.query?.meal && MEAL_TYPES.includes(req.query.meal) ? req.query.meal : null;

    const moods = await readJson('moods.json', []);
    const matching = moods.filter((m) => m.date === date && (!meal || m.meal === meal));

    const counts = { loved: 0, okay: 0, better: 0 };
    for (const entry of matching) {
      if (counts[entry.mood] !== undefined) counts[entry.mood] += 1;
    }

    const myMood =
      req.user.role === 'student'
        ? matching.find((m) => m.student_id === req.user.student_id)?.mood || null
        : null;

    // Also provide per-meal mood summary for the date
    const byMeal = {};
    for (const mType of MEAL_TYPES) {
      const mealGroup = moods.filter((m) => m.date === date && m.meal === mType);
      const mealCounts = { loved: 0, okay: 0, better: 0 };
      for (const entry of mealGroup) {
        if (mealCounts[entry.mood] !== undefined) mealCounts[entry.mood] += 1;
      }
      const mine =
        req.user.role === 'student'
          ? mealGroup.find((m) => m.student_id === req.user.student_id)?.mood || null
          : null;
      byMeal[mType] = { counts: mealCounts, total: mealGroup.length, myMood: mine };
    }

    return res.json({
      date,
      meal,
      counts,
      total: matching.length,
      myMood,
      byMeal,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireRole('student'), async (req, res, next) => {
  try {
    const mood = String(req.body?.mood || '').trim();
    const meal = String(req.body?.meal || 'Lunch').trim();
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).trim();

    if (!ALLOWED_MOODS.includes(mood)) {
      return res.status(400).json({ error: 'Invalid food mood selection.' });
    }
    if (!MEAL_TYPES.includes(meal)) {
      return res.status(400).json({ error: 'Invalid meal type.' });
    }

    const now = new Date().toISOString();
    let savedEntry = null;

    await updateJson('moods.json', [], (list) => {
      const idx = list.findIndex(
        (m) => m.student_id === req.user.student_id && m.date === date && m.meal === meal
      );
      if (idx !== -1) {
        savedEntry = { ...list[idx], mood, updated_at: now };
        list[idx] = savedEntry;
        return list;
      }
      savedEntry = {
        mood_id: `MOD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        student_id: req.user.student_id,
        meal,
        date,
        mood,
        created_at: now,
        updated_at: now,
      };
      return [savedEntry, ...list];
    });

    return res.json({ mood: savedEntry });
  } catch (err) {
    return next(err);
  }
});

export default router;
