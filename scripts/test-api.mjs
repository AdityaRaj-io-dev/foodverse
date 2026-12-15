// End-to-end API verification script against a running backend server.
// Pass credentials via environment variables so no secrets live in source code:
//   TEST_ADMIN_USER, TEST_ADMIN_PASS, TEST_STUDENT_ID, TEST_STUDENT_PASS
const BASE = process.env.API_BASE || 'http://localhost:5000';
const ADMIN_USER = process.env.TEST_ADMIN_USER;
const ADMIN_PASS = process.env.TEST_ADMIN_PASS;
const STUDENT_ID = process.env.TEST_STUDENT_ID;
const STUDENT_PASS = process.env.TEST_STUDENT_PASS;

if (!ADMIN_USER || !ADMIN_PASS || !STUDENT_ID || !STUDENT_PASS) {
  console.error(
    'Set TEST_ADMIN_USER, TEST_ADMIN_PASS, TEST_STUDENT_ID, and TEST_STUDENT_PASS environment variables before running test-api.mjs.'
  );
  process.exit(1);
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }
  capture(res) {
    const setCookies = res.headers.getSetCookie?.() || [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const name = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (!val) this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }
  }
  header() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
}

async function req(jar, path, options = {}) {
  const { body, headers = {}, ...rest } = options;
  const isFormData = body instanceof FormData;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(jar && jar.header() ? { Cookie: jar.header() } : {}),
      ...headers,
    },
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  jar?.capture(res);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  console.log('1. Health check...');
  const health = await req(null, '/api/health');
  assert(health.status === 200 && health.data.ok, 'Health check failed');

  console.log('2. Unauthenticated guard...');
  const unauth = await req(null, '/api/menu');
  assert(unauth.status === 401, 'Expected 401 for unauthenticated /api/menu');

  console.log('3. Invalid credentials rejection...');
  const badLogin = await req(new CookieJar(), '/api/auth/student/login', {
    method: 'POST',
    body: { college_id: STUDENT_ID, password: 'WrongPassword!999' },
  });
  assert(badLogin.status === 401, 'Expected 401 for wrong password');

  console.log('4. Student login & sanitized profile...');
  const studentJar = new CookieJar();
  const stLogin = await req(studentJar, '/api/auth/student/login', {
    method: 'POST',
    body: { college_id: STUDENT_ID, password: STUDENT_PASS, remember_me: true },
  });
  assert(stLogin.status === 200, 'Student login failed');
  assert(!stLogin.data.user.password_hash, 'password_hash leaked in login response!');

  console.log('5. Fetch menu & today...');
  const menuRes = await req(studentJar, '/api/menu');
  assert(menuRes.status === 200 && menuRes.data.menu?.days?.Monday, 'Weekly menu missing');

  console.log('6. Food rating create + duplicate guard + update...');
  const testDate = '2026-12-10';
  const rate1 = await req(studentJar, '/api/ratings', {
    method: 'POST',
    body: {
      meal: 'Snacks',
      date: testDate,
      taste: 5,
      quality: 4,
      quantity: 5,
      overall: 5,
      feedback: 'Automated verification rating',
    },
  });
  assert(rate1.status === 201, `Rating create failed: ${JSON.stringify(rate1.data)}`);
  const ratingId = rate1.data.rating.rating_id;

  const rateDup = await req(studentJar, '/api/ratings', {
    method: 'POST',
    body: {
      meal: 'Snacks',
      date: testDate,
      taste: 4,
      quality: 4,
      quantity: 4,
      overall: 4,
    },
  });
  assert(rateDup.status === 409, 'Expected 409 duplicate rating prevention');

  const rateEdit = await req(studentJar, `/api/ratings/${ratingId}`, {
    method: 'PUT',
    body: {
      taste: 4,
      quality: 5,
      quantity: 5,
      overall: 5,
      feedback: 'Updated verification rating',
    },
  });
  assert(rateEdit.status === 200 && rateEdit.data.rating.quality === 5, 'Rating edit failed');

  console.log('7. Submit meal request...');
  const reqCreate = await req(studentJar, '/api/requests', {
    method: 'POST',
    body: {
      meal: 'Dinner',
      date: '2026-12-15',
      expected_arrival_time: '09:45 PM',
      message: 'Verification late arrival',
    },
  });
  assert(reqCreate.status === 201, 'Meal request creation failed');
  const requestId = reqCreate.data.request.request_id;

  console.log('8. Submit complaint with valid 1x1 PNG...');
  const pngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082',
    'hex'
  );
  const cmpForm = new FormData();
  cmpForm.append('category', 'Food quality');
  cmpForm.append('description', 'Verification complaint with valid PNG attachment.');
  cmpForm.append('image1', new Blob([pngBytes], { type: 'image/png' }), 'test.png');

  const cmpCreate = await req(studentJar, '/api/complaints', {
    method: 'POST',
    body: cmpForm,
  });
  assert(
    cmpCreate.status === 201 && cmpCreate.data.complaint.images.length === 1,
    `Complaint upload failed: ${JSON.stringify(cmpCreate.data)}`
  );
  const complaintId = cmpCreate.data.complaint.complaint_id;

  console.log('9. Admin login & RBAC verification...');
  const studentAdminBlock = await req(studentJar, '/api/admin/overview');
  assert(studentAdminBlock.status === 403, 'Student must get 403 on admin routes');

  const adminJar = new CookieJar();
  const admLogin = await req(adminJar, '/api/auth/admin/login', {
    method: 'POST',
    body: { identifier: ADMIN_USER, password: ADMIN_PASS, remember_me: false },
  });
  assert(admLogin.status === 200, 'Admin login failed');

  const adminStudentBlock = await req(adminJar, '/api/moods', {
    method: 'POST',
    body: { mood: 'loved', meal: 'Lunch', date: '2026-12-14' },
  });
  assert(adminStudentBlock.status === 403, 'Admin must not be treated as student on student-only routes');

  const overview = await req(adminJar, '/api/admin/overview');
  assert(overview.status === 200, 'Admin overview failed');

  console.log('10. Admin menu CRUD...');
  const addItem = await req(adminJar, '/api/menu/Monday/Breakfast/items', {
    method: 'POST',
    body: { name: 'Verification Poha', category: 'Hot Breakfast', description: 'Verification dish' },
  });
  assert(addItem.status === 201, 'Admin add menu item failed');
  const itemId = addItem.data.item.item_id;

  const delItem = await req(adminJar, `/api/menu/Monday/Breakfast/items/${itemId}`, {
    method: 'DELETE',
  });
  assert(delItem.status === 200, 'Admin delete menu item failed');

  console.log('11. Admin approve request & resolve complaint -> student notifications...');
  const approveReq = await req(adminJar, `/api/requests/${requestId}`, {
    method: 'PATCH',
    body: { status: 'Approved', admin_note: 'Saved at Counter 1' },
  });
  assert(approveReq.status === 200, 'Admin approve request failed');

  const resolveCmp = await req(adminJar, `/api/complaints/${complaintId}`, {
    method: 'PATCH',
    body: { status: 'Resolved', admin_response: 'Issue verified and resolved' },
  });
  assert(resolveCmp.status === 200, 'Admin resolve complaint failed');

  const notifs = await req(studentJar, '/api/notifications');
  assert(notifs.status === 200 && notifs.data.unreadCount >= 1, 'Student did not receive notifications');

  console.log('12. Logout & session invalidation...');
  const logoutRes = await req(studentJar, '/api/auth/logout', { method: 'POST' });
  assert(logoutRes.status === 200, 'Logout failed');

  const afterLogout = await req(studentJar, '/api/menu');
  assert(afterLogout.status === 401, 'Session must be invalidated after logout');

  console.log('ALL PRODUCTION AUTH & WORKFLOW TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
