import { pool, withAuditContext } from '../config/db.js';

export async function listarProdutos() {
  const { rows } = await pool.query(`
    SELECT
      id,
      nome,
      tipo,
      preco_atual,
      estoque_atual,
      estoque_minimo,
      ativo,
      created_at,
      updated_at
    FROM public.produto
    ORDER BY ativo DESC, nome ASC
  `);
  return rows;
}

export async function criarProduto(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows } = await client.query(
      `
      INSERT INTO public.produto (nome, tipo, preco_atual, estoque_atual, estoque_minimo, ativo)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
      `,
      [
        dados.nome,
        dados.tipo ?? null,
        dados.preco_atual,
        dados.estoque_atual ?? 0,
        dados.estoque_minimo ?? 0,
        dados.ativo ?? true,
      ]
    );
    return rows[0];
  });
}

export async function atualizarProduto(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows } = await client.query(
      `
      UPDATE public.produto
         SET nome = COALESCE($2, nome),
             tipo = COALESCE($3, tipo),
             preco_atual = COALESCE($4, preco_atual),
             estoque_minimo = COALESCE($5, estoque_minimo),
             ativo = COALESCE($6, ativo)
       WHERE id = $1
       RETURNING *
      `,
      [id, dados.nome, dados.tipo, dados.preco_atual, dados.estoque_minimo, dados.ativo]
    );
    return rows[0] || null;
  });
}

export async function listarMovimentosEstoque() {
  const { rows } = await pool.query(`
    SELECT
      em.id,
      em.produto_id,
      p.nome AS produto_nome,
      em.quantidade,
      em.tipo,
      em.venda_id,
      em.usuario_id,
      em.observacao,
      em.created_at
    FROM public.estoque_movimento em
    JOIN public.produto p ON p.id = em.produto_id
    ORDER BY em.created_at DESC
    LIMIT 200
  `);
  return rows;
}

export async function registrarMovimentoEstoque(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows } = await client.query(
      `
      INSERT INTO public.estoque_movimento (produto_id, quantidade, tipo, venda_id, usuario_id, observacao)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
      `,
      [
        dados.produto_id,
        dados.quantidade,
        dados.tipo,
        dados.venda_id ?? null,
        usuarioId,
        dados.observacao ?? null,
      ]
    );
    return rows[0];
  });
}

export async function listarVendas() {
  const { rows } = await pool.query(`
    SELECT
      v.id,
      v.aluno_id,
      a.nome_completo AS aluno_nome,
      v.responsavel_id,
      v.valor_total,
      v.status,
      v.fiado_autorizado,
      v.exceder_limite_autorizado,
      v.motivo_fiado,
      v.fiado_data_limite,
      v.created_at
    FROM public.venda v
    LEFT JOIN public.aluno a ON a.id = v.aluno_id
    ORDER BY v.created_at DESC
    LIMIT 200
  `);
  return rows;
}

export async function criarVendaCompleta(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows: vendaRows } = await client.query(
      `
      INSERT INTO public.venda (
        aluno_id,
        responsavel_id,
        status,
        fiado_autorizado,
        exceder_limite_autorizado,
        autorizado_por,
        motivo_fiado
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
      `,
      [
        dados.aluno_id ?? null,
        dados.responsavel_id ?? null,
        dados.fiado_autorizado ? 'FIADO' : 'ABERTA',
        Boolean(dados.fiado_autorizado),
        Boolean(dados.exceder_limite_autorizado),
        dados.fiado_autorizado ? usuarioId : null,
        dados.fiado_autorizado ? dados.motivo_fiado : null,
      ]
    );
    const venda = vendaRows[0];

    for (const item of dados.itens) {
      const { rows: prodRows } = await client.query(
        `SELECT preco_atual FROM public.produto WHERE id = $1 AND ativo = true`,
        [item.produto_id]
      );
      if (!prodRows[0]) {
        const err = new Error('Produto não encontrado ou inativo.');
        err.statusCode = 404;
        throw err;
      }

      // Dispara validar_item_venda_estoque, atualizar_total_venda e movimentar_estoque_item_venda
      await client.query(
        `
        INSERT INTO public.item_venda (venda_id, produto_id, quantidade, preco_unitario)
        VALUES ($1, $2, $3, $4)
        `,
        [venda.id, item.produto_id, item.quantidade, prodRows[0].preco_atual]
      );
    }

    if (!dados.fiado_autorizado && dados.pagamento) {
      const { rows: caixaRows } = await client.query(
        `
        SELECT id
          FROM public.caixa_diario
         WHERE status IN ('ABERTO', 'REABERTO')
         ORDER BY data_referencia DESC
         LIMIT 1
        `
      );
      if (!caixaRows[0]) {
        const err = new Error('Não há caixa aberto ou reaberto para registrar o pagamento.');
        err.statusCode = 422;
        throw err;
      }

      const { rows: vendaAtual } = await client.query(
        `SELECT valor_total FROM public.venda WHERE id = $1`,
        [venda.id]
      );
      const valorPagamento = Number(dados.pagamento.valor ?? vendaAtual[0].valor_total);

      const { rows: pagRows } = await client.query(
        `
        INSERT INTO public.pagamento_venda (venda_id, caixa_id, valor, forma_pagamento, usuario_id)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        `,
        [venda.id, caixaRows[0].id, valorPagamento, dados.pagamento.forma_pagamento, usuarioId]
      );

      const parcelas = Number(dados.pagamento.total_parcelas || 1);
      if (dados.pagamento.forma_pagamento === 'CREDITO' && parcelas > 1) {
        const base = Number((valorPagamento / parcelas).toFixed(2));
        let acumulado = 0;

        for (let i = 1; i <= parcelas; i += 1) {
          const valorParcela =
            i === parcelas ? Number((valorPagamento - acumulado).toFixed(2)) : base;
          acumulado = Number((acumulado + valorParcela).toFixed(2));

          await client.query(
            `
            INSERT INTO public.parcelamento_cartao (pagamento_venda_id, parcela, total_parcelas, valor, vencimento)
            VALUES ($1, $2, $3, $4, (CURRENT_DATE + ($2 * INTERVAL '30 days'))::date)
            `,
            [pagRows[0].id, i, parcelas, valorParcela]
          );
        }
      }
    }

    const { rows: finalRows } = await client.query(
      `SELECT * FROM public.venda WHERE id = $1`,
      [venda.id]
    );
    return finalRows[0];
  });
}

export async function listarFiadosAtrasados() {
  const { rows } = await pool.query(`
    SELECT
      vw.venda_id,
      vw.aluno_id,
      a.nome_completo AS aluno_nome,
      vw.responsavel_id,
      vw.valor_total,
      vw.fiado_data_limite,
      vw.dias_uteis_em_aberto
    FROM public.vw_fiados_atrasados vw
    LEFT JOIN public.aluno a ON a.id = vw.aluno_id
    ORDER BY vw.dias_uteis_em_aberto DESC, vw.fiado_data_limite ASC
  `);
  return rows;
}

export async function registrarEstornoVenda(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows } = await client.query(
      `
      INSERT INTO public.estorno_venda (pagamento_venda_id, valor, motivo, usuario_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `,
      [dados.pagamento_venda_id, dados.valor, dados.motivo, usuarioId]
    );
    return rows[0];
  });
}

export async function listarCreditos() {
  const { rows } = await pool.query(`
    SELECT
      cc.id,
      cc.aluno_id,
      a.nome_completo AS aluno_nome,
      cc.responsavel_id,
      cc.limite,
      cc.bloqueado,
      cc.motivo_bloqueio,
      cc.updated_at
    FROM public.credito_cliente cc
    JOIN public.aluno a ON a.id = cc.aluno_id
    ORDER BY a.nome_completo ASC
  `);
  return rows;
}

export async function salvarCreditoCliente(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const { rows } = await client.query(
      `
      INSERT INTO public.credito_cliente (aluno_id, responsavel_id, limite, bloqueado, motivo_bloqueio)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (aluno_id) DO UPDATE
         SET responsavel_id = COALESCE(EXCLUDED.responsavel_id, credito_cliente.responsavel_id),
             limite = EXCLUDED.limite,
             bloqueado = EXCLUDED.bloqueado,
             motivo_bloqueio = EXCLUDED.motivo_bloqueio
      RETURNING *
      `,
      [
        dados.aluno_id,
        dados.responsavel_id ?? null,
        dados.limite,
        Boolean(dados.bloqueado),
        dados.bloqueado ? dados.motivo_bloqueio : null,
      ]
    );
    return rows[0];
  });
}
