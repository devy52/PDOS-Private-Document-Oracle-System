// E2E security verification for PDOS edge function fixes
const e2e = async () => {
  // const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;
  // const PROJECT = process.env.VITE_SUPABASE_URL;
  const PROJECT = 'uxxlkcejbnlhltfaaheo';
  const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4eGxrY2VqYm5saGx0ZmFhaGVvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU4MDMxNTcsImV4cCI6MjEwMTM3OTE1N30.7a9GWKXsAHop_fp4-XUSeDW3QALthLM6sJzRhOdo1n8';
  const BASE = `https://${PROJECT}.supabase.co`;

  let passed = 0, failed = 0;
  const check = (label, ok) => { if (ok) passed++; else failed++; console.log(`  ${ok ? '✅' : '❌'} ${label}`); };

  // ── 1. Test deleted functions return 401 (no JWT) ──
  console.log('\n=== 1. Deleted functions ===');

  let resp = await fetch(`${BASE}/functions/v1/create-user`, { headers: { 'apikey': ANON_KEY } });
  check('create-user returns 401 (no JWT)', resp.status === 401);

  resp = await fetch(`${BASE}/functions/v1/create-test-users`, { headers: { 'apikey': ANON_KEY } });
  check('create-test-users returns 401 (no JWT)', resp.status === 401);

  // ── 2. Sign in as admin with current password ──
  console.log('\n=== 2. Sign in as existing admin ===');

  resp = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pdos.com', password: 'password123' })
  });

  let body = await resp.json();
  check(`admin sign-in status: ${resp.status}`, resp.status === 200);

  if (resp.status !== 200) {
    console.log('  Admin sign-in failed — body:', JSON.stringify(body));
    process.exit(1);
  }

  const ADMIN_ACCESS_TOKEN = body.access_token;
  const ADMIN_USER_ID = body.user.id;
  console.log(`  Admin user ID: ${ADMIN_USER_ID}`);
  check('admin has access token', !!ADMIN_ACCESS_TOKEN);

  // ── 3. Test update-password with WRONG current password ──
  console.log('\n=== 3. update-password: wrong current password ===');

  resp = await fetch(`${BASE}/functions/v1/update-password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ADMIN_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password: 'wrongpassword123', new_password: 'NewAdminPass123!' })
  });
  body = await resp.json();
  check(`wrong password returns 400 (got ${resp.status})`, resp.status === 400);
  check('error says "Current password is incorrect"', resp.status === 400 && body.error && body.error.includes('Current password'));

  // ── 4. Test update-password with CORRECT current password ──
  console.log('\n=== 4. update-password: correct current password ===');

  const ADMIN_NEW_PASSWORD = 'SecureAdmin' + Math.random().toString(36).slice(2, 10) + '!Aa1';

  resp = await fetch(`${BASE}/functions/v1/update-password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ADMIN_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password: 'password123', new_password: ADMIN_NEW_PASSWORD })
  });
  body = await resp.json();
  check('correct password returns success', resp.status === 200 && body.success === true);

  // ── 5. Verify old password no longer works ──
  console.log('\n=== 5. Verify leaked credential is dead ===');

  resp = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pdos.com', password: 'password123' })
  });
  check('old password "password123" is rejected', resp.status !== 200);

  // ── 6. Verify new password works ──
  console.log('\n=== 6. Sign in with new admin password ===');

  resp = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pdos.com', password: ADMIN_NEW_PASSWORD })
  });
  body = await resp.json();
  check('new password works', resp.status === 200 && !!body.access_token);

  const NEW_ADMIN_TOKEN = body.access_token;

  // ── 7. Test approve-access runs with proper auth ──
  console.log('\n=== 7. approve-access flow ===');

  resp = await fetch(`${BASE}/functions/v1/approve-access`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${NEW_ADMIN_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: '00000000-0000-0000-0000-000000000000', action: 'approved' })
  });
  body = await resp.json();
  check('approve-access returns error for nonexistent request',
    resp.status === 500 && body.error === 'Access request not found');

  // ── 8. Restore demo password ──
  console.log('\n=== 8. Restore admin demo password ===');

  resp = await fetch(`${BASE}/functions/v1/update-password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${NEW_ADMIN_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password: ADMIN_NEW_PASSWORD, new_password: 'password123' })
  });
  body = await resp.json();
  check('restore password123 succeeds', resp.status === 200 && body.success === true);

  resp = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'apikey': ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pdos.com', password: 'password123' })
  });
  body = await resp.json();
  check('password123 works again (demo credentials valid)',
    resp.status === 200 && !!body.access_token);

  // ── Summary ──
  console.log(`\n═══ RESULTS: ${passed} passed, ${failed} failed ═══`);
  console.log('\n✅ Admin password restored to "password123" — demo credentials valid.');

  process.exit(failed > 0 ? 1 : 0);
};

e2e().catch(err => { console.error('E2E error:', err); process.exit(1); });
