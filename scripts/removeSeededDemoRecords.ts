import pg from 'pg';
import dotenv from 'dotenv';
import { computeRecordCount, computeStateChecksum } from '../database/moduleStorage.ts';
import { removeSeededDemoRecords } from '../database/demoDataCleanup.ts';

dotenv.config();
const BACKUP_TABLE = 'public.module_state_backup_pre_demo_cleanup_20261206';

async function main() {
  if (!process.argv.includes('--apply')) {
    throw new Error('Refusing to modify data without the explicit --apply flag.');
  }

  const connectionString = process.env.DATABASE_URL;
  const isNeon = connectionString?.includes('neon.tech') || connectionString?.includes('sslmode=require');
  const pool = new pg.Pool({
    connectionString,
    host: process.env.PGHOST,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    port: process.env.PGPORT ? Number(process.env.PGPORT) : 5432,
    ssl: process.env.DATABASE_SSL === 'true' || isNeon ? { rejectUnauthorized: false } : false,
  });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const backup = await client.query(`SELECT COUNT(*)::int AS count FROM ${BACKUP_TABLE}`);
    const current = await client.query('SELECT COUNT(*)::int AS count FROM public.module_state');
    if (backup.rows[0].count < current.rows[0].count) {
      throw new Error('The pre-cleanup backup does not cover every module state row.');
    }

    const modules = await client.query('SELECT module_key, state FROM public.module_state FOR UPDATE');
    let updatedModules = 0;
    let removedRecords = 0;

    for (const module of modules.rows) {
      const result = removeSeededDemoRecords(module.module_key, module.state);
      if (result.removedRecords === 0) continue;

      removedRecords += result.removedRecords;
      updatedModules++;
      await client.query(
        `UPDATE public.module_state
         SET state = $1::jsonb,
             version = version + 1,
             checksum = $2,
             record_count = $3,
             updated_at = NOW()
         WHERE module_key = $4`,
        [
          JSON.stringify(result.state),
          computeStateChecksum(result.state),
          computeRecordCount(result.state),
          module.module_key,
        ]
      );
    }

    await client.query('COMMIT');
    console.log(`Cleanup complete: ${removedRecords} seeded records/references removed from ${updatedModules} modules.`);
    console.log(`Rollback snapshot retained in ${BACKUP_TABLE}.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
