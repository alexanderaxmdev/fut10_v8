function criarErroRepo(status, mensagem, code) {
  const err = new Error(mensagem);
  err.status = status;
  err.statusCode = status;
  err.publicMessage = mensagem;
  err.expose = true;
  if (code) err.code = code;
  return err;
}

function escaparLike(texto) {
  return String(texto).replace(/[\\%_]/g, '\\$&');
}

function mapearErroPg(erro, fallbackMsg = 'Erro ao processar operação financeira.') {
  const code = erro?.code;
  if (code === '22P02') return criarErroRepo(400, 'Formato de parâmetro inválido.', code);
  if (code === '23505') return criarErroRepo(409, 'Registro duplicado ou já existente.', code);
  if (code === '23503') return criarErroRepo(400, 'Registro relacionado não encontrado.', code);
  if (code === '23514') return criarErroRepo(422, 'Valor fora das regras permitidas.', code);
  if (code === 'P0001') {
    const msg = String(erro?.message || fallbackMsg);
    const status = /permiss[aã]o|autoriz/i.test(msg) ? 403 : 422;
    return criarErroRepo(status, msg, code);
  }
  return erro;
}

export default function criarFinanceiroRepository(pool) {
  return {
    async obterResumo() {
      try {
        const [kpisRes, inadRes] = await Promise.all([
          pool.query(`
            WITH mes AS (
              SELECT date_trunc('month', CURRENT_DATE)::date AS ini,
                     (date_trunc('month', CURRENT_DATE) + interval '1 month')::date AS fim
            )
            SELECT
              COALESCE((
                SELECT SUM(p.valor) FROM public.pagamento p, mes
                WHERE p.status = 'CONFIRMADO' AND p.data_pagamento >= mes.ini AND p.data_pagamento < mes.fim
              ), 0) AS recebido_mes,
              COALESCE((
                SELECT SUM(m.valor_devido) FROM public.mensalidade m
                WHERE m.status IN ('ABERTA', 'PARCIALMENTE_PAGA')
              ), 0) AS aberto,
              COALESCE((
                SELECT SUM(m.valor_devido) FROM public.mensalidade m
                WHERE m.status = 'ATRASADA'
              ), 0) AS atrasado,
              COALESCE((
                SELECT SUM(e.valor) FROM public.estorno e, mes
                WHERE e.created_at >= mes.ini AND e.created_at < mes.fim
              ), 0) AS estornos_mes
          `),
          pool.query(`
            SELECT m.id, m.competencia, m.data_vencimento, m.valor_devido, m.status,
                   a.nome_completo AS aluno_nome
              FROM public.mensalidade m
              JOIN public.aluno a ON a.id = m.aluno_id
             WHERE m.status = 'ATRASADA'
             ORDER BY m.data_vencimento ASC, a.nome_completo ASC
             LIMIT 50
          `),
        ]);
        return { kpis: kpisRes.rows[0], inadimplentes: inadRes.rows };
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao obter resumo financeiro.');
      }
    },

    async listarMensalidades(filtros = {}) {
      try {
        const params = [];
        const where = [];
        if (filtros.competencia) {
          params.push(`${filtros.competencia}-01`);
          where.push(`m.competencia = $${params.length}::date`);
        }
        if (filtros.status) {
          params.push(filtros.status);
          where.push(`m.status = $${params.length}::public.status_mensalidade`);
        }
        if (filtros.busca) {
          params.push(`%${escaparLike(filtros.busca)}%`);
          where.push(
            `(a.nome_completo ILIKE $${params.length} ESCAPE '\\' OR a.cpf ILIKE $${params.length} ESCAPE '\\')`
          );
        }
        const { rows } = await pool.query(
          `
          SELECT m.id, m.aluno_id, m.matricula_id, m.competencia, m.plano_id,
                 m.valor_base, m.desconto, m.valor_devido, m.valor_manual,
                 m.motivo_ajuste, m.data_vencimento, m.status, m.observacao,
                 a.nome_completo AS aluno_nome, a.cpf AS aluno_cpf
            FROM public.mensalidade m
            JOIN public.aluno a ON a.id = m.aluno_id
           ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
           ORDER BY m.competencia DESC, a.nome_completo ASC
           LIMIT 200
          `,
          params
        );
        return rows;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao listar mensalidades.');
      }
    },

    async gerarMensalidades(client, { competencia, data_referencia }) {
      try {
        const { rows } = await client.query(
          `SELECT public.gerar_mensalidades_competencia($1::date, COALESCE($2::date, CURRENT_DATE)) AS inseridas`,
          [competencia, data_referencia || null]
        );
        return Number(rows[0]?.inseridas ?? 0);
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao gerar mensalidades.');
      }
    },

    async recalcularStatus(client) {
      try {
        const { rows } = await client.query(`SELECT public.atualizar_status_mensalidades() AS total`);
        return Number(rows[0]?.total ?? 0);
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao recalcular status das mensalidades.');
      }
    },

    async definirValorManual(client, usuarioId, { mensalidade_id, valor, motivo }) {
      try {
        await client.query(
          `SELECT public.definir_valor_mensalidade_manual($1::uuid, $2::numeric, $3::text, $4::uuid)`,
          [mensalidade_id, valor, motivo, usuarioId]
        );
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao definir valor manual.');
      }
    },

    async listarPagamentos() {
      try {
        const { rows } = await pool.query(`
          SELECT p.id, p.caixa_id, p.responsavel_id, p.valor, p.forma_pagamento,
                 p.status, p.data_pagamento, p.observacao,
                 r.nome AS responsavel_nome,
                 COALESCE(SUM(pm.valor_alocado), 0) AS valor_alocado_total
            FROM public.pagamento p
            LEFT JOIN public.responsavel r ON r.id = p.responsavel_id
            LEFT JOIN public.pagamento_mensalidade pm ON pm.pagamento_id = p.id
           GROUP BY p.id, r.nome
           ORDER BY p.data_pagamento DESC
           LIMIT 150
        `);
        return rows;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao listar pagamentos.');
      }
    },

    async buscarMensalidadePorId(client, id) {
      try {
        const { rows } = await client.query(
          'SELECT id, status, valor_devido FROM public.mensalidade WHERE id = $1::uuid',
          [id]
        );
        return rows[0] || null;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao buscar mensalidade.');
      }
    },

    async criarPagamento(client, usuarioId, p) {
      try {
        const { rows } = await client.query(
          `INSERT INTO public.pagamento
             (caixa_id, responsavel_id, valor, forma_pagamento, usuario_id, data_pagamento, observacao)
           VALUES ($1::uuid, $2::uuid, $3::numeric, $4::public.forma_pagamento, $5::uuid,
                   COALESCE($6::timestamptz, CURRENT_TIMESTAMP), $7)
           RETURNING *`,
          [
            p.caixa_id,
            p.responsavel_id || null,
            p.valor,
            p.forma_pagamento,
            usuarioId,
            p.data_pagamento || null,
            p.observacao || null,
          ]
        );
        return rows[0];
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao registrar pagamento.');
      }
    },

    async alocarPagamento(client, { pagamento_id, mensalidade_id, valor_alocado }) {
      try {
        const { rows: pagRows } = await client.query(
          `SELECT status FROM public.pagamento WHERE id = $1::uuid FOR UPDATE`,
          [pagamento_id]
        );
        if (!pagRows[0]) {
          throw criarErroRepo(404, 'Pagamento não encontrado.');
        }
        if (pagRows[0].status !== 'CONFIRMADO') {
          throw criarErroRepo(409, 'Só é possível alocar pagamento confirmado.');
        }

        const { rows } = await client.query(
          `INSERT INTO public.pagamento_mensalidade (pagamento_id, mensalidade_id, valor_alocado)
           VALUES ($1::uuid, $2::uuid, $3::numeric)
           ON CONFLICT (pagamento_id, mensalidade_id)
           DO UPDATE SET valor_alocado = public.pagamento_mensalidade.valor_alocado + EXCLUDED.valor_alocado
           RETURNING *`,
          [pagamento_id, mensalidade_id, valor_alocado]
        );
        return rows[0];
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao alocar pagamento.');
      }
    },

    async listarEstornos() {
      try {
        const { rows } = await pool.query(`
          SELECT e.id, e.pagamento_id, e.valor, e.motivo, e.created_at, u.nome AS usuario_nome
            FROM public.estorno e
            LEFT JOIN public.usuario u ON u.id = e.usuario_id
           ORDER BY e.created_at DESC
           LIMIT 150
        `);
        return rows;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao listar estornos.');
      }
    },

    async criarEstorno(client, usuarioId, { pagamento_id, valor, motivo }) {
      try {
        const { rows } = await client.query(
          `INSERT INTO public.estorno (pagamento_id, valor, motivo, usuario_id)
           VALUES ($1::uuid, $2::numeric, $3::text, $4::uuid)
           RETURNING *`,
          [pagamento_id, valor, motivo, usuarioId]
        );
        return rows[0];
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao registrar estorno.');
      }
    },

    async listarDescontos() {
      try {
        const { rows } = await pool.query(`
          SELECT d.id, d.aluno_id, d.tipo, d.percentual, d.valor_fixo,
                 d.data_inicio, d.data_fim, d.ativo, d.motivo, d.created_at, a.nome_completo AS aluno_nome
            FROM public.desconto_aluno d
            JOIN public.aluno a ON a.id = d.aluno_id
           ORDER BY d.created_at DESC
           LIMIT 150
        `);
        return rows;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao listar descontos.');
      }
    },

    async criarDesconto(client, usuarioId, d) {
      try {
        const { rows } = await client.query(
          `INSERT INTO public.desconto_aluno
             (aluno_id, tipo, percentual, valor_fixo, data_inicio, data_fim, motivo, criado_por)
           VALUES ($1::uuid, $2::public.tipo_desconto, $3, $4, $5::date, $6::date, $7, $8::uuid)
           RETURNING *`,
          [
            d.aluno_id,
            d.tipo,
            d.percentual ?? null,
            d.valor_fixo ?? null,
            d.data_inicio,
            d.data_fim || null,
            d.motivo || null,
            usuarioId,
          ]
        );
        return rows[0];
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao criar desconto.');
      }
    },

    async listarPlanos() {
      try {
        const { rows } = await pool.query(`
          SELECT id, nome, sessoes_semana, valor_dia_10, valor_dia_20, valor_dia_21, ativo, updated_at
            FROM public.plano_mensalidade
           ORDER BY sessoes_semana ASC, created_at DESC
        `);
        return rows;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao listar planos.');
      }
    },

    async buscarPlanoPorNome(client, nome, excluirId = null) {
      try {
        const params = [String(nome).trim()];
        let sql = 'SELECT id FROM public.plano_mensalidade WHERE LOWER(TRIM(nome)) = LOWER($1)';
        if (excluirId) {
          params.push(excluirId);
          sql += ' AND id != $2::uuid';
        }
        sql += ' LIMIT 1';
        const { rows } = await client.query(sql, params);
        return rows[0] ?? null;
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao buscar plano.');
      }
    },

    async salvarPlano(client, p) {
      try {
        if (p.id) {
          const { rows } = await client.query(
            `UPDATE public.plano_mensalidade
                SET nome = $2, sessoes_semana = $3, valor_dia_10 = $4,
                    valor_dia_20 = $5, valor_dia_21 = $6, ativo = $7
              WHERE id = $1::uuid RETURNING *`,
            [p.id, p.nome, p.sessoes_semana, p.valor_dia_10, p.valor_dia_20, p.valor_dia_21, p.ativo]
          );
          if (!rows[0]) {
            throw criarErroRepo(404, 'Plano de mensalidade não encontrado.');
          }
          return rows[0];
        }
        const { rows } = await client.query(
          `INSERT INTO public.plano_mensalidade (nome, sessoes_semana, valor_dia_10, valor_dia_20, valor_dia_21, ativo)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [p.nome, p.sessoes_semana, p.valor_dia_10, p.valor_dia_20, p.valor_dia_21, p.ativo]
        );
        return rows[0];
      } catch (erro) {
        throw mapearErroPg(erro, 'Falha ao salvar plano.');
      }
    },
  };
}