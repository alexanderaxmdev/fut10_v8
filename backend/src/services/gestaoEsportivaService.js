import * as repo from '../repositories/gestaoEsportivaRepository.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const STATUS_TURMA_VALIDOS = new Set(['ATIVA', 'INATIVA']);
const STATUS_MATRICULA_VALIDOS = new Set(['ATIVA', 'INATIVA', 'CANCELADA', 'TRANSFERIDA']);
const SITUACAO_TEMP_VALIDAS = new Set(['NORMAL', 'AFASTADO', 'SUSPENSO']);
const TIPOS_CALENDARIO_VALIDOS = new Set([
  'NORMAL',
  'FERIADO',
  'RECESSO',
  'FERIAS',
  'SEM_TREINO',
  'EVENTO_ESPECIAL',
]);

function textoLimpo(val) {
  return String(val ?? '').trim();
}

function erroValidacao(mensagem, statusCode = 400) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  return err;
}

function objetoSeguro(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw erroValidacao('Corpo da requisição inválido.', 400);
  }
  return body;
}

function exigirUsuarioId(usuarioId) {
  const limpo = textoLimpo(usuarioId);
  if (!UUID_REGEX.test(limpo)) {
    throw erroValidacao('Sessão inválida ou expirada.', 401);
  }
  return limpo;
}

function validarUuid(valor, rotulo) {
  const limpo = textoLimpo(valor);
  if (!UUID_REGEX.test(limpo)) {
    throw erroValidacao(`${rotulo} inválido.`, 400);
  }
  return limpo;
}

function parseInteiroEstrito(valor, rotulo, { obrigatorio = false, min = null, max = null } = {}) {
  if (valor === undefined || valor === null || textoLimpo(valor) === '') {
    if (obrigatorio) throw erroValidacao(`${rotulo} é obrigatório.`, 400);
    return null;
  }
  if (typeof valor === 'boolean') {
    throw erroValidacao(`${rotulo} deve ser um número inteiro.`, 400);
  }
  const num = typeof valor === 'number' ? valor : Number(textoLimpo(valor));
  if (!Number.isInteger(num)) {
    throw erroValidacao(`${rotulo} deve ser um número inteiro.`, 400);
  }
  if (min !== null && num < min) {
    throw erroValidacao(`${rotulo} deve ser maior ou igual a ${min}.`, 400);
  }
  if (max !== null && num > max) {
    throw erroValidacao(`${rotulo} deve ser menor ou igual a ${max}.`, 400);
  }
  return num;
}

function parseBooleano(valor, padrao = false) {
  if (valor === undefined || valor === null || valor === '') return padrao;
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'number') return valor !== 0;
  const str = String(valor).trim().toLowerCase();
  if (['true', '1', 'sim', 'yes'].includes(str)) return true;
  if (['false', '0', 'nao', 'não', 'no'].includes(str)) return false;
  return padrao;
}

function validarDataIso(valor, rotulo, obrigatoria = false) {
  const str = textoLimpo(valor);
  if (!str) {
    if (obrigatoria) throw erroValidacao(`${rotulo} é obrigatória.`, 400);
    return null;
  }
  if (!DATE_REGEX.test(str)) {
    throw erroValidacao(`${rotulo} deve estar no formato AAAA-MM-DD.`, 400);
  }
  const [ano, mes, dia] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    throw erroValidacao(`${rotulo} inválida.`, 400);
  }
  return str;
}

function normalizarHora(valor, rotulo) {
  const str = textoLimpo(valor);
  if (!TIME_REGEX.test(str)) {
    throw erroValidacao(`${rotulo} deve estar no formato HH:MM ou HH:MM:SS.`, 400);
  }
  return str.length === 5 ? `${str}:00` : str;
}

export async function obterBootstrap() {
  return repo.buscarDadosBootstrap();
}

function validarCategoria(body) {
  const b = objetoSeguro(body);
  const nome = textoLimpo(b.nome);
  const ano_inicial = parseInteiroEstrito(b.ano_inicial, 'Ano inicial', { obrigatorio: true });
  const ano_final = parseInteiroEstrito(b.ano_final, 'Ano final', { obrigatorio: true });
  const idade_minima = parseInteiroEstrito(b.idade_minima, 'Idade mínima', { min: 0 });
  const idade_maxima = parseInteiroEstrito(b.idade_maxima, 'Idade máxima', { min: 0 });
  const ativa = parseBooleano(b.ativa, true);

  if (!nome) {
    throw erroValidacao('Nome, ano inicial e ano final são obrigatórios.', 400);
  }
  if (ano_inicial > ano_final) {
    throw erroValidacao('Ano inicial não pode ser maior que o ano final.', 400);
  }
  if (idade_minima !== null && idade_maxima !== null && idade_minima > idade_maxima) {
    throw erroValidacao('Faixa etária inválida para a categoria.', 400);
  }

  return {
    nome,
    ano_inicial,
    ano_final,
    idade_minima,
    idade_maxima,
    ativa,
  };
}

export async function criarCategoria(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  return repo.inserirCategoria(uid, validarCategoria(body));
}

export async function editarCategoria(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const idCategoria = validarUuid(id, 'ID da categoria');
  const atualizado = await repo.atualizarCategoria(uid, idCategoria, validarCategoria(body));
  if (!atualizado) throw erroValidacao('Categoria não encontrada.', 404);
  return atualizado;
}

function validarTurma(body) {
  const b = objetoSeguro(body);
  const categoria_id = validarUuid(b.categoria_id, 'Categoria');
  const nome = textoLimpo(b.nome);
  const capacidade = parseInteiroEstrito(b.capacidade, 'Capacidade da turma', {
    obrigatorio: true,
    min: 1,
    max: 20,
  });
  const status = (textoLimpo(b.status) || 'ATIVA').toUpperCase();

  if (!nome) {
    throw erroValidacao('Categoria e nome da turma são obrigatórios.', 400);
  }
  if (!STATUS_TURMA_VALIDOS.has(status)) {
    throw erroValidacao('Status da turma inválido.', 400);
  }

  return { categoria_id, nome, capacidade, status };
}

export async function criarTurma(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  return repo.inserirTurma(uid, validarTurma(body));
}

export async function editarTurma(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const idTurma = validarUuid(id, 'ID da turma');
  const atualizada = await repo.atualizarTurma(uid, idTurma, validarTurma(body));
  if (!atualizada) throw erroValidacao('Turma não encontrada.', 404);
  return atualizada;
}

export async function criarHorarioTurma(usuarioId, turmaId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const idTurma = validarUuid(turmaId, 'Turma');
  const b = objetoSeguro(body);
  const dia_semana = parseInteiroEstrito(b.dia_semana, 'Dia da semana', {
    obrigatorio: true,
    min: 0,
    max: 6,
  });
  const hora_inicio = normalizarHora(b.hora_inicio, 'Hora de início');
  const hora_fim = normalizarHora(b.hora_fim, 'Hora de fim');
  const ativo = parseBooleano(b.ativo, true);

  if (hora_inicio >= hora_fim) {
    throw erroValidacao('Informe hora de início anterior à hora de fim.', 400);
  }

  return repo.inserirHorarioTurma(uid, idTurma, {
    dia_semana,
    hora_inicio,
    hora_fim,
    ativo,
  });
}

function validarMatricula(body) {
  const b = objetoSeguro(body);
  const aluno_id = validarUuid(b.aluno_id, 'Aluno');
  const turma_id = validarUuid(b.turma_id, 'Turma');
  const status = (textoLimpo(b.status) || 'ATIVA').toUpperCase();
  const data_inicio = validarDataIso(b.data_inicio, 'Data de início', true);
  const data_fim = validarDataIso(b.data_fim, 'Data de encerramento', false);
  const motivo_status = textoLimpo(b.motivo_status) || null;
  const situacao_temporaria = (textoLimpo(b.situacao_temporaria) || 'NORMAL').toUpperCase();
  const lesao_na_escolinha = parseBooleano(b.lesao_na_escolinha, false);
  const situacao_inicio = validarDataIso(b.situacao_inicio, 'Data da situação temporária', false);
  const situacao_dias = parseInteiroEstrito(b.situacao_dias, 'Quantidade de dias', { min: 1 });
  const observacao_situacao = textoLimpo(b.observacao_situacao) || null;

  if (data_fim && data_fim < data_inicio) {
    throw erroValidacao('Data de encerramento não pode ser anterior à data de início.', 400);
  }
  if (!STATUS_MATRICULA_VALIDOS.has(status)) {
    throw erroValidacao('Status da matrícula inválido.', 400);
  }
  if (status !== 'ATIVA' && !motivo_status) {
    throw erroValidacao('Motivo do status é obrigatório quando a matrícula não está ATIVA.', 400);
  }
  if (!SITUACAO_TEMP_VALIDAS.has(situacao_temporaria)) {
    throw erroValidacao('Situação temporária inválida.', 400);
  }

  if (situacao_temporaria !== 'NORMAL') {
    if (!situacao_inicio || situacao_dias === null) {
      throw erroValidacao('Para AFASTADO ou SUSPENSO, informe data de início e dias (> 0).', 400);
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
    lesao_na_escolinha: situacao_temporaria === 'AFASTADO' ? lesao_na_escolinha : false,
    situacao_inicio: situacao_temporaria === 'NORMAL' ? null : situacao_inicio,
    situacao_dias: situacao_temporaria === 'NORMAL' ? null : situacao_dias,
    observacao_situacao,
  };
}

export async function criarMatricula(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  return repo.inserirMatricula(uid, validarMatricula(body));
}

export async function editarMatricula(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const idMatricula = validarUuid(id, 'ID da matrícula');
  const atualizada = await repo.atualizarMatricula(uid, idMatricula, validarMatricula(body));
  if (!atualizada) throw erroValidacao('Matrícula não encontrada.', 404);
  return atualizada;
}

function validarCalendario(body) {
  const b = objetoSeguro(body);
  const tipo = textoLimpo(b.tipo).toUpperCase();
  const descricao = textoLimpo(b.descricao) || null;
  const data_inicial = validarDataIso(b.data_inicial, 'Data inicial', true);
  const data_final = validarDataIso(b.data_final, 'Data final', true);

  if (!TIPOS_CALENDARIO_VALIDOS.has(tipo)) {
    throw erroValidacao('Tipo de calendário inválido.', 400);
  }
  if (data_final < data_inicial) {
    throw erroValidacao('Data final deve ser maior ou igual à data inicial.', 400);
  }

  const isRecesso = tipo === 'RECESSO';
  const cobra_mensalidade = isRecesso ? false : parseBooleano(b.cobra_mensalidade, true);
  const gera_atraso = isRecesso ? false : parseBooleano(b.gera_atraso, true);
  const mes_recesso = isRecesso;

  return {
    tipo,
    descricao,
    data_inicial,
    data_final,
    cobra_mensalidade,
    gera_atraso,
    mes_recesso,
  };
}

export async function criarCalendario(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  return repo.inserirCalendario(uid, validarCalendario(body));
}

export async function editarCalendario(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const idCalendario = validarUuid(id, 'ID do calendário');
  const atualizado = await repo.atualizarCalendario(uid, idCalendario, validarCalendario(body));
  if (!atualizado) throw erroValidacao('Registro de calendário não encontrado.', 404);
  return atualizado;
}

export async function recalcularAlertas(usuarioId) {
  const uid = exigirUsuarioId(usuarioId);
  return repo.recalcularAlertasAbandono(uid);
}

export async function resolverAlerta(usuarioId, id) {
  const uid = exigirUsuarioId(usuarioId);
  const idAlerta = validarUuid(id, 'ID do alerta');
  const resolvido = await repo.resolverAlertaAbandono(uid, idAlerta);
  if (!resolvido) throw erroValidacao('Alerta de abandono não encontrado.', 404);
  return resolvido;
}