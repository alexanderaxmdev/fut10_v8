// src/services/frequenciaService.js

export default function criarFrequenciaService(frequenciaRepository) {
  const STATUS_VALIDOS = ['PRESENTE', 'AUSENTE', 'JUSTIFICADA', 'NAO_MARCADA'];

  async function carregarChamada({ turmaId, dataChamada }) {
    if (!turmaId || !dataChamada) {
      throw new Error('Informe a turma e a data da chamada.');
    }
    return frequenciaRepository.listarChamadaPorTurmaEData(turmaId, dataChamada);
  }

  async function salvarChamada({ turmaId, dataChamada, usuarioId, itens }) {
    if (!turmaId || !dataChamada) {
      throw new Error('Informe a turma e a data da chamada.');
    }
    if (!usuarioId) {
      throw new Error('Informe o ID do usuário que está fazendo a chamada.');
    }
    if (!Array.isArray(itens) || itens.length === 0) {
      throw new Error('Nenhum aluno foi enviado para salvar na chamada.');
    }

    for (const item of itens) {
      if (!item.aluno_id) {
        throw new Error('Um dos itens da chamada está sem o ID do aluno.');
      }
      if (!STATUS_VALIDOS.includes(item.status)) {
        throw new Error(`Status inválido: ${item.status}.`);
      }
      if (item.status === 'JUSTIFICADA' && !item.justificativa?.trim()) {
        throw new Error(
          `Informe a justificativa para o aluno ${item.aluno_nome || item.aluno_id}.`
        );
      }
    }

    return frequenciaRepository.salvarChamadaEmLote({
      turmaId,
      dataChamada,
      usuarioId,
      itens,
    });
  }

  async function listarJustificativas({ turmaId, filtro = 'PENDENTES' }) {
    return frequenciaRepository.listarJustificativas({
      turmaId: turmaId || null,
      filtro,
    });
  }

  async function aprovarJustificativa({ id, aprovadaPor }) {
    if (!id) {
      throw new Error('Informe o ID da falta justificada.');
    }
    if (!aprovadaPor) {
      throw new Error('Informe o ID do usuário que está aprovando a falta.');
    }

    const aprovada = await frequenciaRepository.aprovarJustificativa({
      id,
      aprovadaPor,
    });

    if (!aprovada) {
      throw new Error('Falta justificada não encontrada.');
    }

    return aprovada;
  }

  async function consultarHistorico({ alunoId, inicio, fim }) {
    if (!alunoId) {
      throw new Error('Informe o aluno para consultar o histórico.');
    }
    return frequenciaRepository.listarHistorico({
      alunoId,
      inicio: inicio || null,
      fim: fim || null,
    });
  }

  async function verificarAlertas() {
    const total = await frequenciaRepository.verificarAlertasAbandono();
    return { total };
  }

  async function listarAlertas({ somenteAtivos = true }) {
    return frequenciaRepository.listarAlertas({ somenteAtivos });
  }

  async function resolverAlerta({ id, resolvidoPor }) {
    if (!id) {
      throw new Error('Informe o ID do alerta.');
    }
    if (!resolvidoPor) {
      throw new Error('Informe o ID do usuário que está resolvendo o alerta.');
    }

    const resolvido = await frequenciaRepository.resolverAlerta({
      id,
      resolvidoPor,
    });

    if (!resolvido) {
      throw new Error('Alerta não encontrado ou já foi resolvido.');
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