import { pool, withAuditContext } from '../config/db.js';

export async function buscarDadosBootstrap() {
  const [catRes, turmaRes, horRes, matRes, calRes, alertaRes, alunoRes] = await Promise.all([
    pool.query(`SELECT * FROM public.categoria ORDER BY ano_inicial ASC, nome ASC`),
    pool.query(`SELECT * FROM public.turma ORDER BY nome ASC`),
    pool.query(`SELECT * FROM public.turma_horario ORDER BY dia_semana ASC, hora_inicio ASC`),
    pool.query(`SELECT * FROM public.matricula ORDER BY created_at DESC`),
    pool.query(`SELECT * FROM public.calendario ORDER BY data_inicial DESC`),
    pool.query(`
      SELECT aa.*, a.nome_completo AS aluno_nome
        FROM public.alerta_abandono aa
        JOIN public.aluno a ON a.id = aa.aluno_id
       ORDER BY aa.created_at DESC
    `),
    pool.query(`SELECT id, nome_completo, data_nascimento, status FROM public.aluno ORDER BY nome_completo ASC`)
  ]);

  return {
    categorias: catRes.rows,
    turmas: turmaRes.rows,
    horarios: horRes.rows,
    matriculas: matRes.rows,
    calendario: calRes.rows,
    alertas: alertaRes.rows,
    alunos: alunoRes.rows
  };
}

export async function inserirCategoria(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.categoria (
        nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
      `,
      [dados.nome, dados.ano_inicial, dados.ano_final, dados.idade_minima, dados.idade_maxima, dados.ativa]
    );
    return res.rows[0];
  });
}

export async function atualizarCategoria(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.categoria
         SET nome = $1,
             ano_inicial = $2,
             ano_final = $3,
             idade_minima = $4,
             idade_maxima = $5,
             ativa = $6
       WHERE id = $7
       RETURNING *
      `,
      [dados.nome, dados.ano_inicial, dados.ano_final, dados.idade_minima, dados.idade_maxima, dados.ativa, id]
    );
    return res.rows[0] || null;
  });
}

export async function inserirTurma(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.turma (categoria_id, nome, capacidade, status)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `,
      [dados.categoria_id, dados.nome, dados.capacidade, dados.status]
    );
    return res.rows[0];
  });
}

export async function atualizarTurma(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.turma
         SET categoria_id = $1,
             nome = $2,
             capacidade = $3,
             status = $4
       WHERE id = $5
       RETURNING *
      `,
      [dados.categoria_id, dados.nome, dados.capacidade, dados.status, id]
    );
    return res.rows[0] || null;
  });
}

export async function inserirHorarioTurma(usuarioId, turmaId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.turma_horario (turma_id, dia_semana, hora_inicio, hora_fim, ativo)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
      `,
      [turmaId, dados.dia_semana, dados.hora_inicio, dados.hora_fim, dados.ativo]
    );
    return res.rows[0];
  });
}

export async function inserirMatricula(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.matricula (
        aluno_id, turma_id, status, data_inicio, data_fim, motivo_status,
        situacao_temporaria, lesao_na_escolinha, situacao_inicio, situacao_dias, observacao_situacao
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING *
      `,
      [
        dados.aluno_id,
        dados.turma_id,
        dados.status,
        dados.data_inicio,
        dados.data_fim,
        dados.motivo_status,
        dados.situacao_temporaria,
        dados.lesao_na_escolinha,
        dados.situacao_inicio,
        dados.situacao_dias,
        dados.observacao_situacao
      ]
    );
    return res.rows[0];
  });
}

export async function atualizarMatricula(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.matricula
         SET aluno_id = $1,
             turma_id = $2,
             status = $3,
             data_inicio = $4,
             data_fim = $5,
             motivo_status = $6,
             situacao_temporaria = $7,
             lesao_na_escolinha = $8,
             situacao_inicio = $9,
             situacao_dias = $10,
             observacao_situacao = $11
       WHERE id = $12
       RETURNING *
      `,
      [
        dados.aluno_id,
        dados.turma_id,
        dados.status,
        dados.data_inicio,
        dados.data_fim,
        dados.motivo_status,
        dados.situacao_temporaria,
        dados.lesao_na_escolinha,
        dados.situacao_inicio,
        dados.situacao_dias,
        dados.observacao_situacao,
        id
      ]
    );
    return res.rows[0] || null;
  });
}

export async function inserirCalendario(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.calendario (
        tipo, descricao, data_inicial, data_final, cobra_mensalidade, gera_atraso, mes_recesso
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
      `,
      [
        dados.tipo,
        dados.descricao,
        dados.data_inicial,
        dados.data_final,
        dados.cobra_mensalidade,
        dados.gera_atraso,
        dados.mes_recesso
      ]
    );
    return res.rows[0];
  });
}

export async function atualizarCalendario(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.calendario
         SET tipo = $1,
             descricao = $2,
             data_inicial = $3,
             data_final = $4,
             cobra_mensalidade = $5,
             gera_atraso = $6,
             mes_recesso = $7
       WHERE id = $8
       RETURNING *
      `,
      [
        dados.tipo,
        dados.descricao,
        dados.data_inicial,
        dados.data_final,
        dados.cobra_mensalidade,
        dados.gera_atraso,
        dados.mes_recesso,
        id
      ]
    );
    return res.rows[0] || null;
  });
}

export async function recalcularAlertasAbandono(usuarioId) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(`SELECT public.atualizar_alertas_abandono() AS total`);
    return { ok: true, processados: Number(res.rows[0]?.total ?? 0) };
  });
}

export async function resolverAlertaAbandono(usuarioId, id) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.alerta_abandono
         SET ativo = false,
             resolvido_em = NOW(),
             resolvido_por = COALESCE($1::uuid, resolvido_por)
       WHERE id = $2
       RETURNING *
      `,
      [usuarioId || null, id]
    );
    return res.rows[0] || null;
  });
}