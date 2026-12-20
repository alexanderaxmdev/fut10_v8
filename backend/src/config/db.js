import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Erro inesperado no pool do PostgreSQL:', err);
});

export async function withAuditContext(usuarioId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (usuarioId) {
      await client.query(`SELECT set_config('app.usuario_id', $1, true)`, [usuarioId]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}