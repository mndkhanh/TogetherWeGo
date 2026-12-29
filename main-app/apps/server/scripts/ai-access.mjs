// Grants or removes the AI photo scan for one person (each scan is a paid OpenAI call).
//   pnpm ai:access <email>            grant
//   pnpm ai:access <email> --revoke   remove
//   pnpm ai:access --list             who has it
// Reads DATABASE_URL (or DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD) from the environment.
import pg from 'pg';

const args = process.argv.slice(2);
const list = args.includes('--list');
const revoke = args.includes('--revoke');
const email = args
  .find((arg) => !arg.startsWith('--'))
  ?.trim()
  .toLowerCase();

if (!list && !email) {
  console.error('Usage: pnpm ai:access <email> [--revoke]   or   pnpm ai:access --list');
  process.exit(2);
}

const env = process.env;
const client = new pg.Client(
  env.DATABASE_URL
    ? { connectionString: env.DATABASE_URL }
    : {
        host: env.DB_HOST,
        port: Number(env.DB_PORT ?? 5432),
        database: env.DB_NAME,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
      },
);

await client.connect();
try {
  if (list) {
    const { rows } = await client.query(
      'SELECT email, name FROM users WHERE ai_access ORDER BY email',
    );
    if (rows.length === 0) console.log('Nobody has AI access yet.');
    for (const row of rows) console.log(`${row.email}  (${row.name})`);
  } else {
    const { rowCount } = await client.query(
      'UPDATE users SET ai_access = $1, updated_at = now() WHERE lower(email) = $2',
      [!revoke, email],
    );
    if (rowCount === 0) {
      console.error(`No account with the email ${email}.`);
      process.exitCode = 1;
    } else {
      console.log(
        revoke ? `Removed AI access from ${email}.` : `${email} can now use the AI scan.`,
      );
    }
  }
} finally {
  await client.end();
}
