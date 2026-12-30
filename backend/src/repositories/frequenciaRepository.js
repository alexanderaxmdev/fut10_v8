// src/repositories/frequenciaRepository.js
import { pool, withAuditContext } from '../config/db.js';

const FILTROS_VALIDOS = new Set(['PENDENTES', 'APROVADAS', 'TODAS']);

function sanitizarDocumentoUrl(valor) {
  if (typeof valor !== 'string') return null;
  const limpo = valor.trim();
  if (!limpo) return null;
  if (/^(javascript|data|vbscript):/i.test(limpo)) {
    const err = new Error('URL de documento inválida.');
    err.statusCode = 422;
    throw err;
  }
  return limpo;
}

export default function criarFrequenciaRepository(dbPool = pool) {
  if (!dbPool || typeof dbPool.query !== 'function') {
    throw new Error('dbPool inválido em criarFrequenciaRepository.');
  }

  async function listarChamadaPorTurmaEData(turmaId, dataChamada) {
    const sql = `
      SELECT
        f.id,
        m.turma_id,
        a.id AS aluno_id,
        a.nome_completo AS aluno_nome,
        m.status AS matricula_status,
        $2::date AS data_chamada,
        COALESCE(f.status, 'NAO_MARCADA') AS status,
        COALESCE(f.justificativa, '') AS justificativa,
        COALESCE(f.documento_url, '') AS documento_url,
        f.aprovada_por,
        f.aprovada_em
      FROM public.matricula m
      JOIN public.aluno a ON a.id = m.aluno_id
      LEFT JOIN public.frequencia f
        ON f.turma_id = m.turma_id
       AND f.aluno_id = m.aluno_id
       AND f.data_chamada = $2::date
      WHERE m.turma_id = $1::uuid
        AND m.status = 'ATIVA'
        AND m.data_inicio <= $2::date
        AND (m.data_fim IS NULL OR m.data_fim >= $2::date)
      ORDER BY a.nome_completo;
    `;
    const { rows } = await dbPool.query(sql, [turmaId, dataChamada]);
    return rows;
  }

  async function salvarChamadaEmLote({ turmaId, dataChamada, usuarioId, itens }) {
    return withAuditContext(usuarioId, async (client) => {
      const resultados = [];
      for (const item of itens) {
        const justificativa =
          item.status === 'JUSTIFICADA' ? item.justificativa?.trim() || null : null;
        const documentoUrl = sanitizarDocumentoUrl(item.documento_url);

        const sql = `
          INSERT INTO public.frequencia (
            turma_id, aluno_id, data_chamada, status, justificativa, documento_url, usuario_id
          )
          VALUES ($1::uuid, $2::uuid, $3::date, $4::public.status_frequencia, $5, $6, $7::uuid)
          ON CONFLICT (turma_id, aluno_id, data_chamada)
          DO UPDATE SET
            status = EXCLUDED.status,
            justificativa = EXCLUDED.justificativa,
            documento_url = EXCLUDED.documento_url,
            aprovada_por = CASE
              WHEN EXCLUDED.status = 'JUSTIFICADA'
               AND public.frequencia.status = 'JUSTIFICADA'
              THEN public.frequencia.aprovada_por
              ELSE NULL
            END,
            aprovada_em = CASE
              WHEN EXCLUDED.status = 'JUSTIFICADA'
               AND public.frequencia.status = 'JUSTIFICADA'
              THEN public.frequencia.aprovada_em
              ELSE NULL
            END,
            usuario_id = EXCLUDED.usuario_id
          RETURNING *;
        `;
        const { rows } = await client.query(sql, [
          turmaId,
          item.aluno_id,
          dataChamada,
          item.status,
          justificativa,
          documentoUrl,
          usuarioId,
        ]);
        resultados.push(rows[0]);
      }
      return resultados;
    });
  }

  async function listarJustificativas({ turmaId, filtro }) {
    const filtroNorm = FILTROS_VALIDOS.has(String(filtro || '').toUpperCase())
      ? String(filtro).toUpperCase()
      : 'PENDENTES';

    const condicoes = [`f.status = 'JUSTIFICADA'`];
    const params = [];

    if (turmaId) {
      params.push(turmaId);
      condicoes.push(`f.turma_id = $${params.length}::uuid`);
    }

    if (filtroNorm === 'PENDENTES') {
      condicoes.push(`f.aprovada_por IS NULL`);
    } else if (filtroNorm === 'APROVADAS') {
      condicoes.push(`f.aprovada_por IS NOT NULL`);
    }

    const sql = `
      SELECT
        f.id,
        f.data_chamada,
        t.nome AS turma_nome,
        a.nome_completo AS aluno_nome,
        f.justificativa,
        f.documento_url,
        f.aprovada_por,
        f.aprovada_em
      FROM public.frequencia f
      JOIN public.turma t ON t.id = f.turma_id
      JOIN public.aluno a ON a.id = f.aluno_id
      WHERE ${condicoes.join(' AND ')}
      ORDER BY f.data_chamada DESC, a.nome_completo;
    `;
    const { rows } = await dbPool.query(sql, params);
    return rows;
  }

  async function aprovarJustificativa({ id, aprovadaPor }) {
    return withAuditContext(aprovadaPor, async (client) => {
      const sql = `
        UPDATE public.frequencia
           SET aprovada_por = $2::uuid,
               aprovada_em = CURRENT_TIMESTAMP
         WHERE id = $1::uuid
           AND status = 'JUSTIFICADA'
        RETURNING *;
      `;
      const { rows } = await client.query(sql, [id, aprovadaPor]);
      return rows[0] || null;
    });
  }

  async function listarHistorico({ alunoId, inicio, fim }) {
    const condicoes = [`f.aluno_id = $1::uuid`];
    const params = [alunoId];

    if (inicio) {
      params.push(inicio);
      condicoes.push(`f.data_chamada >= $${params.length}::date`);
    }
    if (fim) {
      params.push(fim);
      condicoes.push(`f.data_chamada <= $${params.length}::date`);
    }

    const sql = `
      SELECT
        f.id,
        f.data_chamada,
        t.nome AS turma_nome,
        f.status,
        f.justificativa,
        f.aprovada_em
      FROM public.frequencia f
      JOIN public.turma t ON t.id = f.turma_id
      WHERE ${condicoes.join(' AND ')}
      ORDER BY f.data_chamada DESC;
    `;
    const { rows } = await dbPool.query(sql, params);
    return rows;
  }

  async function verificarAlertasAbandono() {
    const { rows } = await dbPool.query(`SELECT public.atualizar_alertas_abandono() AS total;`);
    return Number(rows[0]?.total ?? 0);
  }

  async function listarAlertas({ somenteAtivos }) {
    const whereAtivo = somenteAtivos ? `WHERE aa.ativo = true` : '';
    const sql = `
      SELECT
        aa.id,
        aa.aluno_id,
        a.nome_completo AS aluno_nome,
        aa.faltas_consecutivas,
        aa.data_ultima_falta,
        aa.ativo,
        aa.resolvido_por,
        aa.resolvido_em,
        aa.created_at
      FROM public.alerta_abandono aa
      JOIN public.aluno a ON a.id = aa.aluno_id
      ${whereAtivo}
      ORDER BY aa.ativo DESC, aa.faltas_consecutivas DESC, aa.data_ultima_falta DESC;
    `;
    const { rows } = await dbPool.query(sql);
    return rows;
  }

  async function resolverAlerta({ id, resolvidoPor }) {
    return withAuditContext(resolvidoPor, async (client) => {
      const sql = `
        UPDATE public.alerta_abandono
           SET ativo = false,
               resolvido_por = $2::uuid,
               resolvido_em = CURRENT_TIMESTAMP
         WHERE id = $1::uuid
           AND ativo = true
        RETURNING *;
      `;
      const { rows } = await client.query(sql, [id, resolvidoPor]);
      return rows[0] || null;
    });
  }

  return {
    listarChamadaPorTurmaEData,
    salvarChamadaEmLote,
    listarJustificativas,
    aprovarJustificativa,
    listarHistorico,
    verificarAlertasAbandono,
    listarAlertas,
    resolverAlerta,
  };
}