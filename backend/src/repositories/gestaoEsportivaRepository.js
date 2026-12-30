import { pool, withAuditContext } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroDominio(mensagem, statusCode, code) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

function mapearErroPg(err, contexto = 'registro') {
  if (!err || !err.code) return err;

  if (err.code === 'P0001') {
    return criarErroDominio(err.message || `Regra de negócio violada em ${contexto}.`, 422, err.code);
  }
  if (err.code === '23503') {
    return criarErroDominio(`Referência inválida ao salvar ${contexto}.`, 400, err.code);
  }
  if (err.code === '23505') {
    return criarErroDominio(`Já existe um ${contexto} com esses dados.`, 409, err.code);
  }
  if (err.code === '23514') {
    return criarErroDominio(`Dados inválidos segundo as regras de ${contexto}.`, 400, err.code);
  }
  if (err.code === '22P02') {
    return criarErroDominio('Identificador ou formato de dado inválido.', 400, err.code);
  }
  return err;
}

function normalizarUuidOpcional(valor) {
  if (!valor) return null;
  const str = String(valor).trim();
  return UUID_REGEX.test(str) ? str : null;
}

export async function buscarDadosBootstrap() {
  const [catRes, turmaRes, horRes, matRes, calRes, alertaRes, alunoRes] = await Promise.all([
    pool.query(`
      SELECT id, nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa, created_at
        FROM public.categoria
       ORDER BY ano_inicial ASC, nome ASC
    `),
    pool.query(`
      SELECT id, categoria_id, nome, capacidade, status, created_at
        FROM public.turma
       ORDER BY nome ASC
    `),
    pool.query(`
      SELECT id, turma_id, dia_semana, hora_inicio, hora_fim, ativo
        FROM public.turma_horario
       ORDER BY dia_semana ASC, hora_inicio ASC
    `),
    pool.query(`
      SELECT id, aluno_id, turma_id, status, data_inicio, data_fim, motivo_status,
             situacao_temporaria, lesao_na_escolinha, situacao_inicio, situacao_dias,
             observacao_situacao, created_at
        FROM public.matricula
       ORDER BY created_at DESC
    `),
    pool.query(`
      SELECT id, tipo, descricao, data_inicial, data_final,
             cobra_mensalidade, gera_atraso, mes_recesso, created_at
        FROM public.calendario
       ORDER BY data_inicial DESC
    `),
    pool.query(`
      SELECT aa.id, aa.aluno_id, aa.ativo, aa.resolvido_em, aa.resolvido_por, aa.created_at,
             a.nome_completo AS aluno_nome
        FROM public.alerta_abandono aa
        JOIN public.aluno a ON a.id = aa.aluno_id
       ORDER BY aa.created_at DESC
    `),
    pool.query(`
      SELECT id, nome_completo, data_nascimento, status
        FROM public.aluno
       ORDER BY nome_completo ASC
    `),
  ]);

  return {
    categorias: catRes.rows,
    turmas: turmaRes.rows,
    horarios: horRes.rows,
    matriculas: matRes.rows,
    calendario: calRes.rows,
    alertas: alertaRes.rows,
    alunos: alunoRes.rows,
  };
}

export async function inserirCategoria(usuarioId, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        INSERT INTO public.categoria (
          nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa, created_at, updated_at
        `,
        [dados.nome, dados.ano_inicial, dados.ano_final, dados.idade_minima, dados.idade_maxima, dados.ativa]
      );
      return res.rows[0];
    });
  } catch (err) {
    throw mapearErroPg(err, 'categoria');
  }
}

export async function atualizarCategoria(usuarioId, id, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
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
         RETURNING id, nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa, created_at, updated_at
        `,
        [dados.nome, dados.ano_inicial, dados.ano_final, dados.idade_minima, dados.idade_maxima, dados.ativa, id]
      );
      return res.rows[0] || null;
    });
  } catch (err) {
    throw mapearErroPg(err, 'categoria');
  }
}

export async function inserirTurma(usuarioId, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        INSERT INTO public.turma (categoria_id, nome, capacidade, status)
        VALUES ($1, $2, $3, $4)
        RETURNING id, categoria_id, nome, capacidade, status, created_at, updated_at
        `,
        [dados.categoria_id, dados.nome, dados.capacidade, dados.status]
      );
      return res.rows[0];
    });
  } catch (err) {
    throw mapearErroPg(err, 'turma');
  }
}

export async function atualizarTurma(usuarioId, id, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        UPDATE public.turma
           SET categoria_id = $1,
               nome = $2,
               capacidade = $3,
               status = $4
         WHERE id = $5
         RETURNING id, categoria_id, nome, capacidade, status, created_at, updated_at
        `,
        [dados.categoria_id, dados.nome, dados.capacidade, dados.status, id]
      );
      return res.rows[0] || null;
    });
  } catch (err) {
    throw mapearErroPg(err, 'turma');
  }
}

export async function inserirHorarioTurma(usuarioId, turmaId, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        INSERT INTO public.turma_horario (turma_id, dia_semana, hora_inicio, hora_fim, ativo)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, turma_id, dia_semana, hora_inicio, hora_fim, ativo
        `,
        [turmaId, dados.dia_semana, dados.hora_inicio, dados.hora_fim, dados.ativo]
      );
      return res.rows[0];
    });
  } catch (err) {
    throw mapearErroPg(err, 'horário da turma');
  }
}

export async function inserirMatricula(usuarioId, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        INSERT INTO public.matricula (
          aluno_id, turma_id, status, data_inicio, data_fim, motivo_status,
          situacao_temporaria, lesao_na_escolinha, situacao_inicio, situacao_dias, observacao_situacao
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id, aluno_id, turma_id, status, situacao_temporaria, lesao_na_escolinha,
                  motivo_status, data_inicio, data_fim, situacao_inicio, situacao_dias,
                  observacao_situacao, created_at, updated_at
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
        ]
      );
      return res.rows[0];
    });
  } catch (err) {
    throw mapearErroPg(err, 'matrícula');
  }
}

export async function atualizarMatricula(usuarioId, id, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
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
         RETURNING id, aluno_id, turma_id, status, situacao_temporaria, lesao_na_escolinha,
                   motivo_status, data_inicio, data_fim, situacao_inicio, situacao_dias,
                   observacao_situacao, created_at, updated_at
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
          id,
        ]
      );
      return res.rows[0] || null;
    });
  } catch (err) {
    throw mapearErroPg(err, 'matrícula');
  }
}

export async function inserirCalendario(usuarioId, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        INSERT INTO public.calendario (
          tipo, descricao, data_inicial, data_final, cobra_mensalidade, gera_atraso, mes_recesso
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, data_inicial, data_final, tipo, cobra_mensalidade, gera_atraso, descricao, mes_recesso, created_at
        `,
        [
          dados.tipo,
          dados.descricao,
          dados.data_inicial,
          dados.data_final,
          dados.cobra_mensalidade,
          dados.gera_atraso,
          dados.mes_recesso,
        ]
      );
      return res.rows[0];
    });
  } catch (err) {
    throw mapearErroPg(err, 'calendário');
  }
}

export async function atualizarCalendario(usuarioId, id, dados) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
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
         RETURNING id, data_inicial, data_final, tipo, cobra_mensalidade, gera_atraso, descricao, mes_recesso, created_at
        `,
        [
          dados.tipo,
          dados.descricao,
          dados.data_inicial,
          dados.data_final,
          dados.cobra_mensalidade,
          dados.gera_atraso,
          dados.mes_recesso,
          id,
        ]
      );
      return res.rows[0] || null;
    });
  } catch (err) {
    throw mapearErroPg(err, 'calendário');
  }
}

export async function recalcularAlertasAbandono(usuarioId) {
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(`SELECT public.atualizar_alertas_abandono() AS total`);
      return { ok: true, processados: Number(res.rows[0]?.total ?? 0) };
    });
  } catch (err) {
    throw mapearErroPg(err, 'recálculo de alertas');
  }
}

export async function resolverAlertaAbandono(usuarioId, id) {
  const usuarioUuid = normalizarUuidOpcional(usuarioId);
  try {
    return await withAuditContext(usuarioId, async (client) => {
      const res = await client.query(
        `
        UPDATE public.alerta_abandono
           SET ativo = false,
               resolvido_em = COALESCE(resolvido_em, NOW()),
               resolvido_por = COALESCE(resolvido_por, $1::uuid)
         WHERE id = $2
         RETURNING id, aluno_id, faltas_consecutivas, data_ultima_falta, ativo, resolvido_por, resolvido_em, created_at
        `,
        [usuarioUuid, id]
      );
      return res.rows[0] || null;
    });
  } catch (err) {
    throw mapearErroPg(err, 'alerta de abandono');
  }
}