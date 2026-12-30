import * as repo from '../repositories/alunosFamiliasRepository.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUS_ALUNO_VALIDOS = new Set(['ATIVO', 'INATIVO']);
const PE_DOMINANTE_VALIDOS = new Set(['ESQUERDO', 'DIREITO', 'AMBIDESTRO']);
const TIPOS_RELACIONAMENTO_VALIDOS = new Set([
  'PAI',
  'MAE',
  'AVO',
  'AVOA',
  'TIO',
  'TIA',
  'IRMAO',
  'IRMA',
  'RESPONSAVEL_LEGAL',
  'OUTRO',
]);

function criarErro(mensagem, statusCode = 400) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  return err;
}

function textoLimpo(valor) {
  return String(valor ?? '').trim();
}

function apenasDigitos(valor) {
  return String(valor ?? '').replace(/\D+/g, '');
}

function exigirUuid(valor, campo) {
  const limpo = textoLimpo(valor);
  if (!UUID_REGEX.test(limpo)) {
    throw criarErro(`${campo} deve ser um UUID válido.`, 400);
  }
  return limpo;
}

function exigirUsuarioId(usuarioId) {
  if (!usuarioId || !UUID_REGEX.test(String(usuarioId).trim())) {
    throw criarErro('Sessão inválida ou expirada.', 401);
  }
  return String(usuarioId).trim();
}

function hojeIso() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function validarDataCalendarioIso(dataStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataStr)) return false;
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    dt.getUTCFullYear() === ano &&
    dt.getUTCMonth() === mes - 1 &&
    dt.getUTCDate() === dia
  );
}

function validarCpf(cpf) {
  if (!/^\d{11}$/.test(cpf)) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += Number(cpf[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== Number(cpf[9])) return false;

  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += Number(cpf[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  return resto === Number(cpf[10]);
}

function validarFotoUrl(url) {
  const limpo = textoLimpo(url);
  if (!limpo) return false;
  if (limpo.startsWith('/uploads/alunos/')) return true;
  try {
    const parsed = new URL(limpo);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function interpretarBooleano(valor, padrao = false) {
  if (valor === undefined || valor === null) return padrao;
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'string') {
    const v = valor.trim().toLowerCase();
    if (v === 'true') return true;
    if (v === 'false') return false;
  }
  return padrao;
}

function validarDadosAluno(body) {
  const nome_completo = textoLimpo(body.nome_completo);
  const data_nascimento = textoLimpo(body.data_nascimento);
  const cpf = apenasDigitos(body.cpf);
  const foto_url = textoLimpo(body.foto_url);
  const endereco = textoLimpo(body.endereco);
  const contato_emergencia = textoLimpo(body.contato_emergencia);
  const telefone_emergencia = apenasDigitos(body.telefone_emergencia);
  const informacoes_saude = textoLimpo(body.informacoes_saude);
  const status = textoLimpo(body.status) || 'ATIVO';

  if (
    !nome_completo ||
    !data_nascimento ||
    !foto_url ||
    !endereco ||
    !contato_emergencia ||
    !telefone_emergencia ||
    !informacoes_saude
  ) {
    throw criarErro('Todos os campos obrigatórios do aluno devem ser preenchidos.', 400);
  }

  if (!validarDataCalendarioIso(data_nascimento) || data_nascimento > hojeIso()) {
    throw criarErro('Data de nascimento inválida ou futura.', 400);
  }

  if (!validarCpf(cpf)) {
    throw criarErro('CPF do aluno inválido.', 400);
  }

  if (!validarFotoUrl(foto_url)) {
    throw criarErro('URL da foto inválida.', 400);
  }

  if (telefone_emergencia.length < 10 || telefone_emergencia.length > 15) {
    throw criarErro('Telefone de emergência inválido.', 400);
  }

  if (!STATUS_ALUNO_VALIDOS.has(status)) {
    throw criarErro('Status do aluno inválido (use ATIVO ou INATIVO).', 400);
  }

  let pe_dominante = null;
  if (body.pe_dominante !== undefined && body.pe_dominante !== null && textoLimpo(body.pe_dominante) !== '') {
    pe_dominante = textoLimpo(body.pe_dominante).toUpperCase();
    if (!PE_DOMINANTE_VALIDOS.has(pe_dominante)) {
      throw criarErro('Pé dominante inválido.', 400);
    }
  }

  let habilidade_estrelas = null;
  if (
    body.habilidade_estrelas !== undefined &&
    body.habilidade_estrelas !== null &&
    textoLimpo(body.habilidade_estrelas) !== ''
  ) {
    habilidade_estrelas = Number(body.habilidade_estrelas);
    if (!Number.isInteger(habilidade_estrelas) || habilidade_estrelas < 1 || habilidade_estrelas > 5) {
      throw criarErro('Habilidade deve ser um número inteiro de 1 a 5.', 400);
    }
  }

  return {
    nome_completo,
    data_nascimento,
    cpf,
    foto_url,
    endereco,
    contato_emergencia,
    telefone_emergencia,
    informacoes_saude,
    pe_dominante,
    habilidade_estrelas,
    status,
  };
}

function validarDadosResponsavel(body) {
  const nome = textoLimpo(body.nome);
  const cpf = apenasDigitos(body.cpf);
  const telefone = apenasDigitos(body.telefone);
  const email = textoLimpo(body.email).toLowerCase();
  const ativo = interpretarBooleano(body.ativo, true);

  if (!nome || !telefone || !email) {
    throw criarErro('Nome, telefone e e-mail do responsável são obrigatórios.', 400);
  }

  if (!validarCpf(cpf)) {
    throw criarErro('CPF do responsável inválido.', 400);
  }

  if (telefone.length < 10 || telefone.length > 15) {
    throw criarErro('Telefone do responsável inválido.', 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw criarErro('E-mail do responsável inválido.', 400);
  }

  return { nome, cpf, telefone, email, ativo };
}

export async function obterBootstrap() {
  return repo.buscarDadosBootstrap();
}

export async function criarAluno(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const dados = validarDadosAluno(body);

  if (body.familia_id !== undefined && body.familia_id !== null && textoLimpo(body.familia_id) !== '') {
    dados.familia_id = exigirUuid(body.familia_id, 'familia_id');
  }

  if (body.responsavel_vinculo && typeof body.responsavel_vinculo === 'object') {
    const vinculo = body.responsavel_vinculo;
    if (vinculo.responsavel_id !== undefined && vinculo.responsavel_id !== null && textoLimpo(vinculo.responsavel_id) !== '') {
      const tipo = textoLimpo(vinculo.tipo_relacionamento).toUpperCase();
      if (!TIPOS_RELACIONAMENTO_VALIDOS.has(tipo)) {
        throw criarErro('Tipo de relacionamento inválido.', 400);
      }
      dados.responsavel_vinculo = {
        responsavel_id: exigirUuid(vinculo.responsavel_id, 'responsavel_vinculo.responsavel_id'),
        tipo_relacionamento: tipo,
        responsavel_legal: interpretarBooleano(vinculo.responsavel_legal, false),
        responsavel_financeiro: interpretarBooleano(vinculo.responsavel_financeiro, false),
        principal: interpretarBooleano(vinculo.principal, false),
        ativo: interpretarBooleano(vinculo.ativo, true),
      };
    }
  }

  return repo.inserirAluno(uid, dados);
}

export async function editarAluno(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const alunoId = exigirUuid(id, 'id');
  const dados = validarDadosAluno(body);

  const atualizado = await repo.atualizarAluno(uid, alunoId, dados);
  if (!atualizado) {
    throw criarErro('Aluno não encontrado.', 404);
  }
  return atualizado;
}

export async function obterFichaAluno(alunoId) {
  const id = exigirUuid(alunoId, 'id');
  const ficha = await repo.buscarFichaComplementar(id);
  if (!ficha) {
    throw criarErro('Aluno não encontrado.', 404);
  }
  return ficha;
}

export async function criarResponsavel(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const dados = validarDadosResponsavel(body);
  return repo.inserirResponsavel(uid, dados);
}

export async function editarResponsavel(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const responsavelId = exigirUuid(id, 'id');
  const dados = validarDadosResponsavel(body);

  const atualizado = await repo.atualizarResponsavel(uid, responsavelId, dados);
  if (!atualizado) {
    throw criarErro('Responsável não encontrado.', 404);
  }
  return atualizado;
}

export async function vincularAlunoResponsavel(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const aluno_id = exigirUuid(body.aluno_id, 'aluno_id');
  const responsavel_id = exigirUuid(body.responsavel_id, 'responsavel_id');
  const tipo_relacionamento = textoLimpo(body.tipo_relacionamento).toUpperCase();

  if (!TIPOS_RELACIONAMENTO_VALIDOS.has(tipo_relacionamento)) {
    throw criarErro('Tipo de relacionamento inválido.', 400);
  }

  return repo.salvarVinculoAlunoResponsavel(uid, {
    aluno_id,
    responsavel_id,
    tipo_relacionamento,
    responsavel_legal: interpretarBooleano(body.responsavel_legal, false),
    responsavel_financeiro: interpretarBooleano(body.responsavel_financeiro, false),
    principal: interpretarBooleano(body.principal, false),
    ativo: interpretarBooleano(body.ativo, true),
  });
}

export async function criarFamilia(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const nome = textoLimpo(body.nome);
  if (!nome) {
    throw criarErro('Nome da família é obrigatório.', 400);
  }
  return repo.inserirFamilia(uid, nome);
}

export async function editarFamilia(usuarioId, id, body) {
  const uid = exigirUsuarioId(usuarioId);
  const familiaId = exigirUuid(id, 'id');
  const nome = textoLimpo(body.nome);
  if (!nome) {
    throw criarErro('Nome da família é obrigatório.', 400);
  }
  const atualizada = await repo.atualizarFamilia(uid, familiaId, nome);
  if (!atualizada) {
    throw criarErro('Família não encontrada.', 404);
  }
  return atualizada;
}

export async function vincularFamiliaAluno(usuarioId, body) {
  const uid = exigirUsuarioId(usuarioId);
  const familia_id = exigirUuid(body.familia_id, 'familia_id');
  const aluno_id = exigirUuid(body.aluno_id, 'aluno_id');

  return repo.salvarVinculoFamiliaAluno(uid, {
    familia_id,
    aluno_id,
    ativo: interpretarBooleano(body.ativo, true),
  });
}