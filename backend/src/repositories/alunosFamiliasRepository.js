import { pool, withAuditContext } from '../config/db.js';

async function garantirResponsavelPrincipalUnico(client, alunoId, responsavelId, ativo, principal) {
  if (!principal || !ativo) return;

  // Serializa alterações de responsável principal por aluno para evitar corrida com uq_aluno_responsavel_principal
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`aluno_principal:${alunoId}`]);

  await client.query(
    `
    UPDATE public.aluno_responsavel
       SET principal = false
     WHERE aluno_id = $1
       AND responsavel_id <> $2
       AND principal = true
    `,
    [alunoId, responsavelId]
  );
}

export async function buscarDadosBootstrap() {
  const [alunosRes, respRes, arRes, famRes, faRes] = await Promise.all([
    pool.query(`
      SELECT a.id,
             a.nome_completo,
             a.data_nascimento,
             a.cpf,
             a.foto_url,
             a.endereco,
             a.contato_emergencia,
             a.telefone_emergencia,
             a.informacoes_saude,
             a.pe_dominante,
             a.habilidade_estrelas,
             a.status,
             a.created_at,
             a.updated_at,
             (public.desconto_irmaos(a.id) > 0) AS elegivel_desconto_irmao
        FROM public.aluno a
       ORDER BY a.nome_completo ASC
    `),
    pool.query(`
      SELECT id, nome, cpf, telefone, email, ativo, created_at, updated_at
        FROM public.responsavel
       ORDER BY nome ASC
    `),
    pool.query(`
      SELECT aluno_id, responsavel_id, tipo_relacionamento,
             responsavel_legal, responsavel_financeiro, principal, ativo, created_at
        FROM public.aluno_responsavel
    `),
    pool.query(`
      SELECT id, nome, created_at, updated_at
        FROM public.familia
       ORDER BY nome ASC
    `),
    pool.query(`
      SELECT familia_id, aluno_id, ativo, created_at
        FROM public.familia_aluno
    `),
  ]);

  return {
    alunos: alunosRes.rows,
    responsaveis: respRes.rows,
    aluno_responsavel: arRes.rows,
    familias: famRes.rows,
    familia_aluno: faRes.rows,
  };
}

export async function inserirAluno(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.aluno (
        nome_completo, data_nascimento, cpf, foto_url, endereco,
        contato_emergencia, telefone_emergencia, informacoes_saude,
        pe_dominante, habilidade_estrelas, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING id, nome_completo, data_nascimento, cpf, foto_url, endereco,
                contato_emergencia, telefone_emergencia, informacoes_saude,
                pe_dominante, habilidade_estrelas, status, created_at, updated_at
      `,
      [
        dados.nome_completo,
        dados.data_nascimento,
        dados.cpf,
        dados.foto_url,
        dados.endereco,
        dados.contato_emergencia,
        dados.telefone_emergencia,
        dados.informacoes_saude,
        dados.pe_dominante ?? null,
        dados.habilidade_estrelas ?? null,
        dados.status || 'ATIVO',
      ]
    );

    const aluno = res.rows[0];

    if (dados.familia_id) {
      await client.query(
        `
        INSERT INTO public.familia_aluno (familia_id, aluno_id, ativo)
        VALUES ($1, $2, true)
        ON CONFLICT (familia_id, aluno_id) DO UPDATE SET ativo = true
        `,
        [dados.familia_id, aluno.id]
      );
    }

    if (dados.responsavel_vinculo?.responsavel_id) {
      const v = dados.responsavel_vinculo;
      const ativo = v.ativo !== false;
      const principal = Boolean(v.principal);

      await garantirResponsavelPrincipalUnico(
        client,
        aluno.id,
        v.responsavel_id,
        ativo,
        principal
      );

      await client.query(
        `
        INSERT INTO public.aluno_responsavel (
          aluno_id, responsavel_id, tipo_relacionamento,
          responsavel_legal, responsavel_financeiro, principal, ativo
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (aluno_id, responsavel_id) DO UPDATE SET
          tipo_relacionamento = EXCLUDED.tipo_relacionamento,
          responsavel_legal = EXCLUDED.responsavel_legal,
          responsavel_financeiro = EXCLUDED.responsavel_financeiro,
          principal = EXCLUDED.principal,
          ativo = EXCLUDED.ativo
        `,
        [
          aluno.id,
          v.responsavel_id,
          v.tipo_relacionamento,
          Boolean(v.responsavel_legal),
          Boolean(v.responsavel_financeiro),
          principal,
          ativo,
        ]
      );
    }

    return aluno;
  });
}

export async function atualizarAluno(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.aluno
         SET nome_completo = $1,
             data_nascimento = $2,
             cpf = $3,
             foto_url = $4,
             endereco = $5,
             contato_emergencia = $6,
             telefone_emergencia = $7,
             informacoes_saude = $8,
             pe_dominante = $9,
             habilidade_estrelas = $10,
             status = $11
       WHERE id = $12
       RETURNING id, nome_completo, data_nascimento, cpf, foto_url, endereco,
                 contato_emergencia, telefone_emergencia, informacoes_saude,
                 pe_dominante, habilidade_estrelas, status, created_at, updated_at
      `,
      [
        dados.nome_completo,
        dados.data_nascimento,
        dados.cpf,
        dados.foto_url,
        dados.endereco,
        dados.contato_emergencia,
        dados.telefone_emergencia,
        dados.informacoes_saude,
        dados.pe_dominante ?? null,
        dados.habilidade_estrelas ?? null,
        dados.status || 'ATIVO',
        id,
      ]
    );
    return res.rows[0] || null;
  });
}

export async function buscarFichaComplementar(alunoId) {
  const alunoRes = await pool.query(
    `SELECT id FROM public.aluno WHERE id = $1`,
    [alunoId]
  );
  if (alunoRes.rowCount === 0) {
    return null;
  }

  const [matRes, descRes, mensRes, alertaRes] = await Promise.all([
    pool.query(
      `
      SELECT m.*, t.nome AS turma_nome, c.nome AS categoria_nome
        FROM public.matricula m
        JOIN public.turma t ON t.id = m.turma_id
        JOIN public.categoria c ON c.id = t.categoria_id
       WHERE m.aluno_id = $1
       ORDER BY m.created_at DESC
      `,
      [alunoId]
    ),
    pool.query(`SELECT public.desconto_irmaos($1) AS valor`, [alunoId]),
    pool.query(
      `
      SELECT COUNT(*)::int AS total
        FROM public.mensalidade
       WHERE aluno_id = $1 AND status IN ('ABERTA', 'PARCIALMENTE_PAGA', 'ATRASADA')
      `,
      [alunoId]
    ),
    pool.query(
      `SELECT EXISTS (SELECT 1 FROM public.alerta_abandono WHERE aluno_id = $1 AND ativo = true) AS ativo`,
      [alunoId]
    ),
  ]);

  return {
    matriculas: matRes.rows,
    desconto_irmaos_valor: Number(descRes.rows[0]?.valor ?? 0),
    mensalidades_pendentes: Number(mensRes.rows[0]?.total ?? 0),
    alerta_abandono_ativo: Boolean(alertaRes.rows[0]?.ativo),
  };
}

export async function inserirResponsavel(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.responsavel (nome, cpf, telefone, email, ativo)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, nome, cpf, telefone, email, ativo, created_at, updated_at
      `,
      [dados.nome, dados.cpf, dados.telefone, dados.email, dados.ativo !== false]
    );
    return res.rows[0];
  });
}

export async function atualizarResponsavel(usuarioId, id, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      UPDATE public.responsavel
         SET nome = $1, cpf = $2, telefone = $3, email = $4, ativo = $5
       WHERE id = $6
       RETURNING id, nome, cpf, telefone, email, ativo, created_at, updated_at
      `,
      [dados.nome, dados.cpf, dados.telefone, dados.email, dados.ativo !== false, id]
    );
    return res.rows[0] || null;
  });
}

export async function salvarVinculoAlunoResponsavel(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const ativo = dados.ativo !== false;
    const principal = Boolean(dados.principal);

    await garantirResponsavelPrincipalUnico(
      client,
      dados.aluno_id,
      dados.responsavel_id,
      ativo,
      principal
    );

    const res = await client.query(
      `
      INSERT INTO public.aluno_responsavel (
        aluno_id, responsavel_id, tipo_relacionamento,
        responsavel_legal, responsavel_financeiro, principal, ativo
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (aluno_id, responsavel_id) DO UPDATE SET
        tipo_relacionamento = EXCLUDED.tipo_relacionamento,
        responsavel_legal = EXCLUDED.responsavel_legal,
        responsavel_financeiro = EXCLUDED.responsavel_financeiro,
        principal = EXCLUDED.principal,
        ativo = EXCLUDED.ativo
      RETURNING aluno_id, responsavel_id, tipo_relacionamento,
                responsavel_legal, responsavel_financeiro, principal, ativo, created_at
      `,
      [
        dados.aluno_id,
        dados.responsavel_id,
        dados.tipo_relacionamento,
        Boolean(dados.responsavel_legal),
        Boolean(dados.responsavel_financeiro),
        principal,
        ativo,
      ]
    );
    return res.rows[0];
  });
}

export async function inserirFamilia(usuarioId, nome) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `INSERT INTO public.familia (nome) VALUES ($1) RETURNING id, nome, created_at, updated_at`,
      [nome]
    );
    return res.rows[0];
  });
}

export async function atualizarFamilia(usuarioId, id, nome) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `UPDATE public.familia SET nome = $1 WHERE id = $2 RETURNING id, nome, created_at, updated_at`,
      [nome, id]
    );
    return res.rows[0] || null;
  });
}

export async function salvarVinculoFamiliaAluno(usuarioId, dados) {
  return withAuditContext(usuarioId, async (client) => {
    const res = await client.query(
      `
      INSERT INTO public.familia_aluno (familia_id, aluno_id, ativo)
      VALUES ($1, $2, $3)
      ON CONFLICT (familia_id, aluno_id) DO UPDATE SET ativo = EXCLUDED.ativo
      RETURNING familia_id, aluno_id, ativo, created_at
      `,
      [dados.familia_id, dados.aluno_id, dados.ativo !== false]
    );
    return res.rows[0];
  });
}