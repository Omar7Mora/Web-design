const path = require('node:path');
const { options, clean } = require('./rules');
const Database = require('better-sqlite3');

function openDatabase(filename = path.join(__dirname, '..', 'campusfix.db')) {
  const db = new Database(filename);
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'staff'))
    );
    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      building TEXT NOT NULL,
      room TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved')),
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT NOT NULL,
      note TEXT NOT NULL,
      changed_by INTEGER NOT NULL REFERENCES users(id),
      changed_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS history_by_request ON status_history(request_id);
  `);
  return db;
}

function requestStore(db) {
  const record = db.prepare(`
    INSERT INTO status_history (request_id, old_status, new_status, note, changed_by, changed_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const get = db.prepare(`
    SELECT r.*, u.name AS reporter FROM requests r JOIN users u ON r.created_by = u.id
    WHERE r.id = ?
  `);
  const history = db.prepare(`
    SELECT h.*, u.name AS actor FROM status_history h JOIN users u ON h.changed_by = u.id
    WHERE request_id = ? ORDER BY h.id
  `);

  function details(id) {
    const request = get.get(id);
    if (request) request.history = history.all(id);
    return request;
  }

  function list(filters, userId) {
    return db.prepare(`
      SELECT id, title, building, room, category, priority, status, created_at
      FROM requests
      WHERE (@building IS NULL OR building = @building)
        AND (@category IS NULL OR category = @category)
        AND (@status IS NULL OR status = @status)
        AND (@owner IS NULL OR created_by = @owner)
        AND instr(lower(title || ' ' || description || ' ' || room), lower(@q)) > 0
      ORDER BY created_at DESC, id DESC
    `).all({
      building: filters.building ?? null, category: filters.category ?? null,
      status: filters.status ?? null, owner: filters.mine ? userId : null,
      q: filters.q?.trim() ?? ''
    });
  }

  const create = db.transaction((data, user, time = new Date().toISOString()) => {
    const { lastInsertRowid: id } = db.prepare(`
      INSERT INTO requests (title, description, building, room, category, priority, created_by, created_at, updated_at)
      VALUES (@title, @description, @building, @room, @category, @priority, @user, @time, @time)
    `).run({ ...data, user, time });
    record.run(id, null, 'Open', '', user, time);
    return details(id);
  });

  const advance = db.transaction((id, status, note, user, time = new Date().toISOString()) => {
    const request = get.get(id);
    if (!request) return { error: 404 };
    const next = { Open: 'In Progress', 'In Progress': 'Resolved' };
    if (next[request.status] !== status) return { error: 409 };
    const min = status === 'Resolved' ? options.minResolution : 0;
    if (typeof note !== 'string' || clean(note).length < min || clean(note).length > options.maxNote) {
      return { error: 400, message: `Enter a note between ${min} and ${options.maxNote} characters.` };
    }
    db.prepare('UPDATE requests SET status = ?, updated_at = ? WHERE id = ?').run(status, time, id);
    record.run(id, request.status, status, clean(note), user, time);
    return details(id);
  });

  const cancel = db.transaction((id, user) => {
    const request = get.get(id);
    if (!request) return 404;
    if (request.created_by !== user) return 403;
    if (request.status !== 'Open') return 409;
    db.prepare('DELETE FROM requests WHERE id = ?').run(id);
    return 204;
  });

  return { list, details, create, advance: advance.immediate, cancel: cancel.immediate };
}

module.exports = { openDatabase, requestStore };
