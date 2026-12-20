// src/controllers/frequenciaController.js

export default function criarFrequenciaController(frequenciaService) {
  function extrairUsuarioId(req) {
    return (
      req.headers['x-usuario-id'] ||
      req.body?.usuario_id ||
      req.body?.aprovada_por ||
      req.body?.resolvido_por ||
      null
    );
  }

  function responderErro(res, err, statusPadrao = 400) {
    const msg = err?.message || 'Erro interno ao processar a solicitação.';
    const status = /não encontrad/i.test(msg) ? 404 : statusPadrao;
    return res.status(status).json({ error: msg, message: msg });
  }

  async function getChamada(req, res) {
    try {
      const turmaId = req.query.turma_id;
      const dataChamada = req.query.data;
      const itens = await frequenciaService.carregarChamada({ turmaId, dataChamada });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function putChamada(req, res) {
    try {
      const usuarioId = extrairUsuarioId(req);
      const { turma_id: turmaId, data_chamada: dataChamada, itens } = req.body || {};
      const salvos = await frequenciaService.salvarChamada({
        turmaId,
        dataChamada,
        usuarioId,
        itens,
      });
      return res.json({ itens: salvos, total: salvos.length });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getJustificativas(req, res) {
    try {
      const turmaId = req.query.turma_id || null;
      const filtro = req.query.filtro || 'PENDENTES';
      const itens = await frequenciaService.listarJustificativas({ turmaId, filtro });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postAprovarJustificativa(req, res) {
    try {
      const { id } = req.params;
      const aprovadaPor = req.body?.aprovada_por || extrairUsuarioId(req);
      const registro = await frequenciaService.aprovarJustificativa({ id, aprovadaPor });
      return res.json({ item: registro });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getHistorico(req, res) {
    try {
      const alunoId = req.query.aluno_id;
      const inicio = req.query.inicio || null;
      const fim = req.query.fim || null;
      const itens = await frequenciaService.consultarHistorico({ alunoId, inicio, fim });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postVerificarAlertas(req, res) {
    try {
      const resultado = await frequenciaService.verificarAlertas();
      return res.json(resultado);
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function getAlertas(req, res) {
    try {
      const somenteAtivos = String(req.query.ativos ?? 'true').toLowerCase() !== 'false';
      const itens = await frequenciaService.listarAlertas({ somenteAtivos });
      return res.json({ itens });
    } catch (err) {
      return responderErro(res, err);
    }
  }

  async function postResolverAlerta(req, res) {
    try {
      const { id } = req.params;
      const resolvidoPor = req.body?.resolvido_por || extrairUsuarioId(req);
      const registro = await frequenciaService.resolverAlerta({ id, resolvidoPor });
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