// src/controllers/frequenciaController.js

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const FILTROS_JUSTIFICATIVA = new Set(['PENDENTES', 'APROVADAS', 'TODAS']);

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

export default function criarFrequenciaController(frequenciaService) {
  if (!frequenciaService) {
    throw new Error('frequenciaService é obrigatório em criarFrequenciaController.');
  }

  function extrairUsuarioAutenticado(req) {
    const usuario = req.usuario || req.user || null;
    const id = usuario?.id || usuario?.usuario_id || usuario?.sub || null;
    if (!id || !isUuid(String(id))) {
      return null;
    }
    return {
      id: String(id),
      perfil: usuario?.perfil || null,
      permissoes: Array.isArray(usuario?.permissoes) ? usuario.permissoes : [],
    };
  }

  function temPermissao(usuario, codigo, perfisPermitidos = []) {
    if (!usuario) return false;
    if (usuario.perfil === 'ADMIN') return true;
    if (usuario.permissoes.includes(codigo)) return true;
    if (usuario.perfil && perfisPermitidos.includes(usuario.perfil)) return true;
    return false;
  }

  function responderErro(res, err) {
    const pgCode = err?.code || err?.cause?.code;
    const statusExplícito = Number(err?.statusCode || err?.status);

    if (statusExplícito >= 400 && statusExplícito < 600) {
      const msg =
        statusExplícito === 500
          ? 'Erro interno ao processar a solicitação.'
          : err.message || 'Solicitação inválida.';
      return res.status(statusExplícito).json({ erro: msg, error: msg });
    }

    // Mapeamento PostgreSQL alinhado ao padrão do projeto
    if (pgCode === '22P02') {
      return res.status(400).json({ erro: 'Formato de identificador ou dado inválido.' });
    }
    if (pgCode === '23505') {
      return res.status(409).json({ erro: 'Registro duplicado para a mesma chave.' });
    }
    if (pgCode === '23503') {
      return res.status(400).json({ erro: 'Referência inválida a registro inexistente.' });
    }
    if (pgCode === '23514') {
      return res.status(422).json({ erro: 'Dados violam regra de validação do banco.' });
    }
    if (pgCode === 'P0001') {
      const msgDb = String(err?.message || '');
      if (/permiss[aã]o|autoriz/i.test(msgDb)) {
        return res.status(403).json({ erro: 'Usuário sem permissão para esta operação.' });
      }
      return res.status(422).json({ erro: 'Operação rejeitada pelas regras de negócio.' });
    }

    const msgRaw = String(err?.message || '');
    if (/não encontrad/i.test(msgRaw)) {
      return res.status(404).json({ erro: 'Registro não encontrado.' });
    }
    if (/permiss[aã]o|não autorizado|forbidden/i.test(msgRaw)) {
      return res.status(403).json({ erro: 'Acesso negado.' });
    }

    return res.status(500).json({
      erro: 'Erro interno ao processar a solicitação.',
    });
  }

  async function getChamada(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }

      const turmaId = req.query?.turma_id;
      const dataChamada = req.query?.data;

      if (!isUuid(turmaId)) {
        return res.status(400).json({ erro: 'Parâmetro "turma_id" inválido.' });
      }
      if (!isDataValida(dataChamada)) {
        return res.status(400).json({ erro: 'Parâmetro "data" inválido (use YYYY-MM-DD).' });
      }

      const itens = await frequenciaService.carregarChamada({
        turmaId: turmaId.trim(),
        dataChamada: dataChamada.trim(),
        usuario,
      });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function putChamada(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }
      if (!temPermissao(usuario, 'CHAMADA_FAZER', ['PROFESSOR', 'OPERADOR'])) {
        return res.status(403).json({ erro: 'Sem permissão para registrar chamada.' });
      }

      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ erro: 'Corpo da requisição inválido.' });
      }

      const turmaId = body.turma_id;
      const dataChamada = body.data_chamada;
      const itens = body.itens;

      if (!isUuid(turmaId)) {
        return res.status(400).json({ erro: 'Campo "turma_id" inválido.' });
      }
      if (!isDataValida(dataChamada)) {
        return res.status(400).json({ erro: 'Campo "data_chamada" inválido (use YYYY-MM-DD).' });
      }
      if (!Array.isArray(itens) || itens.length === 0) {
        return res.status(422).json({ erro: 'Campo "itens" deve ser um array não vazio.' });
      }

      const salvos = await frequenciaService.salvarChamada({
        turmaId: turmaId.trim(),
        dataChamada: dataChamada.trim(),
        usuarioId: usuario.id,
        usuario,
        itens,
      });
      return res.json({ itens: salvos, total: salvos.length });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getJustificativas(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }

      const turmaId = req.query?.turma_id ?? null;
      if (turmaId !== null && turmaId !== '' && !isUuid(turmaId)) {
        return res.status(400).json({ erro: 'Parâmetro "turma_id" inválido.' });
      }

      const filtro = String(req.query?.filtro || 'PENDENTES').toUpperCase();
      if (!FILTROS_JUSTIFICATIVA.has(filtro)) {
        return res.status(400).json({
          erro: 'Parâmetro "filtro" inválido (use PENDENTES, APROVADAS ou TODAS).',
        });
      }

      const itens = await frequenciaService.listarJustificativas({
        turmaId: turmaId ? turmaId.trim() : null,
        filtro,
        usuario,
      });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postAprovarJustificativa(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }
      if (!temPermissao(usuario, 'FALTA_APROVAR', [])) {
        return res.status(403).json({ erro: 'Apenas usuários com FALTA_APROVAR podem aprovar.' });
      }

      const { id } = req.params || {};
      if (!isUuid(id)) {
        return res.status(400).json({ erro: 'Parâmetro "id" inválido.' });
      }

      const registro = await frequenciaService.aprovarJustificativa({
        id: id.trim(),
        aprovadaPor: usuario.id,
        usuario,
      });
      return res.json({ item: registro });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getHistorico(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }

      const alunoId = req.query?.aluno_id;
      const inicio = req.query?.inicio ?? null;
      const fim = req.query?.fim ?? null;

      if (!isUuid(alunoId)) {
        return res.status(400).json({ erro: 'Parâmetro "aluno_id" inválido.' });
      }
      if (inicio !== null && inicio !== '' && !isDataValida(inicio)) {
        return res.status(400).json({ erro: 'Parâmetro "inicio" inválido (use YYYY-MM-DD).' });
      }
      if (fim !== null && fim !== '' && !isDataValida(fim)) {
        return res.status(400).json({ erro: 'Parâmetro "fim" inválido (use YYYY-MM-DD).' });
      }
      if (inicio && fim && inicio > fim) {
        return res.status(422).json({ erro: 'Data "inicio" não pode ser maior que "fim".' });
      }

      const itens = await frequenciaService.consultarHistorico({
        alunoId: alunoId.trim(),
        inicio: inicio ? inicio.trim() : null,
        fim: fim ? fim.trim() : null,
        usuario,
      });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postVerificarAlertas(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }
      if (!temPermissao(usuario, 'CHAMADA_FAZER', ['PROFESSOR', 'OPERADOR'])) {
        return res.status(403).json({ erro: 'Sem permissão para verificar alertas.' });
      }

      const resultado = await frequenciaService.verificarAlertas({ usuario });
      return res.json(resultado);
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getAlertas(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }

      const rawAtivos = String(req.query?.ativos ?? 'true').toLowerCase();
      if (rawAtivos !== 'true' && rawAtivos !== 'false') {
        return res.status(400).json({ erro: 'Parâmetro "ativos" deve ser true ou false.' });
      }

      const itens = await frequenciaService.listarAlertas({
        somenteAtivos: rawAtivos !== 'false',
        usuario,
      });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postResolverAlerta(req, res) {
    try {
      const usuario = extrairUsuarioAutenticado(req);
      if (!usuario) {
        return res.status(401).json({ erro: 'Não autenticado.' });
      }
      if (!temPermissao(usuario, 'FALTA_APROVAR', [])) {
        return res.status(403).json({ erro: 'Sem permissão para resolver alertas de abandono.' });
      }

      const { id } = req.params || {};
      if (!isUuid(id)) {
        return res.status(400).json({ erro: 'Parâmetro "id" inválido.' });
      }

      const registro = await frequenciaService.resolverAlerta({
        id: id.trim(),
        resolvidoPor: usuario.id,
        usuario,
      });
      return res.json({ item: registro });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  return {
    getChamada,
    putChamada,
    getJustificativas,
    postAprovarJustificativa,
    getHistorico,
    postVerificarAlertas,
    getAlertas,
    postResolverAlerta,
  };
}