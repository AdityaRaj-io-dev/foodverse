import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { BCRYPT_ROUNDS } from '../src/config.js';
import { ensureInitialStorage } from '../src/seed.js';
import { readJson, writeJson } from '../src/utils/jsonStore.js';

async function initAdmin() {
  await ensureInitialStorage();

  const systemInit = await readJson('system_init.json', { admin_initialized: false });
  const admins = await readJson('admins.json', []);

  if (systemInit?.admin_initialized || admins.length > 0) {
    console.error(
      'Initial admin setup is already completed and disabled. Refusing to create another initial admin.'
    );
    process.exit(1);
  }

  const name = String(process.env.INITIAL_ADMIN_NAME || 'Mess Administrator').trim();
  const username = String(process.env.INITIAL_ADMIN_USERNAME || '').trim();
  const email = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.INITIAL_ADMIN_PASSWORD || '');

  if (!username || !email) {
    console.error(
      'Missing required environment variables: INITIAL_ADMIN_USERNAME and INITIAL_ADMIN_EMAIL.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error(
      'INITIAL_ADMIN_PASSWORD must be provided via environment variable and be at least 8 characters long.'
    );
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const admin = {
    admin_id: `ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    name,
    username,
    email,
    password_hash: passwordHash,
    role: 'admin',
    disabled: false,
    created_at: new Date().toISOString(),
  };

  await writeJson('admins.json', [admin]);
  await writeJson('system_init.json', {
    admin_initialized: true,
    initialized_at: new Date().toISOString(),
  });

  console.log(`Initial admin "${username}" created. One-time initialization is now locked.`);
}

initAdmin().catch((err) => {
  console.error('Admin initialization failed:', err);
  process.exit(1);
});
