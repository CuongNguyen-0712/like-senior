import { DatabaseSync } from 'node:sqlite';

export function openDb(file = ':memory:') {
  const conn = new DatabaseSync(file);
  conn.exec('PRAGMA foreign_keys = ON');
  const query = (method) => (sql, ...params) => {
    db.queries += 1;
    return conn.prepare(sql)[method](...params);
  };
  const db = {
    queries: 0, // read by the slow-request log
    all: query('all'),
    get: query('get'),
    run: query('run'),
    exec: (sql) => conn.exec(sql),
    transaction(fn) {
      conn.exec('BEGIN');
      try {
        const result = fn();
        conn.exec('COMMIT');
        return result;
      } catch (err) {
        conn.exec('ROLLBACK');
        throw err;
      }
    },
  };
  return db;
}
