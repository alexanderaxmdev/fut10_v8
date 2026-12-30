import {
  alocarPagamentoSchema,
  criarDescontoSchema,
  criarEstornoSchema,
  criarPagamentoSchema,
  filtroMensalidadesSchema,
  gerarCompetenciaSchema,
  salvarPlanoSchema,
  valorManualSchema,
} from '../validators/financeiroValidator.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroHttp(status, mensagem, detalhes = undefined) {
  const erro = new Error(mensagem);
  erro.status = status;
  erro.statusCode = status;
  erro.publicMessage = mensagem;
  erro.mensagem = mensagem;
  erro.expose = true;
  if (detalhes !== undefined) {
    erro.detalhes = detalhes;
  }
  return erro;
}

function obterUsuarioId(req) {
  const id = String(req.usuario?.id || '').trim();
  if (!id || !UUID_REGEX.test(id)) {
    throw criarErroHttp(401, 'Sessão inválida ou expirada.');
  }
  return id;
}

function validarBodyObjeto(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw criarErroHttp(400, 'Corpo da requisição (JSON) é obrigatório.');
  }
  return req.body;
}

function traduzirIssueZod(issue) {
  const campo = Array.isArray(issue?.path) && issue.path.length ? issue.path.join('.') : 'corpo';
  const msg = String(issue?.message || '').trim();

  if (issue?.code === 'invalid_type') {
    if (issue.received === 'undefined' || /^required$/i.test(msg)) {
      return `Campo obrigatório ausente: ${campo}.`;
    }
    return `Tipo inválido para o campo ${campo}.`;
  }

  if (issue?.code === 'unrecognized_keys') {
    const chaves = Array.isArray(issue.keys) ? issue.keys.join(', ') : 'desconhecidos';
    return `Campos não permitidos: ${chaves}.`;
  }

  if (issue?.code === 'invalid_enum_value') {
    return `Valor inválido para o campo ${campo}.`;
  }

  if (issue?.code === 'invalid_string' && issue?.validation === 'uuid') {
    return `UUID inválido no campo ${campo}.`;
  }

  if (issue?.code === 'too_small') {
    if (!msg || /^required$/i.test(msg) || /^string must contain/i.test(msg)) {
      return `Valor muito curto ou abaixo do mínimo em ${campo}.`;
    }
    return msg;
  }

  if (issue?.code === 'too_big') {
    if (!msg || /^string must contain/i.test(msg)) {
      return `Valor muito longo ou acima do máximo em ${campo}.`;
    }
    return msg;
  }

  if (!msg || /^required$/i.test(msg) || /^invalid_type$/i.test(msg)) {
    return `Campo obrigatório ou inválido: ${campo}.`;
  }

  return msg;
}

function extrairDetalhesZod(erro) {
  const issues = Array.isArray(erro?.issues)
    ? erro.issues
    : Array.isArray(erro?.errors)
      ? erro.errors
      : [];

  return issues.map((issue) => ({
    campo: Array.isArray(issue?.path) && issue.path.length ? issue.path.join('.') : 'corpo',
    mensagem: traduzirIssueZod(issue),
  }));
}

function parsearComSchema(schema, dados) {
  if (typeof schema?.safeParse === 'function') {
    const resultado = schema.safeParse(dados);
    if (!resultado.success) {
      const detalhes = extrairDetalhesZod(resultado.error);
      const resumo = detalhes[0]?.mensagem || 'Dados de entrada inválidos.';
      throw criarErroHttp(422, resumo, detalhes);
    }
    return resultado.data;
  }

  try {
    return schema.parse(dados);
  } catch (erro) {
    const detalhes = extrairDetalhesZod(erro);
    if (detalhes.length > 0) {
      const resumo = detalhes[0]?.mensagem || 'Dados de entrada inválidos.';
      throw criarErroHttp(422, resumo, detalhes);
    }
    throw criarErroHttp(422, 'Dados de entrada inválidos.');
  }
}

export default function criarFinanceiroController(service) {
  return {
    resumo: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.obterResumo(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    listarMensalidades: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const filtros = parsearComSchema(filtroMensalidadesSchema, req.query || {});
        const dados = await service.listarMensalidades(filtros, usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    gerarMensalidades: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(gerarCompetenciaSchema, body);
        const dados = await service.gerarMensalidades(usuarioId, payload);
        return res.status(201).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    recalcularStatus: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.recalcularStatus(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    definirValorManual: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(valorManualSchema, body);
        const dados = await service.definirValorManual(usuarioId, payload);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    listarPagamentos: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.listarPagamentos(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    criarPagamento: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(criarPagamentoSchema, body);
        const dados = await service.criarPagamento(usuarioId, payload);
        return res.status(201).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    alocarPagamento: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(alocarPagamentoSchema, body);
        const dados = await service.alocarPagamento(usuarioId, payload);
        return res.status(201).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    listarEstornos: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.listarEstornos(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    criarEstorno: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(criarEstornoSchema, body);
        const dados = await service.criarEstorno(usuarioId, payload);
        return res.status(201).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    listarDescontos: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.listarDescontos(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    criarDesconto: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(criarDescontoSchema, body);
        const dados = await service.criarDesconto(usuarioId, payload);
        return res.status(201).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    listarPlanos: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const dados = await service.listarPlanos(usuarioId);
        return res.status(200).json(dados);
      } catch (e) {
        return next(e);
      }
    },

    salvarPlano: async (req, res, next) => {
      try {
        const usuarioId = obterUsuarioId(req);
        const body = validarBodyObjeto(req);
        const payload = parsearComSchema(salvarPlanoSchema, body);
        const dados = await service.salvarPlano(usuarioId, payload);
        const status = dados?.atualizado ? 200 : 201;
        return res.status(status).json(dados);
      } catch (e) {
        return next(e);
      }
    },
  };
}