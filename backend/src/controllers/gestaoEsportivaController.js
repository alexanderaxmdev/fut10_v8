import * as service from '../services/gestaoEsportivaService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function obterUsuarioId(req) {
  const id = req?.usuario?.id;
  if (!id || !UUID_REGEX.test(String(id))) {
    return null;
  }
  return String(id);
}

function exigirUsuarioAutenticado(req, res) {
  const usuarioId = obterUsuarioId(req);
  if (!usuarioId) {
    const msg = 'Sessão inválida ou expirada.';
    res.status(401).json({ error: msg, mensagem: msg });
    return null;
  }
  return usuarioId;
}

function exigirUuidParam(req, res, nomeCampo = 'id') {
  const limpo = String(req.params?.[nomeCampo] ?? '').trim();
  if (!UUID_REGEX.test(limpo)) {
    const msg = `Parâmetro ${nomeCampo} deve ser um UUID válido.`;
    res.status(400).json({ error: msg, mensagem: msg });
    return null;
  }
  return limpo;
}

function exigirCorpoObjeto(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    const msg = 'Corpo da requisição (JSON) é obrigatório.';
    res.status(400).json({ error: msg, mensagem: msg });
    return null;
  }
  return req.body;
}

async function executar(res, next, statusCode, acao) {
  try {
    const resultado = await acao();
    res.status(statusCode).json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function getBootstrap(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  return executar(res, next, 200, () => service.obterBootstrap());
}

export async function postCategoria(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 201, () => service.criarCategoria(usuarioId, body));
}

export async function putCategoria(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 200, () => service.editarCategoria(usuarioId, id, body));
}

export async function postTurma(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 201, () => service.criarTurma(usuarioId, body));
}

export async function putTurma(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 200, () => service.editarTurma(usuarioId, id, body));
}

export async function postHorarioTurma(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 201, () => service.criarHorarioTurma(usuarioId, id, body));
}

export async function postMatricula(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 201, () => service.criarMatricula(usuarioId, body));
}

export async function putMatricula(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 200, () => service.editarMatricula(usuarioId, id, body));
}

export async function postCalendario(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 201, () => service.criarCalendario(usuarioId, body));
}

export async function putCalendario(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  const body = exigirCorpoObjeto(req, res);
  if (!body) return;
  return executar(res, next, 200, () => service.editarCalendario(usuarioId, id, body));
}

export async function postRecalcularAlertas(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  return executar(res, next, 200, () => service.recalcularAlertas(usuarioId));
}

export async function postResolverAlerta(req, res, next) {
  const usuarioId = exigirUsuarioAutenticado(req, res);
  if (!usuarioId) return;
  const id = exigirUuidParam(req, res, 'id');
  if (!id) return;
  return executar(res, next, 200, () => service.resolverAlerta(usuarioId, id));
}