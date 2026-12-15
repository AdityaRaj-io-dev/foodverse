import express from 'express';
import { MEAL_TYPES } from '../config.js';
import { requireRole } from '../middleware/auth.js';
import { readJson } from '../utils/jsonStore.js';

const router = express.Router();

function getTodayName() {
  const map = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return map[new Date().getDay()];
}

router.get('/overview', requireRole('admin'), async (req, res, next) => {
  try {
    const [students, menu, complaints, requests, ratings, announcements] = await Promise.all([
      readJson('students.json', []),
      readJson('menu.json', { timings: {}, days: {} }),
      readJson('complaints.json', []),
      readJson('meal_requests.json', []),
      readJson('ratings.json', []),
      readJson('announcements.json', []),
    ]);

    const today = getTodayName();
    const todayMeals = menu.days?.[today] || {};
    const todayMealSummaries = MEAL_TYPES.map((meal) => ({
      meal,
      timing: todayMeals[meal]?.timing || menu.timings?.[meal] || '',
      itemCount: todayMeals[meal]?.items?.length || 0,
      items: (todayMeals[meal]?.items || []).map((i) => i.name),
    }));

    const pendingComplaints = complaints.filter(
      (c) => c.status === 'Submitted' || c.status === 'Under Review'
    ).length;

    const pendingRequests = requests.filter((r) => r.status === 'Pending').length;

    const avgRating =
      ratings.length > 0
        ? Number(
            (
              ratings.reduce((sum, r) => sum + Number(r.overall || 0), 0) / ratings.length
            ).toFixed(1)
          )
        : 0;

    return res.json({
      stats: {
        totalStudents: students.length,
        activeStudents: students.filter((s) => !s.disabled).length,
        todayDay: today,
        todayMealsCount: Object.keys(todayMeals).length,
        pendingComplaints,
        totalComplaints: complaints.length,
        pendingRequests,
        totalRequests: requests.length,
        averageFoodRating: avgRating,
        totalRatings: ratings.length,
      },
      todayMealSummaries,
      recentComplaints: complaints.slice(0, 5),
      recentRequests: requests.slice(0, 5),
      announcements: announcements.slice(0, 5),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
