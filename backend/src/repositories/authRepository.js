import { pool } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validarUuid(valor) {
  const s = String(valor || '').trim();
  return UUID_REGEX.test(s) ? s : null;
}

export async function buscarCredenciaisPorUsuario(usuario) {
  const loginNormalizado = String(usuario || '').trim().toLowerCase();
  if (!loginNormalizado) return null;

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
    WHERE lower(l.usuario) = $1
    LIMIT 1
  `;

  const resultado = await pool.query(sql, [loginNormalizado]);
  return resultado.rows[0] || null;
}

export async function buscarPermissoesDoUsuario(usuarioId) {
  const idValido = validarUuid(usuarioId);
  if (!idValido) return [];

  const sql = `
    SELECT p.codigo
    FROM public.permissao p
    WHERE public.usuario_tem_permissao($1::uuid, p.codigo)
    ORDER BY p.codigo
  `;

  const resultado = await pool.query(sql, [idValido]);
  return resultado.rows.map((linha) => linha.codigo);
}

export async function registrarHistoricoLogin({ usuarioId, ipAddress, userAgent, sucesso }) {
  const idValido = validarUuid(usuarioId);
  if (!idValido) return;

  const ipLimpo = ipAddress ? String(ipAddress).trim().slice(0, 45) : null;
  const agenteLimpo = userAgent ? String(userAgent).slice(0, 500) : null;

  const sql = `
    INSERT INTO public.historico_login (usuario_id, ip_address, user_agent, sucesso)
    VALUES ($1::uuid, NULLIF($2, '')::inet, $3, $4)
  `;

  await pool.query(sql, [idValido, ipLimpo, agenteLimpo, Boolean(sucesso)]);
}