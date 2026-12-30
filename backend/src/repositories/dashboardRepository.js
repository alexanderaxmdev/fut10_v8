import { pool } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function listarComponentesAtivos() {
  const sql = `
    SELECT
      id,
      bloco,
      codigo_componente,
      titulo,
      tipo_widget,
      ordem,
      ativo,
      configuracoes_json
    FROM public.dashboard_componentes
    WHERE ativo IS DISTINCT FROM false
    ORDER BY ordem ASC, id ASC
  `;
  const res = await pool.query(sql);
  return res.rows;
}

export async function obterMetricasDashboard(contexto = {}) {
  const usuarioId =
    contexto?.usuarioId && UUID_REGEX.test(String(contexto.usuarioId).trim())
      ? String(contexto.usuarioId).trim()
      : null;

  const [alunosRes, vendasRes, mensalidadesRes, caixaRes] = await Promise.all([
    pool.query(`
      SELECT COUNT(*)::int AS total
      FROM public.aluno
      WHERE status = 'ATIVO'
    `),
    pool.query(`
      SELECT COALESCE(SUM(valor_total), 0)::numeric(12,2)::text AS total
      FROM public.venda
      WHERE status <> 'CANCELADA'
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date =
            (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date
    `),
    pool.query(`
      SELECT COUNT(*)::int AS total
      FROM public.mensalidade
      WHERE status IN ('ABERTA', 'PARCIALMENTE_PAGA', 'ATRASADA')
    `),
    pool.query(`
      SELECT status::text AS status
      FROM public.caixa_diario
      WHERE data_referencia = (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date
      ORDER BY aberto_em DESC NULLS LAST, id DESC
      LIMIT 1
    `),
  ]);

  return {
    usuario_contexto_valido: Boolean(usuarioId),
    alunos_ativos: Number(alunosRes.rows[0]?.total ?? 0),
    vendas_cantina_hoje: vendasRes.rows[0]?.total ?? '0.00',
    mensalidades_abertas: Number(mensalidadesRes.rows[0]?.total ?? 0),
    situacao_caixa: caixaRes.rows[0]?.status || 'FECHADO',
  };
}