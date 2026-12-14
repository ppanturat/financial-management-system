#!/usr/bin/env node
// Role check: logs in as an Admin and two Users and checks what each role may and may not do.
// It tests permissions, the status rules (DRAFT -> SUBMITTED -> APPROVED/REJECTED), totals,
// validation errors, the invoice cap, notifications and activity logs, then prints PASS or FAIL.
//
//   node scripts/role-check.mjs                            # against http://localhost:3001
//   BASE_URL=https://your-backend.vercel.app node scripts/role-check.mjs
//
// Needs the sample data (npm run db:seed:sample). It CREATES a few documents named
// "Role Check Co." and approved documents are locked, so run it on a test or demo database.
// Uses only Node built-ins (fetch, process.loadEnvFile). No packages.
//
// Reads backend/.env if it exists (values already set in the shell win), so it uses the same
// SEED_SAMPLE_PASSWORD as npm run db:seed:sample. Password order: SAMPLE_PASSWORD, then
// SEED_SAMPLE_PASSWORD, then Sample-Pass-123. Empty values are ignored.

try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const BASE = (process.env.BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const PASSWORD = process.env.SAMPLE_PASSWORD || process.env.SEED_SAMPLE_PASSWORD || 'Sample-Pass-123';
const ACCOUNTS = {
  admin: { email: process.env.ADMIN_EMAIL || 'somying@sample.example', password: process.env.ADMIN_PASSWORD || PASSWORD },
  user: { email: 'somchai@sample.example', password: PASSWORD },
  other: { email: 'malee@sample.example', password: PASSWORD },
};

const results = [];
let currentGroup = '';
const group = (name) => {
  currentGroup = name;
  console.log(`\n${name}`);
};

function record(name, ok, detail = '') {
  results.push({ group: currentGroup, name, ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   <- ${detail}`}`);
}

/** A route that is not built yet answers "Cannot GET /path". That is a SKIP, not a failure. */
const isNotBuilt = (res) => res.status === 404 && /^Cannot (GET|POST|PUT|PATCH|DELETE) /.test(String(res.json?.message ?? ''));
const skipped = [];
function skip(name, why) {
  skipped.push({ group: currentGroup, name, why });
  console.log(`  SKIP  ${name}   (${why})`);
}

async function call(token, method, path, body) {
  const started = performance.now();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, json, ms: performance.now() - started };
}

/** Records PASS when the HTTP status is the expected one (or one of several). */
async function expectStatus(name, promise, expected) {
  const res = await promise;
  if (isNotBuilt(res)) {
    skip(name, 'route not built yet');
    return res;
  }
  const list = Array.isArray(expected) ? expected : [expected];
  record(name, list.includes(res.status), `expected ${list.join(' or ')}, got ${res.status} ${JSON.stringify(res.json)?.slice(0, 140) ?? ''}`);
  return res;
}

const check = (name, cond, detail = '') => record(name, Boolean(cond), detail);

async function login(who) {
  const res = await call(null, 'POST', '/auth/login', ACCOUNTS[who]);
  if (res.status !== 200) throw new Error(`Cannot log in as ${who} (${ACCOUNTS[who].email}): HTTP ${res.status}. Run "npm run db:seed:sample" first.`);
  return { token: res.json.accessToken, user: res.json.user };
}

const dayOffset = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const quotationBody = (extra = {}) => ({
  customerName: 'Role Check Co.',
  issueDate: dayOffset(0),
  validUntil: dayOffset(30),
  customerAddress: '1 Test Road, Bangkok',
  customerContact: 'rolecheck@example.com',
  vatRate: '7.00',
  items: [
    { description: 'Item A', quantity: '2', unitPrice: '1500.00' },
    { description: 'Item B', quantity: '1', unitPrice: '999.99' },
  ],
  ...extra,
});

async function main() {
  console.log(`Role check against ${BASE}`);
  const health = await call(null, 'GET', '/health').catch(() => null);
  if (!health || health.status !== 200) throw new Error(`Backend is not reachable at ${BASE}/health`);

  const admin = await login('admin');
  const user = await login('user');
  const other = await login('other');

  // ------------------------------------------------------------------
  group('1. Login and tokens');
  await expectStatus('wrong password is rejected (401)', call(null, 'POST', '/auth/login', { email: ACCOUNTS.user.email, password: 'wrong-password' }), 401);
  await expectStatus('unknown email is rejected (401)', call(null, 'POST', '/auth/login', { email: 'nobody@example.com', password: 'whatever123' }), 401);
  await expectStatus('no token on a protected route (401)', call(null, 'GET', '/quotation'), 401);
  await expectStatus('garbage token (401)', call('not-a-token', 'GET', '/quotation'), 401);
  check('User logs in with role USER', user.user.role === 'USER', user.user.role);
  check('Admin logs in with role ADMIN', admin.user.role === 'ADMIN', admin.user.role);
  const me = await call(user.token, 'GET', '/auth/me');
  check('GET /auth/me returns the logged-in user', me.status === 200 && me.json?.email === ACCOUNTS.user.email);
  check('login response never contains a password hash', !JSON.stringify(user.user).toLowerCase().includes('hash'));

  // ------------------------------------------------------------------
  group('2. User: what a User may NOT do');
  await expectStatus('User cannot list users (403)', call(user.token, 'GET', '/users'), 403);
  await expectStatus('User cannot create users (403)', call(user.token, 'POST', '/users', { name: 'X', email: 'x@example.com', password: 'password123', role: 'ADMIN' }), 403);
  await expectStatus('User cannot read activity logs (403)', call(user.token, 'GET', '/activity-logs'), 403);
  await expectStatus('User cannot change company settings (403)', call(user.token, 'PATCH', '/settings/company', { companyName: 'Hacked' }), 403);
  const settingsAsUser = await call(user.token, 'GET', '/settings/company');
  check('User can read company settings (needed for PDFs)', settingsAsUser.status === 200 && 'companyName' in (settingsAsUser.json ?? {}));

  // ------------------------------------------------------------------
  group('3. User: sees only their own documents');
  const mine = await call(user.token, 'GET', '/quotation?pageSize=100');
  check('User gets a quotation list', mine.status === 200 && Array.isArray(mine.json?.data), String(mine.status));
  check('every quotation in the list was created by this User', (mine.json?.data ?? []).every((q) => q.createdBy?.id === user.user.id));
  const adminList = await call(admin.token, 'GET', '/quotation?pageSize=100');
  const ownerIds = new Set((adminList.json?.data ?? []).map((q) => q.createdBy?.id));
  check('Admin sees documents of several owners', ownerIds.size >= 2, `owners: ${ownerIds.size}`);
  const othersQuotation = (adminList.json?.data ?? []).find((q) => q.createdBy?.id === other.user.id);
  if (othersQuotation) {
    await expectStatus("User cannot open another User's quotation (403 or 404)", call(user.token, 'GET', `/quotation/${othersQuotation.id}`), [403, 404]);
    await expectStatus("User cannot edit another User's quotation (403 or 404)", call(user.token, 'PUT', `/quotation/${othersQuotation.id}`, quotationBody()), [403, 404]);
    await expectStatus("User cannot delete another User's quotation (403 or 404)", call(user.token, 'DELETE', `/quotation/${othersQuotation.id}`), [403, 404]);
    await expectStatus('Admin can open any quotation (200)', call(admin.token, 'GET', `/quotation/${othersQuotation.id}`), 200);
  } else {
    record("another User's quotation exists (needs sample data)", false, 'run npm run db:seed:sample');
  }
  const othersInvoice = ((await call(admin.token, 'GET', '/invoice?pageSize=100')).json?.data ?? []).find((i) => i.createdBy?.id === other.user.id);
  if (othersInvoice) {
    await expectStatus("User cannot open another User's invoice (403 or 404)", call(user.token, 'GET', `/invoice/${othersInvoice.id}`), [403, 404]);
  }

  // ------------------------------------------------------------------
  group('4. Create a quotation: totals and validation');
  const created = await call(user.token, 'POST', '/quotation', quotationBody());
  check('User creates a quotation (201)', created.status === 201, `${created.status} ${JSON.stringify(created.json)?.slice(0, 140)}`);
  const q = created.json;
  check('new quotation starts as DRAFT', q?.status === 'DRAFT', q?.status);
  check('number looks like Q-YYYYMMDD-####', /^Q-\d{8}-\d{4}$/.test(q?.number ?? ''), q?.number);
  // 2 x 1500.00 + 1 x 999.99 = 3999.99 ; VAT 7% = 280.00 ; total 4279.99
  check('subtotal is calculated by the backend (3999.99)', q?.subtotal === '3999.99', q?.subtotal);
  check('VAT is calculated by the backend (280.00)', q?.vatAmount === '280.00', q?.vatAmount);
  check('total is calculated by the backend (4279.99)', q?.total === '4279.99', q?.total);
  check('line numbers are 1 and 2', q?.items?.map((i) => i.lineNo).join(',') === '1,2');
  await expectStatus('client-sent totals are refused (400)', call(user.token, 'POST', '/quotation', quotationBody({ total: '1.00' })), 400);
  await expectStatus('no items is refused (400)', call(user.token, 'POST', '/quotation', quotationBody({ items: [] })), 400);
  await expectStatus('negative quantity is refused (400)', call(user.token, 'POST', '/quotation', quotationBody({ items: [{ description: 'x', quantity: '-1', unitPrice: '10.00' }] })), 400);
  await expectStatus('missing customer name is refused (400)', call(user.token, 'POST', '/quotation', quotationBody({ customerName: '' })), 400);
  await expectStatus('unknown quotation id (404)', call(user.token, 'GET', '/quotation/00000000-0000-4000-8000-000000000000'), 404);
  await expectStatus('invalid id format is refused (400 or 404)', call(user.token, 'GET', '/quotation/not-a-uuid'), [400, 404]);

  // ------------------------------------------------------------------
  group('5. Approval flow: DRAFT -> SUBMITTED -> APPROVED');
  const edited = await call(user.token, 'PUT', `/quotation/${q.id}`, quotationBody({ notes: 'edited in draft' }));
  check('owner can edit a DRAFT (200)', edited.status === 200, String(edited.status));
  await expectStatus('Admin cannot approve a DRAFT (409)', call(admin.token, 'PUT', `/quotation/${q.id}/approve`), 409);
  const submitted = await call(user.token, 'PUT', `/quotation/${q.id}/submit`);
  check('owner submits (200) -> SUBMITTED', submitted.status === 200 && submitted.json?.status === 'SUBMITTED', `${submitted.status} ${submitted.json?.status}`);
  await expectStatus('owner cannot edit a SUBMITTED quotation (409)', call(user.token, 'PUT', `/quotation/${q.id}`, quotationBody()), 409);
  await expectStatus('owner cannot delete a SUBMITTED quotation (409)', call(user.token, 'DELETE', `/quotation/${q.id}`), 409);
  await expectStatus('User cannot approve their own quotation (403)', call(user.token, 'PUT', `/quotation/${q.id}/approve`), 403);
  await expectStatus('another User cannot approve it either (403)', call(other.token, 'PUT', `/quotation/${q.id}/approve`), 403);
  await expectStatus('User cannot reject (403)', call(user.token, 'PUT', `/quotation/${q.id}/reject`, { reason: 'no' }), 403);
  const approved = await call(admin.token, 'PUT', `/quotation/${q.id}/approve`);
  check('Admin approves (200) -> APPROVED', approved.status === 200 && approved.json?.status === 'APPROVED', `${approved.status} ${approved.json?.status}`);
  check('approver is recorded', approved.json?.approvedBy?.id === admin.user.id);
  await expectStatus('APPROVED quotation is locked: edit (409)', call(user.token, 'PUT', `/quotation/${q.id}`, quotationBody()), 409);
  await expectStatus('APPROVED quotation is locked: delete (409)', call(user.token, 'DELETE', `/quotation/${q.id}`), 409);
  await expectStatus('APPROVED quotation cannot be rejected (409)', call(admin.token, 'PUT', `/quotation/${q.id}/reject`, { reason: 'late' }), 409);
  await expectStatus('Admin cannot edit it either (403 or 409)', call(admin.token, 'PUT', `/quotation/${q.id}`, quotationBody()), [403, 409]);

  // ------------------------------------------------------------------
  group('6. Reject, edit and resubmit');
  const r1 = (await call(user.token, 'POST', '/quotation', quotationBody({ customerName: 'Role Check Co. (reject)' }))).json;
  await call(user.token, 'PUT', `/quotation/${r1.id}/submit`);
  await expectStatus('reject without a reason is refused (400)', call(admin.token, 'PUT', `/quotation/${r1.id}/reject`, {}), 400);
  const rejected = await call(admin.token, 'PUT', `/quotation/${r1.id}/reject`, { reason: 'Please add the delivery date.' });
  check('Admin rejects with a reason (200) -> REJECTED', rejected.status === 200 && rejected.json?.status === 'REJECTED', `${rejected.status} ${rejected.json?.status}`);
  check('reject reason is stored', rejected.json?.rejectReason === 'Please add the delivery date.');
  const fixed = await call(user.token, 'PUT', `/quotation/${r1.id}`, quotationBody({ notes: 'delivery date added' }));
  check('owner can edit a REJECTED quotation (200)', fixed.status === 200, String(fixed.status));
  const resub = await call(user.token, 'PUT', `/quotation/${r1.id}/submit`);
  check('owner can resubmit a REJECTED quotation (200)', resub.status === 200 && resub.json?.status === 'SUBMITTED', String(resub.status));
  const draft = (await call(user.token, 'POST', '/quotation', quotationBody({ customerName: 'Role Check Co. (delete)' }))).json;
  await expectStatus('owner can delete a DRAFT (204)', call(user.token, 'DELETE', `/quotation/${draft.id}`), 204);
  await expectStatus('deleted quotation is gone (404)', call(user.token, 'GET', `/quotation/${draft.id}`), 404);
  const adminDraft = (await call(other.token, 'POST', '/quotation', quotationBody({ customerName: 'Role Check Co. (admin edit)' }))).json;
  await expectStatus("Admin cannot edit another user's DRAFT (403)", call(admin.token, 'PUT', `/quotation/${adminDraft.id}`, quotationBody()), 403);
  await expectStatus("Admin cannot delete another user's DRAFT (403)", call(admin.token, 'DELETE', `/quotation/${adminDraft.id}`), 403);
  await call(other.token, 'DELETE', `/quotation/${adminDraft.id}`);

  // ------------------------------------------------------------------
  group('7. Invoice from a quotation (D22: split and cap)');
  const notApproved = (await call(user.token, 'POST', '/quotation', quotationBody({ customerName: 'Role Check Co. (invoice)' }))).json;
  await expectStatus('invoice from a DRAFT quotation is refused (409)', call(user.token, 'POST', `/invoice/from-quotation/${notApproved.id}`, {}), 409);
  await call(user.token, 'DELETE', `/quotation/${notApproved.id}`);
  const inv40 = await call(user.token, 'POST', `/invoice/from-quotation/${q.id}`, { percent: '40.00' });
  check('40% invoice from the approved quotation (201)', inv40.status === 201, `${inv40.status} ${JSON.stringify(inv40.json)?.slice(0, 160)}`);
  check('40% invoice has one line "40% of quotation ..."', inv40.json?.items?.length === 1 && /^40(\.00)?% of quotation /.test(inv40.json.items[0].description), inv40.json?.items?.[0]?.description);
  if ((inv40.json?.items?.[0]?.description ?? '').startsWith('40.00% ')) console.log('  info  the line reads "40.00% of ..." (D22 says "N%"). Cosmetic: tell B.');
  check('40% invoice subtotal is 1600.00 (40% of 3999.99, rounded half up)', inv40.json?.subtotal === '1600.00', inv40.json?.subtotal);
  check('invoice number looks like INV-YYYYMMDD-####', /^INV-\d{8}-\d{4}$/.test(inv40.json?.number ?? ''), inv40.json?.number);
  await expectStatus('another 70% would pass 100%: refused (409)', call(user.token, 'POST', `/invoice/from-quotation/${q.id}`, { percent: '70.00' }), 409);
  await expectStatus('percent above 100 is refused (400)', call(user.token, 'POST', `/invoice/from-quotation/${q.id}`, { percent: '150.00' }), 400);
  await expectStatus('percent of 0 is refused (400)', call(user.token, 'POST', `/invoice/from-quotation/${q.id}`, { percent: '0' }), 400);
  const inv60 = await call(user.token, 'POST', `/invoice/from-quotation/${q.id}`, { percent: '60.00' });
  check('the remaining 60% is allowed (201)', inv60.status === 201, `${inv60.status} ${JSON.stringify(inv60.json)?.slice(0, 160)}`);
  const qAfter = await call(user.token, 'GET', `/quotation/${q.id}`);
  check('quotation shows remainingSubtotal 0.00 once fully invoiced', qAfter.json?.remainingSubtotal === '0.00', qAfter.json?.remainingSubtotal);
  await expectStatus("another User cannot invoice this quotation (403 or 404)", call(other.token, 'POST', `/invoice/from-quotation/${q.id}`, {}), [403, 404]);

  // ------------------------------------------------------------------
  group('8. Notifications (in-app)');
  const adminNotes = await call(admin.token, 'GET', '/notifications');
  if (isNotBuilt(adminNotes)) {
    skip('notification checks', 'GET /notifications is not built yet');
  } else {
  check('Admin has a "was submitted" notification', (adminNotes.json?.data ?? adminNotes.json ?? []).some?.((n) => n.type === 'SUBMITTED' && String(n.message).includes(q.number)), String(adminNotes.status));
  const userNotes = await call(user.token, 'GET', '/notifications');
  const list = userNotes.json?.data ?? userNotes.json ?? [];
  check('owner has a "was approved" notification', list.some?.((n) => n.type === 'APPROVED' && String(n.message).includes(q.number)));
  check('owner has a "was rejected" notification with the reason', list.some?.((n) => n.type === 'REJECTED' && String(n.message).includes('Please add the delivery date.')));
  const otherNotes = await call(other.token, 'GET', '/notifications');
  const otherList = otherNotes.json?.data ?? otherNotes.json ?? [];
  check("another User does not see this User's notifications", !otherList.some?.((n) => String(n.message).includes(q.number)));
  }

  // ------------------------------------------------------------------
  group('9. Activity log (Admin)');
  const logs = await call(admin.token, 'GET', `/activity-logs?docType=QUOTATION&docId=${q.id}`);
  const rows = logs.json?.data ?? logs.json ?? [];
  const actions = rows.map?.((r) => r.action) ?? [];
  if (isNotBuilt(logs)) {
    skip('activity log checks', 'GET /activity-logs is not built yet');
  } else {
    check('Admin can read the log of one quotation', logs.status === 200, String(logs.status));
    for (const a of ['CREATE', 'UPDATE', 'SUBMIT', 'APPROVE']) check(`log has a ${a} row`, actions.includes(a), actions.join(','));
  }

  // ------------------------------------------------------------------
  group('10. Admin: user management');
  await expectStatus('Admin can list users (200)', call(admin.token, 'GET', '/users'), 200);
  await expectStatus('duplicate email is refused (409)', call(admin.token, 'POST', '/users', { name: 'Dup', email: ACCOUNTS.user.email, password: 'password123', role: 'USER' }), 409);
  await expectStatus('short password is refused (400)', call(admin.token, 'POST', '/users', { name: 'Short', email: 'short@example.com', password: '123', role: 'USER' }), 400);
  await expectStatus('Admin cannot deactivate themselves (400)', call(admin.token, 'PATCH', `/users/${admin.user.id}`, { isActive: false }), 400);
  await expectStatus('Admin cannot change their own role (400)', call(admin.token, 'PATCH', `/users/${admin.user.id}`, { role: 'USER' }), 400);

  // ------------------------------------------------------------------
  group('11. Company settings (Admin)');
  const before = (await call(admin.token, 'GET', '/settings/company')).json;
  const patched = await call(admin.token, 'PATCH', '/settings/company', { footerText: 'role-check footer' });
  check('Admin can change settings (200)', patched.status === 200 && patched.json?.footerText === 'role-check footer', String(patched.status));
  await call(admin.token, 'PATCH', '/settings/company', { footerText: before?.footerText ?? null });
  await expectStatus('logoUrl cannot be set through PATCH (400)', call(admin.token, 'PATCH', '/settings/company', { logoUrl: 'https://evil.example/x.png' }), 400);
  await expectStatus('invalid VAT rate is refused (400)', call(admin.token, 'PATCH', '/settings/company', { defaultVatRate: '150' }), 400);

  // ------------------------------------------------------------------
  group('11b. Print template (D24)');
  if (!before || before.templateConfig === undefined) {
    skip('print template checks', 'templateConfig is not in the API yet (template editor not merged)');
  } else {
    const tc = before.templateConfig;
    check('GET returns a complete templateConfig', typeof tc.accentColor === 'string' && !!tc.titles?.invoice && typeof tc.showLogo === 'boolean', JSON.stringify(tc));
    const ok = await call(admin.token, 'PATCH', '/settings/company', { templateConfig: { titles: { invoice: 'ROLE CHECK INVOICE' } } });
    check('Admin can change one title (200)', ok.status === 200 && ok.json?.templateConfig?.titles?.invoice === 'ROLE CHECK INVOICE', String(ok.status));
    check('the other titles keep their values (merge)', ok.json?.templateConfig?.titles?.quotation === tc.titles.quotation, JSON.stringify(ok.json?.templateConfig?.titles));
    await call(admin.token, 'PATCH', '/settings/company', { templateConfig: { titles: { invoice: tc.titles.invoice } } });
    await expectStatus('a User cannot change the template (403)', call(user.token, 'PATCH', '/settings/company', { templateConfig: { showLogo: false } }), 403);
    await expectStatus('a colour too light for white text is refused (400)', call(admin.token, 'PATCH', '/settings/company', { templateConfig: { accentColor: '#FFFF00' } }), 400);
    await expectStatus('a colour that is not #RRGGBB is refused (400)', call(admin.token, 'PATCH', '/settings/company', { templateConfig: { accentColor: 'green' } }), 400);
    await expectStatus('an unknown template key is refused (400)', call(admin.token, 'PATCH', '/settings/company', { templateConfig: { fontSize: 12 } }), 400);
    const seen = (await call(user.token, 'GET', '/settings/company')).json;
    check('a User can read the template (it is used for printing)', !!seen?.templateConfig, '');
  }

  // ------------------------------------------------------------------
  group('12. Response time (spec: under 300 ms)');
  const times = [];
  for (let i = 0; i < 15; i++) times.push((await call(user.token, 'GET', '/quotation?pageSize=20')).ms);
  times.sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  const p95 = times[Math.floor(times.length * 0.95) - 1] ?? times.at(-1);
  console.log(`  info  GET /quotation over 15 calls: median ${median.toFixed(0)} ms, slowest ${times.at(-1).toFixed(0)} ms`);
  check('median response time under 300 ms', median < 300, `${median.toFixed(0)} ms`);
  check('95th percentile under 300 ms', p95 < 300, `${p95.toFixed(0)} ms`);
}

main()
  .catch((err) => {
    console.error(`\nStopped: ${err.message}`);
    process.exitCode = 2;
  })
  .finally(() => {
    if (results.length === 0) return;
    const failed = results.filter((r) => !r.ok);
    console.log(`\n${results.length - failed.length} passed, ${failed.length} failed, ${skipped.length} skipped (${results.length + skipped.length} checks)`);
    if (failed.length) {
      console.log('\nFailed checks:');
      for (const f of failed) console.log(`  [${f.group}] ${f.name}\n      ${f.detail}`);
      process.exitCode = 1;
    }
  });
