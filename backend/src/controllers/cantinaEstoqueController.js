import {
  obterProdutos,
  cadastrarProduto,
  editarProduto,
  obterMovimentosEstoque,
  criarMovimentoEstoque,
  obterVendas,
  realizarVenda,
  obterFiadosAtrasados,
  estornarVenda,
  obterCreditos,
  atualizarCredito,
} from '../services/cantinaEstoqueService.js';

export async function getProdutos(req, res, next) {
  try {
    const dados = await obterProdutos();
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function postProduto(req, res, next) {
  try {
    const criado = await cadastrarProduto(req.usuarioId, req.body);
    res.status(201).json(criado);
  } catch (err) {
    next(err);
  }
}

export async function putProduto(req, res, next) {
  try {
    const atualizado = await editarProduto(req.usuarioId, req.params.id, req.body);
    if (!atualizado) {
      return res.status(404).json({ error: 'Produto não encontrado.', mensagem: 'Produto não encontrado.' });
    }
    res.json(atualizado);
  } catch (err) {
    next(err);
  }
}

export async function getMovimentosEstoque(req, res, next) {
  try {
    const dados = await obterMovimentosEstoque();
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function postMovimentoEstoque(req, res, next) {
  try {
    const criado = await criarMovimentoEstoque(req.usuarioId, req.body);
    res.status(201).json(criado);
  } catch (err) {
    next(err);
  }
}

export async function getVendas(req, res, next) {
  try {
    const dados = await obterVendas();
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function postVenda(req, res, next) {
  try {
    const usuario = req.usuario || req.user || {};
    const venda = await realizarVenda(usuario, req.usuarioId, req.body);
    res.status(201).json(venda);
  } catch (err) {
    next(err);
  }
}

export async function getFiadosAtrasados(req, res, next) {
  try {
    const dados = await obterFiadosAtrasados();
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function postEstornoVenda(req, res, next) {
  try {
    const estorno = await estornarVenda(req.usuarioId, req.body);
    res.status(201).json(estorno);
  } catch (err) {
    next(err);
  }
}

export async function getCreditos(req, res, next) {
  try {
    const dados = await obterCreditos();
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function putCredito(req, res, next) {
  try {
    const credito = await atualizarCredito(req.usuarioId, req.body);
    res.json(credito);
  } catch (err) {
    next(err);
  }
}