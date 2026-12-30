import { pool, withAuditContext } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroRepo(statusCode, mensagem) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function assertUuid(valor, rotulo = 'ID') {
  const id = String(valor || '').trim();
  if (!UUID_REGEX.test(id)) {
    throw criarErroRepo(400, `${rotulo} inválido (UUID esperado).`);
  }
  return id;
}

function normalizarLimite(limite, padrao, maximo = 365) {
  const num = Number(limite);
  if (!Number.isInteger(num) || num < 1) return padrao;
  return Math.min(num, maximo);
}

export async function verificarPermissaoUsuario(usuarioId, codigoPermissao) {
  if (!usuarioId || !codigoPermissao) return false;
  const id = String(usuarioId).trim();
  if (!UUID_REGEX.test(id)) return false;

  const { rows } = await pool.query(
    `SELECT public.usuario_tem_permissao($1::uuid, $2::text) AS permitida`,
    [id, String(codigoPermissao)]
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
  const id = assertUuid(caixaId, 'ID do caixa');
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
    [id]
  );
  return rows[0] || null;
}

export async function calcularResumoFinanceiroCaixa(caixaId) {
  const id = assertUuid(caixaId, 'ID do caixa');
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
    [id]
  );
  const r = rows[0] || {};
  const totalMensalidades = Number(r.total_mensalidades || 0);
  const totalVendasCantina = Number(r.total_vendas_cantina || 0);
  const totalEstornosMensalidades = Number(r.total_estornos_mensalidades || 0);
  const totalEstornosCantina = Number(r.total_estornos_cantina || 0);
  const totalEntradas = totalMensalidades + totalVendasCantina;
  const totalEstornos = totalEstornosMensalidades + totalEstornosCantina;

  return {
    total_mensalidades: Number(totalMensalidades.toFixed(2)),
    total_vendas_cantina: Number(totalVendasCantina.toFixed(2)),
    total_entradas: Number(totalEntradas.toFixed(2)),
    total_estornos: Number(totalEstornos.toFixed(2)),
    saldo_liquido_movimentos: Number((totalEntradas - totalEstornos).toFixed(2)),
  };
}

export async function listarHistoricoCaixas(limite = 60) {
  const safeLimit = normalizarLimite(limite, 60);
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
    [safeLimit]
  );
  return rows;
}

export async function abrirCaixa(usuarioId, dados) {
  const atorId = assertUuid(usuarioId, 'ID do usuário');
  return withAuditContext(atorId, async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('caixa_diario_abertura'))`);

    const { rows: abertos } = await client.query(`
      SELECT id, data_referencia, status
      FROM public.caixa_diario
      WHERE status IN ('ABERTO', 'REABERTO')
      LIMIT 1
    `);
    if (abertos[0]) {
      throw criarErroRepo(409, 'Já existe um caixa aberto ou reaberto.');
    }

    const { rows: existenteDia } = await client.query(
      `SELECT id, status FROM public.caixa_diario WHERE data_referencia = $1::date`,
      [dados.data_referencia]
    );
    if (existenteDia[0]) {
      throw criarErroRepo(409, 'Já existe um caixa cadastrado para esta data de referência.');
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
      [dados.data_referencia, dados.saldo_inicial, atorId]
    );
    return rows[0];
  });
}

export async function fecharCaixa(usuarioId, caixaId, dados) {
  const atorId = assertUuid(usuarioId, 'ID do usuário');
  const id = assertUuid(caixaId, 'ID do caixa');

  return withAuditContext(atorId, async (client) => {
    const { rows: atuais } = await client.query(
      `SELECT * FROM public.caixa_diario WHERE id = $1::uuid FOR UPDATE`,
      [id]
    );
    const caixa = atuais[0];
    if (!caixa) return null;

    if (!['ABERTO', 'REABERTO'].includes(caixa.status)) {
      throw criarErroRepo(422, 'Apenas caixas abertos ou reabertos podem ser fechados.');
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
      [id, dados.saldo_final, atorId]
    );
    return rows[0];
  });
}

export async function reabrirCaixa(usuarioId, caixaId, motivo) {
  const atorId = assertUuid(usuarioId, 'ID do usuário');
  const id = assertUuid(caixaId, 'ID do caixa');

  return withAuditContext(atorId, async (client) => {
    const { rows: atuais } = await client.query(
      `SELECT id, status FROM public.caixa_diario WHERE id = $1::uuid FOR UPDATE`,
      [id]
    );
    if (!atuais[0]) return null;

    if (atuais[0].status !== 'FECHADO') {
      throw criarErroRepo(422, 'Apenas caixas com status FECHADO podem ser reabertos.');
    }

    const { rows: abertos } = await client.query(
      `
      SELECT id
      FROM public.caixa_diario
      WHERE status IN ('ABERTO', 'REABERTO')
        AND id <> $1::uuid
      LIMIT 1
      `,
      [id]
    );
    if (abertos[0]) {
      throw criarErroRepo(409, 'Feche o caixa aberto atual antes de reabrir outro.');
    }

    await client.query(
      `SELECT public.reabrir_caixa($1::uuid, $2::uuid, $3::text)`,
      [id, atorId, motivo]
    );

    const { rows: caixaRows } = await client.query(
      `SELECT * FROM public.caixa_diario WHERE id = $1::uuid`,
      [id]
    );
    const { rows: logRows } = await client.query(
      `
      SELECT *
      FROM public.caixa_reabertura_log
      WHERE caixa_id = $1::uuid
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [id]
    );

    return {
      caixa: caixaRows[0],
      log: logRows[0] || null,
    };
  });
}

export async function listarHistoricoReaberturas(limite = 100) {
  const safeLimit = normalizarLimite(limite, 100);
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
    [safeLimit]
  );
  return rows;
}