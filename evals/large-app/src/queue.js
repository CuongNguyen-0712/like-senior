export function enqueue(db, type, payload) {
  const { lastInsertRowid } = db.run('INSERT INTO jobs (type, payload) VALUES (?, ?)', type, JSON.stringify(payload));
  return Number(lastInsertRowid);
}
