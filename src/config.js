import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

export const PORT = Number(process.env.PORT) || 5000;
export const NODE_ENV = process.env.NODE_ENV || 'development';
export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
export const SESSION_COOKIE_NAME = 'mess_session';
export const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS) || 24;
export const REMEMBER_ME_DAYS = Number(process.env.REMEMBER_ME_DAYS) || 14;
export const UPLOAD_MAX_SIZE_BYTES = (Number(process.env.UPLOAD_MAX_SIZE_MB) || 5) * 1024 * 1024;
export const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 12;
export const ALLOW_STUDENT_REGISTRATION = process.env.ALLOW_STUDENT_REGISTRATION !== 'false';

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

export const DEFAULT_MEAL_TIMINGS = {
  Breakfast: '07:30 AM - 09:30 AM',
  Lunch: '12:00 PM - 02:30 PM',
  Snacks: '04:30 PM - 06:30 PM',
  Dinner: '07:30 PM - 09:30 PM',
};

export const COMPLAINT_CATEGORIES = [
  'Food quality',
  'Food quantity',
  'Hygiene',
  'Undercooked food',
  'Late food service',
  'Wrong menu',
  'Other',
];

export const COMPLAINT_STATUSES = ['Submitted', 'Under Review', 'Resolved', 'Rejected'];
export const REQUEST_STATUSES = ['Pending', 'Approved', 'Rejected', 'Completed'];
