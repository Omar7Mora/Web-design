const request = require('supertest');
const bcrypt = require('bcrypt');
const { randomBytes } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { openDatabase } = require('../server/database');
const { createApp } = require('../server/app');
const { seed } = require('../server/seed');

const secret = randomBytes(32).toString('hex');
const valid = {
  title: 'Broken desk', description: 'The left leg is loose.', room: 'B-12',
  building: 'Building B', priority: 'High', category: 'Furniture'
};
const base = '/api/requests';
const login = '/api/auth/login';
const studentLogin = { email: 'student@example.com', password: 'Student123!' };
const staffLogin = { email: 'staff@example.com', password: 'Staff123!' };
let app, db, student, staff, id;
const row = () => db.prepare('SELECT * FROM requests WHERE id = ?').get(id);
const history = () => db.prepare('SELECT * FROM status_history WHERE request_id = ? ORDER BY id').all(id);
const count = () => db.prepare('SELECT count(*) AS n FROM requests').get().n;
const update = (agent, status, note) => agent.patch(`${base}/${id}/status`).send({ status, note });

beforeAll(async () => {
  db = openDatabase(':memory:');
  seed(db);
  app = createApp(db, secret);
  student = request.agent(app);
  staff = request.agent(app);
  await student.post(login).send(studentLogin).expect(200);
  await staff.post(login).send(staffLogin).expect(200);
});
beforeEach(() => {
  db.exec('BEGIN');
  id = 1;
});
afterEach(() => db.exec('ROLLBACK'));
afterAll(() => db.close());

test('a fresh connection retains requests and history, even after reseeding', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'campusfix-'));
  const file = path.join(dir, 'restart.db');
  let disk = openDatabase(file);
  try {
    seed(disk);
    const agent = request.agent(createApp(disk, secret));
    await agent.post(login).send(studentLogin).expect(200);
    const created = await agent.post(base).send(valid).expect(201);
    disk.close();
    disk = openDatabase(file);
    expect(seed(disk)).toBe(false);
    const restored = await request(createApp(disk, secret)).get(base + '/' + created.body.id).expect(200);
    expect(restored.body).toEqual(created.body);
  } finally {
    if (disk.open) disk.close();
    rmSync(dir, { recursive: true });
  }
});

test('login rejects malformed and wrong credentials and stores only a bcrypt hash', async () => {
  await request(app).post(login).send({}).expect(400);
  await request(app).post(login).send({ ...studentLogin, password: 'wrong' }).expect(401);
  const user = db.prepare('SELECT * FROM users WHERE id=1').get();
  expect(bcrypt.compareSync(studentLogin.password, user.password_hash)).toBe(true);
});

test('login rotates the session, sets a protected cookie and logout invalidates it', async () => {
  const agent = request.agent(app);
  const first = await agent.post(login).send(studentLogin).expect(200);
  const second = await agent.post(login).send(staffLogin).expect(200);
  expect(second.body).toEqual({ id: 2, role: 'staff', name: 'Karim Ali' });
  const cookie = response => response.headers['set-cookie'][0];
  expect(cookie(second)).toMatch(/HttpOnly.*SameSite=Lax/);
  expect(cookie(second)).not.toBe(cookie(first));
  await agent.post('/api/auth/logout').expect(204);
  for (const response of [first, second]) {
    await request(app).post(base).set('Cookie', cookie(response).split(';')[0]).send(valid).expect(401);
  }
});

test('search combines text and exact filters, with literal SQL characters', async () => {
  const result = await request(app).get(base).query({
    category: 'Air Conditioning', building: 'Building A', status: 'Open', q: 'WARM'
  }).expect(200);
  expect(result.body.map(r => r.id)).toEqual([1]);
  for (const q of ["' OR 1=1 --", '%', '_']) {
    await request(app).get(base).query({ q }).expect(200, []);
  }
  await request(app).get(base).query({ category: 'Invalid' }).expect(400);
  await request(app).get(base + '?q=x&q=y').expect(400);
  await request(app).get(base + '?mine=true').expect(401);
  const mine = await student.get(base + '?mine=true').expect(200);
  expect(mine.body.map(r => r.id)).toEqual(
    db.prepare('SELECT id FROM requests WHERE created_by = 1 ORDER BY created_at DESC').all().map(r => r.id)
  );
});

test('anonymous changes, cross-site changes and privilege escalation fail', async () => {
  await request(app).post(base).send(valid).expect(401);
  await update(request(app), 'In Progress').expect(401);
  await request(app).delete(base + '/1').expect(401);
  await student.post(base).set('Sec-Fetch-Site', 'cross-site').send(valid).expect(403);
  await update(student, 'In Progress').expect(403);
  expect(row().status).toBe('Open');
  expect(history()).toHaveLength(1);
  expect(count()).toBe(18);
});

test('invalid fields produce field errors and no writes', async () => {
  const result = await student.post(base).send({
    title: '  ', description: 'tiny', room: '#/!', building: null, priority: 'Urgent', category: []
  }).expect(400);
  expect(Object.keys(result.body.errors).sort()).toEqual(Object.keys(valid).sort());
  await student.post(base).send({ ...valid, title: 'x'.repeat(91) }).expect(400);
  await student.post(base).set('Content-Type', 'application/json').send('{').expect(400);
  expect(count()).toBe(18);
});

test('creation stores literal text and derives owner and status from the server', async () => {
  const title = '<script>alert(1)</script>';
  const created = await student.post(base).send({ ...valid, title, created_by: 2, status: 'Resolved' }).expect(201);
  id = created.body.id;
  expect(row()).toMatchObject({ ...valid, title, created_by: 1, status: 'Open' });
  expect(history()).toMatchObject([{ old_status: null, new_status: 'Open', changed_by: 1 }]);
  await request(app).get(base + '/' + id).expect('Content-Type', /json/).expect(200, created.body);
});

test('staff must follow both steps and supply a meaningful resolution', async () => {
  const original = row();
  await update(staff, 'Unknown').expect(400);
  await update(staff, 'Resolved').expect(409);
  expect(row()).toEqual(original);
  expect(history()).toHaveLength(1);
  await update(staff, 'In Progress', 'Inspecting').expect(200);
  expect(row().status).toBe('In Progress');
  await update(staff, 'Open').expect(409);
  await update(staff, 'Resolved', '   too short   ').expect(400);
  await update(staff, 'Resolved').expect(400);
  expect(row().status).toBe('In Progress');
  expect(history()).toHaveLength(2);
  const note = 'Replaced fan.';
  const result = await update(staff, 'Resolved', note).expect(200);
  await update(staff, 'In Progress').expect(409);
  expect(row().status).toBe('Resolved');
  expect(history()).toMatchObject([
    { new_status: 'Open' },
    { old_status: 'Open', new_status: 'In Progress', changed_by: 2, note: 'Inspecting' },
    { old_status: 'In Progress', new_status: 'Resolved', changed_by: 2, note, changed_at: row().updated_at }
  ]);
  expect(result.body.history).toMatchObject(history());
});

test('only owners can cancel, only while open, and cancellation removes history', async () => {
  await staff.delete(base + '/1').expect(403);
  expect(row()).toBeDefined();
  await student.delete(base + '/1').expect(204);
  expect(row()).toBeUndefined();
  expect(history()).toHaveLength(0);
  await student.delete(base + '/1').expect(404);
  await update(staff, 'In Progress').expect(404);
  await request(app).get(base + '/1').expect(404);
  id = 3;
  await update(staff, 'In Progress').expect(200);
  await student.delete(base + '/3').expect(409);
  expect(row().status).toBe('In Progress');
});

test('a failed history insert rolls the status change back with it', () => {
  const store = require('../server/database').requestStore(db);
  const original = row();
  expect(() => store.advance(id, 'In Progress', 'Assigned', -1)).toThrow(/FOREIGN KEY/);
  expect(row()).toEqual(original);
  expect(history()).toHaveLength(1);
});
