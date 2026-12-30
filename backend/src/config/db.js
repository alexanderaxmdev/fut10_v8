import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

if (!process.env.DATABASE_URL || !String(process.env.DATABASE_URL).trim()) {
  throw new Error('Variável de ambiente DATABASE_URL não configurada.');
}

const usarSsl =
  String(process.env.DB_SSL || '').toLowerCase() === 'true' ||
  (process.env.NODE_ENV === 'production' &&
    String(process.env.DB_SSL || '').toLowerCase() !== 'false');

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: usarSsl ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10000),
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS || 30000),
});

pool.on('error', (err) => {
  console.error('Erro inesperado no pool do PostgreSQL:', err?.code || err?.message || err);
});

function normalizarUsuarioId(usuarioId) {
  if (typeof usuarioId !== 'string') return null;
  const limpo = usuarioId.trim();
  return UUID_REGEX.test(limpo) ? limpo : null;
}

export async function withAuditContext(usuarioId, fn) {
  if (typeof fn !== 'function') {
    throw new Error('Callback inválido em withAuditContext.');
  }

  const usuarioNormalizado = normalizarUsuarioId(usuarioId);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    if (usuarioNormalizado) {
      await client.query(`SELECT set_config('app.usuario_id', $1, true)`, [
        usuarioNormalizado,
      ]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error(
        'Falha ao executar ROLLBACK em withAuditContext:',
        rollbackErr?.code || rollbackErr?.message || rollbackErr
      );
    }
    throw err;
  } finally {
    client.release();
  }
}