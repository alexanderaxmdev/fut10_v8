import { pool } from '../config/db.js';

export async function buscarCredenciaisPorUsuario(usuario) {
  const sql = `
    SELECT
      u.id AS usuario_id,
      u.nome,
      u.perfil,
      u.ativo,
      l.id AS login_id,
      l.usuario,
      l.senha_hash
    FROM public.login l
    INNER JOIN public.usuario u ON u.id = l.usuario_id
    WHERE lower(l.usuario) = lower($1)
    LIMIT 1
  `;

  const resultado = await pool.query(sql, [usuario]);
  return resultado.rows[0] || null;
}

export async function buscarPermissoesDoUsuario(usuarioId) {
  const sql = `
    SELECT p.codigo
    FROM public.permissao p
    WHERE public.usuario_tem_permissao($1, p.codigo)
    ORDER BY p.codigo
  `;

  const resultado = await pool.query(sql, [usuarioId]);
  return resultado.rows.map((linha) => linha.codigo);
}

export async function registrarHistoricoLogin({ usuarioId, ipAddress, userAgent, sucesso }) {
  if (!usuarioId) return;

  const sql = `
    INSERT INTO public.historico_login (usuario_id, ip_address, user_agent, sucesso)
    VALUES ($1, NULLIF($2, '')::inet, $3, $4)
  `;

  await pool.query(sql, [usuarioId, ipAddress || null, userAgent || null, Boolean(sucesso)]);
}