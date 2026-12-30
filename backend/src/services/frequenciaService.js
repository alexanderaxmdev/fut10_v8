// src/services/frequenciaService.js

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_VALIDOS = new Set([
  'PRESENTE',
  'AUSENTE',
  'JUSTIFICADA',
  'NAO_MARCADA',
]);
const FILTROS_JUSTIFICATIVA = new Set(['PENDENTES', 'APROVADAS', 'TODAS']);

function criarErro(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function isUuid(valor) {
  return typeof valor === 'string' && UUID_REGEX.test(valor.trim());
}

function isDataValida(valor) {
  if (typeof valor !== 'string' || !DATA_REGEX.test(valor.trim())) return false;
  const [ano, mes, dia] = valor.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    dt.getUTCFullYear() === ano &&
    dt.getUTCMonth() === mes - 1 &&
    dt.getUTCDate() === dia
  );
}

function temPermissao(usuario, codigo, perfisPermitidos = []) {
  if (!usuario) return false;
  if (usuario.perfil === 'ADMIN') return true;
  const perms = Array.isArray(usuario.permissoes) ? usuario.permissoes : [];
  if (perms.includes(codigo)) return true;
  if (usuario.perfil && perfisPermitidos.includes(usuario.perfil)) return true;
  return false;
}

export default function criarFrequenciaService(frequenciaRepository) {
  if (!frequenciaRepository) {
    throw new Error('frequenciaRepository é obrigatório em criarFrequenciaService.');
  }

  async function carregarChamada({ turmaId, dataChamada }) {
    if (!isUuid(turmaId)) {
      throw criarErro('Informe uma turma válida (UUID).', 400);
    }
    if (!isDataValida(dataChamada)) {
      throw criarErro('Informe uma data válida (YYYY-MM-DD).', 400);
    }
    return frequenciaRepository.listarChamadaPorTurmaEData(
      turmaId.trim(),
      dataChamada.trim()
    );
  }

  async function salvarChamada({
    turmaId,
    dataChamada,
    usuarioId,
    usuario,
    itens,
  }) {
    if (!isUuid(usuarioId)) {
      throw criarErro('Usuário não autenticado.', 401);
    }
    if (!temPermissao(usuario, 'CHAMADA_FAZER', ['PROFESSOR', 'OPERADOR'])) {
      throw criarErro('Sem permissão para registrar chamada.', 403);
    }
    if (!isUuid(turmaId)) {
      throw criarErro('Informe uma turma válida (UUID).', 400);
    }
    if (!isDataValida(dataChamada)) {
      throw criarErro('Informe uma data válida (YYYY-MM-DD).', 400);
    }
    if (!Array.isArray(itens) || itens.length === 0) {
      throw criarErro('Nenhum aluno foi enviado para salvar na chamada.', 422);
    }

    const itensNormalizados = itens.map((item, idx) => {
      if (!item || typeof item !== 'object') {
        throw criarErro(`Item #${idx + 1} da chamada é inválido.`, 422);
      }
      if (!isUuid(item.aluno_id)) {
        throw criarErro(`Item #${idx + 1} está com aluno_id inválido.`, 422);
      }
      if (!STATUS_VALIDOS.has(item.status)) {
        throw criarErro(`Status inválido: ${item.status}.`, 422);
      }
      const justificativa =
        typeof item.justificativa === 'string' ? item.justificativa.trim() : '';
      if (item.status === 'JUSTIFICADA' && !justificativa) {
        throw criarErro(
          `Informe a justificativa para o aluno ${item.aluno_nome || item.aluno_id}.`,
          422
        );
      }
      return {
        ...item,
        aluno_id: item.aluno_id.trim(),
        justificativa: justificativa || null,
      };
    });

    return frequenciaRepository.salvarChamadaEmLote({
      turmaId: turmaId.trim(),
      dataChamada: dataChamada.trim(),
      usuarioId: usuarioId.trim(),
      itens: itensNormalizados,
    });
  }

  async function listarJustificativas({ turmaId, filtro = 'PENDENTES' }) {
    if (turmaId !== null && turmaId !== undefined && turmaId !== '' && !isUuid(turmaId)) {
      throw criarErro('Parâmetro turma_id inválido.', 400);
    }
    const filtroNorm = String(filtro || 'PENDENTES').toUpperCase();
    if (!FILTROS_JUSTIFICATIVA.has(filtroNorm)) {
      throw criarErro('Filtro inválido (use PENDENTES, APROVADAS ou TODAS).', 400);
    }
    return frequenciaRepository.listarJustificativas({
      turmaId: turmaId ? turmaId.trim() : null,
      filtro: filtroNorm,
    });
  }

  async function aprovarJustificativa({ id, aprovadaPor, usuario }) {
    if (!isUuid(aprovadaPor)) {
      throw criarErro('Usuário não autenticado.', 401);
    }
    if (!temPermissao(usuario, 'FALTA_APROVAR', [])) {
      throw criarErro('Sem permissão para aprovar falta justificada.', 403);
    }
    if (!isUuid(id)) {
      throw criarErro('Informe um ID válido da falta justificada.', 400);
    }

    const aprovada = await frequenciaRepository.aprovarJustificativa({
      id: id.trim(),
      aprovadaPor: aprovadaPor.trim(),
    });

    if (!aprovada) {
      throw criarErro('Falta justificada não encontrada.', 404);
    }

    return aprovada;
  }

  async function consultarHistorico({ alunoId, inicio, fim }) {
    if (!isUuid(alunoId)) {
      throw criarErro('Informe um aluno válido (UUID).', 400);
    }
    if (inicio && !isDataValida(inicio)) {
      throw criarErro('Data inicial inválida (YYYY-MM-DD).', 400);
    }
    if (fim && !isDataValida(fim)) {
      throw criarErro('Data final inválida (YYYY-MM-DD).', 400);
    }
    if (inicio && fim && inicio.trim() > fim.trim()) {
      throw criarErro('Data inicial não pode ser maior que a data final.', 422);
    }

    return frequenciaRepository.listarHistorico({
      alunoId: alunoId.trim(),
      inicio: inicio ? inicio.trim() : null,
      fim: fim ? fim.trim() : null,
    });
  }

  async function verificarAlertas({ usuario } = {}) {
    if (usuario && !temPermissao(usuario, 'CHAMADA_FAZER', ['PROFESSOR', 'OPERADOR'])) {
      throw criarErro('Sem permissão para verificar alertas.', 403);
    }
    const total = await frequenciaRepository.verificarAlertasAbandono();
    return { total };
  }

  async function listarAlertas({ somenteAtivos = true }) {
    return frequenciaRepository.listarAlertas({ somenteAtivos: Boolean(somenteAtivos) });
  }

  async function resolverAlerta({ id, resolvidoPor, usuario }) {
    if (!isUuid(resolvidoPor)) {
      throw criarErro('Usuário não autenticado.', 401);
    }
    if (!temPermissao(usuario, 'FALTA_APROVAR', [])) {
      throw criarErro('Sem permissão para resolver alertas de abandono.', 403);
    }
    if (!isUuid(id)) {
      throw criarErro('Informe um ID válido do alerta.', 400);
    }

    const resolvido = await frequenciaRepository.resolverAlerta({
      id: id.trim(),
      resolvidoPor: resolvidoPor.trim(),
    });

    if (!resolvido) {
      throw criarErro('Alerta não encontrado ou já foi resolvido.', 404);
    }

    return resolvido;
  }

  return {
    carregarChamada,
    salvarChamada,
    listarJustificativas,
    aprovarJustificativa,
    consultarHistorico,
    verificarAlertas,
    listarAlertas,
    resolverAlerta,
  };
}