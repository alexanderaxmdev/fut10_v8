import * as repo from '../repositories/alunosFamiliasRepository.js';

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
  'OUTRO'
]);

function apenasDigitos(valor) {
  return String(valor || '').replace(/\D+/g, '');
}

function textoLimpo(valor) {
  return String(valor ?? '').trim();
}

function hojeIso() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function erroValidacao(mensagem) {
  const err = new Error(mensagem);
  err.statusCode = 400;
  return err;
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
    throw erroValidacao('Todos os campos obrigatórios do aluno devem ser preenchidos.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(data_nascimento) || data_nascimento > hojeIso()) {
    throw erroValidacao('Data de nascimento inválida ou futura.');
  }

  if (!/^\d{11}$/.test(cpf)) {
    throw erroValidacao('CPF do aluno deve conter exatamente 11 dígitos numéricos.');
  }

  if (!STATUS_ALUNO_VALIDOS.has(status)) {
    throw erroValidacao('Status do aluno inválido (use ATIVO ou INATIVO).');
  }

  let pe_dominante = null;
  if (body.pe_dominante !== undefined && body.pe_dominante !== null && textoLimpo(body.pe_dominante) !== '') {
    pe_dominante = textoLimpo(body.pe_dominante);
    if (!PE_DOMINANTE_VALIDOS.has(pe_dominante)) {
      throw erroValidacao('Pé dominante inválido.');
    }
  }

  let habilidade_estrelas = null;
  if (body.habilidade_estrelas !== undefined && body.habilidade_estrelas !== null && body.habilidade_estrelas !== '') {
    habilidade_estrelas = Number(body.habilidade_estrelas);
    if (!Number.isInteger(habilidade_estrelas) || habilidade_estrelas < 1 || habilidade_estrelas > 5) {
      throw erroValidacao('Habilidade deve ser um número inteiro de 1 a 5.');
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
    status
  };
}

export async function obterBootstrap() {
  return repo.buscarDadosBootstrap();
}

export async function criarAluno(usuarioId, body) {
  const dados = validarDadosAluno(body);

  if (body.familia_id) {
    dados.familia_id = textoLimpo(body.familia_id);
  }

  if (body.responsavel_vinculo?.responsavel_id) {
    const tipo = textoLimpo(body.responsavel_vinculo.tipo_relacionamento);
    if (!TIPOS_RELACIONAMENTO_VALIDOS.has(tipo)) {
      throw erroValidacao('Tipo de relacionamento inválido.');
    }
    dados.responsavel_vinculo = {
      responsavel_id: textoLimpo(body.responsavel_vinculo.responsavel_id),
      tipo_relacionamento: tipo,
      responsavel_legal: Boolean(body.responsavel_vinculo.responsavel_legal),
      responsavel_financeiro: Boolean(body.responsavel_vinculo.responsavel_financeiro),
      principal: Boolean(body.responsavel_vinculo.principal),
      ativo: body.responsavel_vinculo.ativo !== false
    };
  }

  return repo.inserirAluno(usuarioId, dados);
}

export async function editarAluno(usuarioId, id, body) {
  const dados = validarDadosAluno(body);
  const atualizado = await repo.atualizarAluno(usuarioId, id, dados);
  if (!atualizado) {
    const err = new Error('Aluno não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  return atualizado;
}

export async function obterFichaAluno(alunoId) {
  return repo.buscarFichaComplementar(alunoId);
}

function validarDadosResponsavel(body) {
  const nome = textoLimpo(body.nome);
  const cpf = apenasDigitos(body.cpf);
  const telefone = apenasDigitos(body.telefone);
  const email = textoLimpo(body.email);
  const ativo = body.ativo !== false && body.ativo !== 'false';

  if (!nome || !telefone || !email) {
    throw erroValidacao('Nome, telefone e e-mail do responsável são obrigatórios.');
  }

  if (!/^\d{11}$/.test(cpf)) {
    throw erroValidacao('CPF do responsável deve conter exatamente 11 dígitos numéricos.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw erroValidacao('E-mail do responsável inválido.');
  }

  return { nome, cpf, telefone, email, ativo };
}

export async function criarResponsavel(usuarioId, body) {
  const dados = validarDadosResponsavel(body);
  return repo.inserirResponsavel(usuarioId, dados);
}

export async function editarResponsavel(usuarioId, id, body) {
  const dados = validarDadosResponsavel(body);
  const atualizado = await repo.atualizarResponsavel(usuarioId, id, dados);
  if (!atualizado) {
    const err = new Error('Responsável não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  return atualizado;
}

export async function vincularAlunoResponsavel(usuarioId, body) {
  const aluno_id = textoLimpo(body.aluno_id);
  const responsavel_id = textoLimpo(body.responsavel_id);
  const tipo_relacionamento = textoLimpo(body.tipo_relacionamento);

  if (!aluno_id || !responsavel_id || !tipo_relacionamento) {
    throw erroValidacao('Aluno, responsável e tipo de relacionamento são obrigatórios.');
  }

  if (!TIPOS_RELACIONAMENTO_VALIDOS.has(tipo_relacionamento)) {
    throw erroValidacao('Tipo de relacionamento inválido.');
  }

  return repo.salvarVinculoAlunoResponsavel(usuarioId, {
    aluno_id,
    responsavel_id,
    tipo_relacionamento,
    responsavel_legal: Boolean(body.responsavel_legal),
    responsavel_financeiro: Boolean(body.responsavel_financeiro),
    principal: Boolean(body.principal),
    ativo: body.ativo !== false && body.ativo !== 'false'
  });
}

export async function criarFamilia(usuarioId, body) {
  const nome = textoLimpo(body.nome);
  if (!nome) {
    throw erroValidacao('Nome da família é obrigatório.');
  }
  return repo.inserirFamilia(usuarioId, nome);
}

export async function editarFamilia(usuarioId, id, body) {
  const nome = textoLimpo(body.nome);
  if (!nome) {
    throw erroValidacao('Nome da família é obrigatório.');
  }
  const atualizada = await repo.atualizarFamilia(usuarioId, id, nome);
  if (!atualizada) {
    const err = new Error('Família não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  return atualizada;
}

export async function vincularFamiliaAluno(usuarioId, body) {
  const familia_id = textoLimpo(body.familia_id);
  const aluno_id = textoLimpo(body.aluno_id);

  if (!familia_id || !aluno_id) {
    throw erroValidacao('Família e aluno são obrigatórios.');
  }

  return repo.salvarVinculoFamiliaAluno(usuarioId, {
    familia_id,
    aluno_id,
    ativo: body.ativo !== false && body.ativo !== 'false'
  });
}