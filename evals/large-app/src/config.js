export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT ?? 3000),
    dbFile: env.DB_FILE || 'shopkit.db',
    sessionSecret: env.SESSION_SECRET ?? '',
    paynowSecret: env.PAYNOW_SECRET ?? '',
  };
}
