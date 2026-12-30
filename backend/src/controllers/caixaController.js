import {
  obterCaixaAtual,
  obterDetalheCaixa,
  obterHistoricoCaixas,
  realizarAberturaCaixa,
  realizarFechamentoCaixa,
  realizarReaberturaCaixa,
  obterHistoricoReaberturas,
} from '../services/caixaService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroHttp(statusCode, mensagem) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function exigirUsuarioId(req) {
  const id = String(req?.usuario?.id || '').trim();
  if (!id || !UUID_REGEX.test(id)) {
    throw criarErroHttp(401, 'Sessão inválida ou não autenticada.');
  }
  return id;
}

function validarUuidParam(valor, nomeCampo = 'id') {
  const id = String(valor || '').trim();
  if (!UUID_REGEX.test(id)) {
    throw criarErroHttp(400, `Parâmetro ${nomeCampo} inválido (UUID esperado).`);
  }
  return id;
}

function validarBodyObjeto(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw criarErroHttp(400, 'Corpo da requisição inválido ou vazio.');
  }
  return body;
}

function normalizarLimiteQuery(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    return undefined;
  }
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 1 || num > 500) {
    throw criarErroHttp(400, 'Parâmetro limite inválido (informe um inteiro entre 1 e 500).');
  }
  return num;
}

export async function getCaixaAtual(_req, res, next) {
  try {
    const caixa = await obterCaixaAtual();
    return res.json(caixa);
  } catch (err) {
    return next(err);
  }
}

export async function getDetalheCaixa(req, res, next) {
  try {
    const id = validarUuidParam(req.params?.id, 'id');
    const caixa = await obterDetalheCaixa(id);
    if (!caixa) {
      return res.status(404).json({
        error: 'Caixa não encontrado.',
        mensagem: 'Caixa não encontrado.',
      });
    }
    return res.json(caixa);
  } catch (err) {
    return next(err);
  }
}

export async function getHistoricoCaixas(req, res, next) {
  try {
    const limite = normalizarLimiteQuery(req.query?.limite);
    const dados = await obterHistoricoCaixas(limite);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function postAbrirCaixa(req, res, next) {
  try {
    const usuarioId = exigirUsuarioId(req);
    const body = validarBodyObjeto(req.body);
    const caixa = await realizarAberturaCaixa(usuarioId, body);
    return res.status(201).json(caixa);
  } catch (err) {
    return next(err);
  }
}

export async function postFecharCaixa(req, res, next) {
  try {
    const usuarioId = exigirUsuarioId(req);
    const id = validarUuidParam(req.params?.id, 'id');
    const body = validarBodyObjeto(req.body);
    const caixa = await realizarFechamentoCaixa(usuarioId, id, body);
    if (!caixa) {
      return res.status(404).json({
        error: 'Caixa não encontrado.',
        mensagem: 'Caixa não encontrado.',
      });
    }
    return res.json(caixa);
  } catch (err) {
    return next(err);
  }
}

export async function postReabrirCaixa(req, res, next) {
  try {
    const usuarioId = exigirUsuarioId(req);
    const id = validarUuidParam(req.params?.id, 'id');
    const body = validarBodyObjeto(req.body);
    const resultado = await realizarReaberturaCaixa(usuarioId, id, body);
    if (!resultado) {
      return res.status(404).json({
        error: 'Caixa não encontrado.',
        mensagem: 'Caixa não encontrado.',
      });
    }
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function getHistoricoReaberturas(req, res, next) {
  try {
    const limite = normalizarLimiteQuery(req.query?.limite);
    const dados = await obterHistoricoReaberturas(limite);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}