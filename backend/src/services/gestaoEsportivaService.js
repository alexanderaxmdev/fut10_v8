import * as repo from '../repositories/gestaoEsportivaRepository.js';

const STATUS_TURMA_VALIDOS = new Set(['ATIVA', 'INATIVA']);
const STATUS_MATRICULA_VALIDOS = new Set(['ATIVA', 'INATIVA', 'CANCELADA', 'TRANSFERIDA']);
const SITUACAO_TEMP_VALIDAS = new Set(['NORMAL', 'AFASTADO', 'SUSPENSO']);
const TIPOS_CALENDARIO_VALIDOS = new Set([
  'NORMAL',
  'FERIADO',
  'RECESSO',
  'FERIAS',
  'SEM_TREINO',
  'EVENTO_ESPECIAL'
]);

function textoLimpo(val) {
  return String(val ?? '').trim();
}

function erroValidacao(mensagem, statusCode = 400) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  return err;
}

export async function obterBootstrap() {
  return repo.buscarDadosBootstrap();
}

function validarCategoria(body) {
  const nome = textoLimpo(body.nome);
  const ano_inicial = Number(body.ano_inicial);
  const ano_final = Number(body.ano_final);
  const idade_minima =
    body.idade_minima === undefined || body.idade_minima === null || body.idade_minima === ''
      ? null
      : Number(body.idade_minima);
  const idade_maxima =
    body.idade_maxima === undefined || body.idade_maxima === null || body.idade_maxima === ''
      ? null
      : Number(body.idade_maxima);
  const ativa = body.ativa !== false && body.ativa !== 'false';

  if (!nome || !Number.isInteger(ano_inicial) || !Number.isInteger(ano_final)) {
    throw erroValidacao('Nome, ano inicial e ano final são obrigatórios.');
  }
  if (ano_inicial > ano_final) {
    throw erroValidacao('Ano inicial não pode ser maior que o ano final.');
  }
  if (
    idade_minima !== null &&
    idade_maxima !== null &&
    (!Number.isInteger(idade_minima) || !Number.isInteger(idade_maxima) || idade_minima > idade_maxima)
  ) {
    throw erroValidacao('Faixa etária inválida para a categoria.');
  }

  return {
    nome,
    ano_inicial,
    ano_final,
    idade_minima,
    idade_maxima,
    ativa
  };
}

export async function criarCategoria(usuarioId, body) {
  return repo.inserirCategoria(usuarioId, validarCategoria(body));
}

export async function editarCategoria(usuarioId, id, body) {
  const atualizado = await repo.atualizarCategoria(usuarioId, id, validarCategoria(body));
  if (!atualizado) throw erroValidacao('Categoria não encontrada.', 404);
  return atualizado;
}

function validarTurma(body) {
  const categoria_id = textoLimpo(body.categoria_id);
  const nome = textoLimpo(body.nome);
  const capacidade = Number(body.capacidade);
  const status = textoLimpo(body.status) || 'ATIVA';

  if (!categoria_id || !nome) {
    throw erroValidacao('Categoria e nome da turma são obrigatórios.');
  }
  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 20) {
    throw erroValidacao('Capacidade da turma deve ser um inteiro entre 1 e 20.');
  }
  if (!STATUS_TURMA_VALIDOS.has(status)) {
    throw erroValidacao('Status da turma inválido.');
  }

  return { categoria_id, nome, capacidade, status };
}

export async function criarTurma(usuarioId, body) {
  return repo.inserirTurma(usuarioId, validarTurma(body));
}

export async function editarTurma(usuarioId, id, body) {
  const atualizada = await repo.atualizarTurma(usuarioId, id, validarTurma(body));
  if (!atualizada) throw erroValidacao('Turma não encontrada.', 404);
  return atualizada;
}

export async function criarHorarioTurma(usuarioId, turmaId, body) {
  const idTurma = textoLimpo(turmaId);
  const dia_semana = Number(body.dia_semana);
  const hora_inicio = textoLimpo(body.hora_inicio);
  const hora_fim = textoLimpo(body.hora_fim);
  const ativo = body.ativo !== false && body.ativo !== 'false';

  if (!idTurma || !Number.isInteger(dia_semana) || dia_semana < 0 || dia_semana > 6) {
    throw erroValidacao('Turma e dia da semana (0 a 6) são obrigatórios.');
  }
  if (!hora_inicio || !hora_fim || hora_inicio >= hora_fim) {
    throw erroValidacao('Informe hora de início anterior à hora de fim.');
  }

  return repo.inserirHorarioTurma(usuarioId, idTurma, {
    dia_semana,
    hora_inicio,
    hora_fim,
    ativo
  });
}

function validarMatricula(body) {
  const aluno_id = textoLimpo(body.aluno_id);
  const turma_id = textoLimpo(body.turma_id);
  const status = textoLimpo(body.status) || 'ATIVA';
  const data_inicio = textoLimpo(body.data_inicio);
  const data_fim = textoLimpo(body.data_fim) || null;
  const motivo_status = textoLimpo(body.motivo_status) || null;
  const situacao_temporaria = textoLimpo(body.situacao_temporaria) || 'NORMAL';
  const lesao_na_escolinha = Boolean(body.lesao_na_escolinha);
  const situacao_inicio = textoLimpo(body.situacao_inicio) || null;
  const situacao_dias =
    body.situacao_dias === undefined || body.situacao_dias === null || body.situacao_dias === ''
      ? null
      : Number(body.situacao_dias);
  const observacao_situacao = textoLimpo(body.observacao_situacao) || null;

  if (!aluno_id || !turma_id || !data_inicio) {
    throw erroValidacao('Aluno, turma e data de início são obrigatórios.');
  }
  if (!STATUS_MATRICULA_VALIDOS.has(status)) {
    throw erroValidacao('Status da matrícula inválido.');
  }
  if (status !== 'ATIVA' && !motivo_status) {
    throw erroValidacao('Motivo do status é obrigatório quando a matrícula não está ATIVA.');
  }
  if (!SITUACAO_TEMP_VALIDAS.has(situacao_temporaria)) {
    throw erroValidacao('Situação temporária inválida.');
  }
  if (situacao_temporaria !== 'NORMAL') {
    if (!situacao_inicio || !Number.isInteger(situacao_dias) || situacao_dias < 1) {
      throw erroValidacao('Para AFASTADO ou SUSPENSO, informe data de início e dias (> 0).');
    }
  }

  return {
    aluno_id,
    turma_id,
    status,
    data_inicio,
    data_fim,
    motivo_status,
    situacao_temporaria,
    lesao_na_escolinha,
    situacao_inicio,
    situacao_dias,
    observacao_situacao
  };
}

export async function criarMatricula(usuarioId, body) {
  return repo.inserirMatricula(usuarioId, validarMatricula(body));
}

export async function editarMatricula(usuarioId, id, body) {
  const atualizada = await repo.atualizarMatricula(usuarioId, id, validarMatricula(body));
  if (!atualizada) throw erroValidacao('Matrícula não encontrada.', 404);
  return atualizada;
}

function validarCalendario(body) {
  const tipo = textoLimpo(body.tipo);
  const descricao = textoLimpo(body.descricao) || null;
  const data_inicial = textoLimpo(body.data_inicial);
  const data_final = textoLimpo(body.data_final);

  if (!TIPOS_CALENDARIO_VALIDOS.has(tipo)) {
    throw erroValidacao('Tipo de calendário inválido.');
  }
  if (!data_inicial || !data_final || data_final < data_inicial) {
    throw erroValidacao('Informe data inicial e data final válida (data final >= data inicial).');
  }

  const isRecesso = tipo === 'RECESSO';
  const cobra_mensalidade = isRecesso ? false : Boolean(body.cobra_mensalidade);
  const gera_atraso = isRecesso ? false : Boolean(body.gera_atraso);
  const mes_recesso = isRecesso ? true : false;

  return {
    tipo,
    descricao,
    data_inicial,
    data_final,
    cobra_mensalidade,
    gera_atraso,
    mes_recesso
  };
}

export async function criarCalendario(usuarioId, body) {
  return repo.inserirCalendario(usuarioId, validarCalendario(body));
}

export async function editarCalendario(usuarioId, id, body) {
  const atualizado = await repo.atualizarCalendario(usuarioId, id, validarCalendario(body));
  if (!atualizado) throw erroValidacao('Registro de calendário não encontrado.', 404);
  return atualizado;
}

export async function recalcularAlertas(usuarioId) {
  return repo.recalcularAlertasAbandono(usuarioId);
}

export async function resolverAlerta(usuarioId, id) {
  const resolvido = await repo.resolverAlertaAbandono(usuarioId, id);
  if (!resolvido) throw erroValidacao('Alerta de abandono não encontrado.', 404);
  return resolvido;
}