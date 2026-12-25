import { pool, withAuditContext } from '../config/db.js';

export async function verificarPermissaoUsuario(usuarioId, codigoPermissao) {
  if (!usuarioId) return false;
  const { rows } = await pool.query(
    `SELECT public.usuario_tem_permissao($1::uuid, $2::text) AS permitida`,
    [usuarioId, codigoPermissao]
  );
  return Boolean(rows[0]?.permitida);
}

export async function buscarCaixaAtual() {
  const { rows } = await pool.query(`
    SELECT
      c.id,
      c.data_referencia,
      c.status,
      c.saldo_inicial,
      c.saldo_final,
      c.usuario_abertura,
      ua.nome AS usuario_abertura_nome,
      c.usuario_fechamento,
      uf.nome AS usuario_fechamento_nome,
      c.aberto_em,
      c.fechado_em
    FROM public.caixa_diario c
    LEFT JOIN public.usuario ua ON ua.id = c.usuario_abertura
    LEFT JOIN public.usuario uf ON uf.id = c.usuario_fechamento
    ORDER BY
      CASE WHEN c.status IN ('ABERTO', 'REABERTO') THEN 0 ELSE 1 END,
      c.data_referencia DESC,
      c.aberto_em DESC
    LIMIT 1
  `);
  return rows[0] || null;
}

export async function buscarCaixaPorId(caixaId) {
  const { rows } = await pool.query(
    `
    SELECT
      c.id,
      c.data_referencia,
      c.status,
      c.saldo_inicial,
      c.saldo_final,
      c.usuario_abertura,
      ua.nome AS usuario_abertura_nome,
      c.usuario_fechamento,
      uf.nome AS usuario_fechamento_nome,
      c.aberto_em,
      c.fechado_em
    FROM public.caixa_diario c
    LEFT JOIN public.usuario ua ON ua.id = c.usuario_abertura
    LEFT JOIN public.usuario uf ON uf.id = c.usuario_fechamento
    WHERE c.id = $1::uuid
    `,
    [caixaId]
  );
  return rows[0] || null;
}

export async function calcularResumoFinanceiroCaixa(caixaId) {
  const { rows } = await pool.query(
    `
    SELECT
      COALESCE((
        SELECT SUM(p.valor)
        FROM public.pagamento p
        WHERE p.caixa_id = $1::uuid AND p.status = 'CONFIRMADO'
      ), 0) AS total_mensalidades,
      COALESCE((
        SELECT SUM(pv.valor)
        FROM public.pagamento_venda pv
        WHERE pv.caixa_id = $1::uuid AND pv.status = 'CONFIRMADO'
      ), 0) AS total_vendas_cantina,
      COALESCE((
        SELECT SUM(e.valor)
        FROM public.estorno e
        JOIN public.pagamento p ON p.id = e.pagamento_id
        WHERE p.caixa_id = $1::uuid
      ), 0) AS total_estornos_mensalidades,
      COALESCE((
        SELECT SUM(ev.valor)
        FROM public.estorno_venda ev
        JOIN public.pagamento_venda pv ON pv.id = ev.pagamento_venda_id
        WHERE pv.caixa_id = $1::uuid
      ), 0) AS total_estornos_cantina
    `,
    [caixaId]
  );
  const r = rows[0] || {};
  const totalEntradas = Number(r.total_mensalidades || 0) + Number(r.total_vendas_cantina || 0);
  const totalEstornos = Number(r.total_estornos_mensalidades || 0) + Number(r.total_estornos_cantina || 0);
  return {
    total_mensalidades: Number(r.total_mensalidades || 0),
    total_vendas_cantina: Number(r.total_vendas_cantina || 0),
    total_entradas: Number(totalEntradas.toFixed(2)),
    total_estornos: Number(totalEstornos.toFixed(2)),
    saldo_liquido_movimentos: Number((totalEntradas - totalEstornos).toFixed(2)),
  };
}

export async function listarHistoricoCaixas(limite = 60) {
  const { rows } = await pool.query(
    `
    SELECT
      c.id,
      c.data_referencia,
      c.status,
      c.saldo_inicial,
      c.saldo_final,
      c.usuario_abertura,
      ua.nome AS usuario_abertura_nome,
      c.usuario_fechamento,
      uf.nome AS usuario_fechamento_nome,
      c.aberto_em,
      c.fechado_em
    FROM public.caixa_diario c
    LEFT JOIN public.usuario ua ON ua.id = c.usuario_abertura
    LEFT JOIN public.usuario uf ON uf.id = c.usuario_fechamento
    ORDER BY c.data_referencia DESC, c.aberto_em DESC
    LIMIT $1
    `,
    [limite]
  );
  return rows;
}

export async function abrirCaixa(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows: abertos } = await client.query(`
      SELECT id, data_referencia, status
      FROM public.caixa_diario
      WHERE status IN ('ABERTO', 'REABERTO')
      LIMIT 1
    `);
    if (abertos[0]) {
      const err = new Error('Já existe um caixa aberto ou reaberto.');
      err.statusCode = 409;
      throw err;
    }

    const { rows: existenteDia } = await client.query(
      `SELECT id, status FROM public.caixa_diario WHERE data_referencia = $1::date`,
      [dados.data_referencia]
    );
    if (existenteDia[0]) {
      const err = new Error('Já existe um caixa cadastrado para esta data de referência.');
      err.statusCode = 409;
      throw err;
    }

    const { rows } = await client.query(
      `
      INSERT INTO public.caixa_diario (
        data_referencia,
        saldo_inicial,
        saldo_final,
        status,
        usuario_abertura,
        usuario_fechamento,
        fechado_em
      )
      VALUES ($1::date, $2::numeric, NULL, 'ABERTO', $3::uuid, NULL, NULL)
      RETURNING *
      `,
      [dados.data_referencia, dados.saldo_inicial, usuarioId]
    );
    return rows[0];
  });
}

export async function fecharCaixa(usuarioId, caixaId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows: atuais } = await client.query(
      `SELECT * FROM public.caixa_diario WHERE id = $1::uuid FOR UPDATE`,
      [caixaId]
    );
    const caixa = atuais[0];
    if (!caixa) return null;

    if (!['ABERTO', 'REABERTO'].includes(caixa.status)) {
      const err = new Error('Apenas caixas abertos ou reabertos podem ser fechados.');
      err.statusCode = 422;
      throw err;
    }

    const { rows } = await client.query(
      `
      UPDATE public.caixa_diario
         SET status = 'FECHADO',
             saldo_final = $2::numeric,
             usuario_fechamento = $3::uuid,
             fechado_em = CURRENT_TIMESTAMP
       WHERE id = $1::uuid
       RETURNING *
      `,
      [caixaId, dados.saldo_final, usuarioId]
    );
    return rows[0];
  });
}

export async function reabrirCaixa(usuarioId, caixaId, motivo) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows: atuais } = await client.query(
      `SELECT id, status FROM public.caixa_diario WHERE id = $1::uuid`,
      [caixaId]
    );
    if (!atuais[0]) return null;

    if (atuais[0].status !== 'FECHADO') {
      const err = new Error('Apenas caixas com status FECHADO podem ser reabertos.');
      err.statusCode = 422;
      throw err;
    }

    const { rows: abertos } = await client.query(
      `
      SELECT id
      FROM public.caixa_diario
      WHERE status IN ('ABERTO', 'REABERTO')
        AND id <> $1::uuid
      LIMIT 1
      `,
      [caixaId]
    );
    if (abertos[0]) {
      const err = new Error('Feche o caixa aberto atual antes de reabrir outro.');
      err.statusCode = 409;
      throw err;
    }

    await client.query(
      `SELECT public.reabrir_caixa($1::uuid, $2::uuid, $3::text)`,
      [caixaId, usuarioId, motivo]
    );

    const { rows: caixaRows } = await client.query(
      `SELECT * FROM public.caixa_diario WHERE id = $1::uuid`,
      [caixaId]
    );
    const { rows: logRows } = await client.query(
      `
      SELECT *
      FROM public.caixa_reabertura_log
      WHERE caixa_id = $1::uuid
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [caixaId]
    );

    return {
      caixa: caixaRows[0],
      log: logRows[0] || null,
    };
  });
}

export async function listarHistoricoReaberturas(limite = 100) {
  const { rows } = await pool.query(
    `
    SELECT
      r.id,
      r.caixa_id,
      c.data_referencia,
      r.usuario_id,
      u.nome AS usuario_nome,
      r.motivo,
      r.created_at
    FROM public.caixa_reabertura_log r
    JOIN public.caixa_diario c ON c.id = r.caixa_id
    LEFT JOIN public.usuario u ON u.id = r.usuario_id
    ORDER BY r.created_at DESC
    LIMIT $1
    `,
    [limite]
  );
  return rows;
}