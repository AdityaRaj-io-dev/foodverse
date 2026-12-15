import fs from 'fs/promises';
import path from 'path';
import { DATA_DIR, DEFAULT_MEAL_TIMINGS } from './config.js';
import { ensureDirectories, writeJson } from './utils/jsonStore.js';

async function fileExists(filename) {
  try {
    await fs.access(path.join(DATA_DIR, filename));
    return true;
  } catch {
    return false;
  }
}

function buildItem(id, name, category, description, image = '') {
  return {
    item_id: id,
    name,
    category,
    description,
    image,
  };
}

function buildInitialWeeklyMenu() {
  return {
    timings: { ...DEFAULT_MEAL_TIMINGS },
    days: {
      Monday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('mon-b-1', 'Kulcha', 'Hot Breakfast', 'Soft oven-baked stuffed kulcha'),
            buildItem('mon-b-2', 'Chole', 'Accompaniment', 'Spiced chickpea curry'),
            buildItem('mon-b-3', 'Tea', 'Beverage', 'Fresh brewed masala chai'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('mon-l-1', 'Chapathi', 'Indian Bread', 'Whole wheat phulka chapathi'),
            buildItem('mon-l-2', 'Aloo Methi', 'Veg', 'Fenugreek leaves sautéed with diced potatoes'),
            buildItem('mon-l-3', 'Cooked Rice', 'Rice', 'Steamed long-grain white rice'),
            buildItem('mon-l-4', 'Chana Dal', 'Dal', 'Tempered split Bengal gram dal'),
            buildItem('mon-l-5', 'Salad & Pickle', 'Sides', 'Fresh cucumber-onion salad and mango pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('mon-s-1', 'Samosa', 'Snacks', 'Crispy spiced potato-filled pastry'),
            buildItem('mon-s-2', 'Imli Ki Chutney', 'Accompaniment', 'Sweet & tangy tamarind chutney'),
            buildItem('mon-s-3', 'Tea', 'Beverage', 'Hot evening chai'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('mon-d-1', 'Chapathi', 'Indian Bread', 'Soft wheat chapathis'),
            buildItem('mon-d-2', 'Lauki Kofta', 'Veg', 'Bottle gourd dumplings in rich tomato gravy'),
            buildItem('mon-d-3', 'Cooked Rice', 'Rice', 'Steamed rice'),
            buildItem('mon-d-4', 'Mix Daal', 'Dal', 'Slow-simmered five-lentil tadka dal'),
            buildItem('mon-d-5', 'Salad & Pickle', 'Sides', 'Green salad & mixed pickle'),
          ],
        },
      },
      Tuesday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('tue-b-1', 'Dal Paratha', 'Hot Breakfast', 'Pan-roasted lentil stuffed paratha'),
            buildItem('tue-b-2', 'Green Chutney', 'Accompaniment', 'Mint and coriander chutney'),
            buildItem('tue-b-3', 'Tea', 'Beverage', 'Hot milk tea'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('tue-l-1', 'Chapathi', 'Indian Bread', 'Whole wheat chapathi'),
            buildItem('tue-l-2', 'Aloo Gobi (Dry)', 'Veg', 'Roasted cauliflower and potato sabzi'),
            buildItem('tue-l-3', 'Jeera Rice', 'Rice', 'Cumin-tempered basmati rice'),
            buildItem('tue-l-4', 'Mix Dal', 'Dal', 'Yellow and black lentil tadka'),
            buildItem('tue-l-5', 'Onion Salad & Pickle', 'Sides', 'Sliced onions with lemon and pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('tue-s-1', 'Soya Cutlet', 'Snacks', 'Crispy protein-rich soya vegetable patties'),
            buildItem('tue-s-2', 'Ketchup', 'Accompaniment', 'Tomato ketchup'),
            buildItem('tue-s-3', 'Tea', 'Beverage', 'Evening tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('tue-d-1', 'Poori', 'Indian Bread', 'Puffed golden whole wheat poori'),
            buildItem('tue-d-2', 'Chola', 'Veg', 'Punjabi-style chickpea curry'),
            buildItem('tue-d-3', 'Jeera Rice', 'Rice', 'Fragrant cumin rice'),
            buildItem('tue-d-4', 'Salad & Pickle', 'Sides', 'Fresh salad and pickle'),
            buildItem('tue-d-5', 'Kheer / Halwa', 'Dessert', 'Traditional creamy rice kheer or suji halwa'),
          ],
        },
      },
      Wednesday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('wed-b-1', 'Pav Bhaji', 'Hot Breakfast', 'Buttered pav with spiced mixed vegetable bhaji'),
            buildItem('wed-b-2', 'Tea', 'Beverage', 'Hot morning chai'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('wed-l-1', 'Chapathi', 'Indian Bread', 'Freshly made chapathi'),
            buildItem('wed-l-2', 'Aloo Baigan Ki Subji', 'Veg', 'Homestyle brinjal and potato curry'),
            buildItem('wed-l-3', 'Cooked Rice', 'Rice', 'Steamed white rice'),
            buildItem('wed-l-4', 'Rajma', 'Dal', 'Slow-cooked red kidney beans curry'),
            buildItem('wed-l-5', 'Salad & Pickle', 'Sides', 'Fresh salad and pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('wed-s-1', 'Veg Macaroni', 'Snacks', 'Indian-style masala macaroni with veggies'),
            buildItem('wed-s-2', 'Tea', 'Beverage', 'Evening tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('wed-d-1', 'Chapathi', 'Indian Bread', 'Soft wheat chapathi'),
            buildItem('wed-d-2', 'Mix Veg Curry', 'Veg', 'Seasonal vegetables in mild spiced gravy'),
            buildItem('wed-d-3', 'Cooked Rice', 'Rice', 'Steamed rice'),
            buildItem('wed-d-4', 'Dal Makhni', 'Dal', 'Creamy slow-simmered black lentils'),
            buildItem('wed-d-5', 'Salad & Pickle', 'Sides', 'Green salad and pickle'),
          ],
        },
      },
      Thursday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('thu-b-1', 'Cheela', 'Hot Breakfast', 'Savory besan gram-flour pancakes with herbs'),
            buildItem('thu-b-2', 'Green Chutney', 'Accompaniment', 'Fresh mint-coriander chutney'),
            buildItem('thu-b-3', 'Tea', 'Beverage', 'Morning tea'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('thu-l-1', 'Chapathi', 'Indian Bread', 'Wheat chapathi'),
            buildItem('thu-l-2', 'Aloo Jeera', 'Veg', 'Cumin-roasted baby potatoes'),
            buildItem('thu-l-3', 'Cooked Rice', 'Rice', 'Steamed white rice'),
            buildItem('thu-l-4', 'Kadi Pakoda', 'Dal', 'Tangy yogurt curry with gram-flour fritters'),
            buildItem('thu-l-5', 'Salad & Pickle', 'Sides', 'Salad and pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('thu-s-1', 'Bread Pakoda', 'Snacks', 'Crispy gram-flour battered stuffed bread fritters'),
            buildItem('thu-s-2', 'Green Chutney', 'Accompaniment', 'Mint chutney'),
            buildItem('thu-s-3', 'Tea', 'Beverage', 'Hot tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('thu-d-1', 'Tandoori Roti', 'Indian Bread', 'Clay-oven baked tandoori roti'),
            buildItem('thu-d-2', 'Kadai Paneer', 'Veg', 'Cottage cheese cubes tossed with bell peppers & spices'),
            buildItem('thu-d-3', 'Cooked Rice', 'Rice', 'Steamed rice'),
            buildItem('thu-d-4', 'Mix Dal', 'Dal', 'Tempered mixed lentils'),
            buildItem('thu-d-5', 'Salad & Pickle', 'Sides', 'Onion salad & pickle'),
          ],
        },
      },
      Friday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('fri-b-1', 'Aloo Paratha', 'Hot Breakfast', 'Stuffed spiced potato paratha with butter'),
            buildItem('fri-b-2', 'Curd', 'Accompaniment', 'Fresh chilled plain curd'),
            buildItem('fri-b-3', 'Tea', 'Beverage', 'Morning tea'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('fri-l-1', 'Veg Biryani / Veg Pulao', 'Rice', 'Aromatic spiced basmati rice with mixed veggies'),
            buildItem('fri-l-2', 'Cooked Rice', 'Rice', 'Plain steamed rice'),
            buildItem('fri-l-3', 'Boondi Raita', 'Accompaniment', 'Roasted cumin yogurt with crispy boondi'),
            buildItem('fri-l-4', 'Salad & Pickle', 'Sides', 'Fresh salad & pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('fri-s-1', 'Chowmein', 'Snacks', 'Wok-tossed vegetable hakka noodles'),
            buildItem('fri-s-2', 'Tea', 'Beverage', 'Evening tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('fri-d-1', 'Chapathi', 'Indian Bread', 'Soft wheat chapathi'),
            buildItem('fri-d-2', 'Aloo Palak', 'Veg', 'Spinach puree simmered with potatoes'),
            buildItem('fri-d-3', 'Cooked Rice', 'Rice', 'Steamed white rice'),
            buildItem('fri-d-4', 'Punjabi Dal', 'Dal', 'Rich garlic-tadka Punjabi dal'),
            buildItem('fri-d-5', 'Salad & Pickle', 'Sides', 'Salad & pickle'),
          ],
        },
      },
      Saturday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('sat-b-1', 'Puri / Idli', 'Hot Breakfast', 'Steamed soft idlis or golden puffed puris'),
            buildItem('sat-b-2', 'Aloo Ki Subji / Sambar & Chutney', 'Accompaniment', 'Homestyle aloo sabzi with sambar & coconut chutney'),
            buildItem('sat-b-3', 'Tea', 'Beverage', 'Morning tea'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('sat-l-1', 'Chapathi', 'Indian Bread', 'Wheat chapathi'),
            buildItem('sat-l-2', 'Mix Veg Curry with Mushroom', 'Veg', 'Rich curry with button mushrooms & veggies'),
            buildItem('sat-l-3', 'Cooked Rice', 'Rice', 'Steamed white rice'),
            buildItem('sat-l-4', 'Lal Masoor Dal', 'Dal', 'Red lentil tadka dal'),
            buildItem('sat-l-5', 'Salad & Pickle', 'Sides', 'Fresh salad & pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('sat-s-1', 'Veg Sandwich', 'Snacks', 'Toasted vegetable sandwich with mint spread'),
            buildItem('sat-s-2', 'Ketchup', 'Accompaniment', 'Tomato ketchup'),
            buildItem('sat-s-3', 'Tea', 'Beverage', 'Evening tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('sat-d-1', 'Chapathi', 'Indian Bread', 'Wheat chapathi'),
            buildItem('sat-d-2', 'Aloo Mattar', 'Veg', 'Green peas & potato gravy'),
            buildItem('sat-d-3', 'Veg Fried Rice', 'Rice', 'Stir-fried vegetable rice'),
            buildItem('sat-d-4', 'Veg Manchurian', 'Veg', 'Crispy vegetable dumplings in savory Manchurian sauce'),
          ],
        },
      },
      Sunday: {
        Breakfast: {
          timing: DEFAULT_MEAL_TIMINGS.Breakfast,
          special_note: '',
          items: [
            buildItem('sun-b-1', 'Aloo Bread Sandwich / Poha', 'Hot Breakfast', 'Spiced potato sandwich or flattened rice poha with peanuts'),
            buildItem('sun-b-2', 'Tea', 'Beverage', 'Hot Sunday morning tea'),
          ],
        },
        Lunch: {
          timing: DEFAULT_MEAL_TIMINGS.Lunch,
          special_note: '',
          items: [
            buildItem('sun-l-1', 'Bhature', 'Indian Bread', 'Fluffy golden fried leavened bhature'),
            buildItem('sun-l-2', 'Chole', 'Veg', 'Tangy Amritsari spiced chickpeas'),
            buildItem('sun-l-3', 'Cooked Rice', 'Rice', 'Steamed rice'),
            buildItem('sun-l-4', 'Boondi Raitha & Fried Mirchi', 'Accompaniment', 'Spiced yogurt raita with salted green chilies'),
            buildItem('sun-l-5', 'Salad & Pickle', 'Sides', 'Onion rings & pickle'),
          ],
        },
        Snacks: {
          timing: DEFAULT_MEAL_TIMINGS.Snacks,
          special_note: '',
          items: [
            buildItem('sun-s-1', 'Panipuri', 'Snacks', 'Crispy puris with spicy mint pani and potato-chickpea filling'),
            buildItem('sun-s-2', 'Tea', 'Beverage', 'Evening tea'),
          ],
        },
        Dinner: {
          timing: DEFAULT_MEAL_TIMINGS.Dinner,
          special_note: '',
          items: [
            buildItem('sun-d-1', 'Chapathi', 'Indian Bread', 'Soft wheat chapathi'),
            buildItem('sun-d-2', 'Aloo Gobi Gravy', 'Veg', 'Cauliflower & potatoes in spiced onion-tomato gravy'),
            buildItem('sun-d-3', 'Cooked Rice', 'Rice', 'Steamed rice'),
            buildItem('sun-d-4', 'Arahar Ki Dal', 'Dal', 'Yellow pigeon pea dal with ghee tadka'),
            buildItem('sun-d-5', 'Salad & Pickle', 'Sides', 'Salad & pickle'),
            buildItem('sun-d-6', 'Gulab Jamun', 'Dessert', 'Warm cardamom-scented khoya dumplings in sugar syrup'),
          ],
        },
      },
    },
  };
}

// Ensures required JSON storage files exist without creating fake users, passwords, or stats
export async function ensureInitialStorage() {
  await ensureDirectories();

  const emptyArrays = [
    'students.json',
    'admins.json',
    'authorized_roster.json',
    'registration_requests.json',
    'ratings.json',
    'announcements.json',
    'specials.json',
    'moods.json',
    'meal_requests.json',
    'complaints.json',
    'notifications.json',
    'password_resets.json',
    'sessions.json',
  ];

  let initialized = false;

  for (const file of emptyArrays) {
    if (!(await fileExists(file))) {
      await writeJson(file, []);
      initialized = true;
    }
  }

  if (!(await fileExists('menu.json'))) {
    await writeJson('menu.json', buildInitialWeeklyMenu());
    initialized = true;
  }

  return initialized;
}
