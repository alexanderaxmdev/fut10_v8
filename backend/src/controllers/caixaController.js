import {
  obterCaixaAtual,
  obterDetalheCaixa,
  obterHistoricoCaixas,
  realizarAberturaCaixa,
  realizarFechamentoCaixa,
  realizarReaberturaCaixa,
  obterHistoricoReaberturas,
} from '../services/caixaService.js';

function usuarioIdDaReq(req) {
  return req.usuario?.id || req.user?.id || null;
}

export async function getCaixaAtual(req, res, next) {
  try {
    const caixa = await obterCaixaAtual();
    res.json(caixa);
  } catch (err) {
    next(err);
  }
}

export async function getDetalheCaixa(req, res, next) {
  try {
    const caixa = await obterDetalheCaixa(req.params.id);
    if (!caixa) {
      return res.status(404).json({ error: 'Caixa não encontrado.', mensagem: 'Caixa não encontrado.' });
    }
    res.json(caixa);
  } catch (err) {
    next(err);
  }
}

export async function getHistoricoCaixas(req, res, next) {
  try {
    const dados = await obterHistoricoCaixas(req.query.limite);
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function postAbrirCaixa(req, res, next) {
  try {
    const caixa = await realizarAberturaCaixa(usuarioIdDaReq(req), req.body);
    res.status(201).json(caixa);
  } catch (err) {
    next(err);
  }
}

export async function postFecharCaixa(req, res, next) {
  try {
    const caixa = await realizarFechamentoCaixa(usuarioIdDaReq(req), req.params.id, req.body);
    if (!caixa) {
      return res.status(404).json({ error: 'Caixa não encontrado.', mensagem: 'Caixa não encontrado.' });
    }
    res.json(caixa);
  } catch (err) {
    next(err);
  }
}

export async function postReabrirCaixa(req, res, next) {
  try {
    const resultado = await realizarReaberturaCaixa(usuarioIdDaReq(req), req.params.id, req.body);
    if (!resultado) {
      return res.status(404).json({ error: 'Caixa não encontrado.', mensagem: 'Caixa não encontrado.' });
    }
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function getHistoricoReaberturas(req, res, next) {
  try {
    const dados = await obterHistoricoReaberturas(req.query.limite);
    res.json(dados);
  } catch (err) {
    next(err);
  }
}