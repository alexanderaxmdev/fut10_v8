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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroHttp(statusCode, mensagem) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function obterUsuarioAutenticado(req) {
  const id = String(req?.usuario?.id || req?.usuarioId || '').trim();
  const perfil = String(req?.usuario?.perfil || '').trim();

  if (!id || !UUID_REGEX.test(id)) {
    throw criarErroHttp(401, 'Sessão inválida ou não autenticada.');
  }

  return {
    id,
    perfil,
    usuario: req?.usuario?.usuario ? String(req.usuario.usuario).trim() : null,
    permissoes: Array.isArray(req?.usuario?.permissoes) ? req.usuario.permissoes : [],
  };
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

export async function getProdutos(_req, res, next) {
  try {
    const dados = await obterProdutos();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function postProduto(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const body = validarBodyObjeto(req.body);
    const criado = await cadastrarProduto(usuario.id, body);
    return res.status(201).json(criado);
  } catch (err) {
    return next(err);
  }
}

export async function putProduto(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const id = validarUuidParam(req.params?.id, 'id');
    const body = validarBodyObjeto(req.body);
    const atualizado = await editarProduto(usuario.id, id, body);
    if (!atualizado) {
      return res.status(404).json({
        error: 'Produto não encontrado.',
        mensagem: 'Produto não encontrado.',
      });
    }
    return res.json(atualizado);
  } catch (err) {
    return next(err);
  }
}

export async function getMovimentosEstoque(_req, res, next) {
  try {
    const dados = await obterMovimentosEstoque();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function postMovimentoEstoque(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const body = validarBodyObjeto(req.body);
    const criado = await criarMovimentoEstoque(usuario.id, body);
    return res.status(201).json(criado);
  } catch (err) {
    return next(err);
  }
}

export async function getVendas(_req, res, next) {
  try {
    const dados = await obterVendas();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function postVenda(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const body = validarBodyObjeto(req.body);
    const venda = await realizarVenda(usuario, usuario.id, body);
    return res.status(201).json(venda);
  } catch (err) {
    return next(err);
  }
}

export async function getFiadosAtrasados(_req, res, next) {
  try {
    const dados = await obterFiadosAtrasados();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function postEstornoVenda(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const body = validarBodyObjeto(req.body);
    const estorno = await estornarVenda(usuario.id, body);
    return res.status(201).json(estorno);
  } catch (err) {
    return next(err);
  }
}

export async function getCreditos(_req, res, next) {
  try {
    const dados = await obterCreditos();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function putCredito(req, res, next) {
  try {
    const usuario = obterUsuarioAutenticado(req);
    const body = validarBodyObjeto(req.body);
    const credito = await atualizarCredito(usuario.id, body);
    if (!credito) {
      return res.status(404).json({
        error: 'Crédito não encontrado.',
        mensagem: 'Crédito não encontrado.',
      });
    }
    return res.json(credito);
  } catch (err) {
    return next(err);
  }
}