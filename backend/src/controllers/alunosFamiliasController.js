import * as service from '../services/alunosFamiliasService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function obterUsuarioId(req) {
  const id = req.usuario?.id;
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

function exigirUuidParam(req, res) {
  const id = String(req.params?.id || '').trim();
  if (!UUID_REGEX.test(id)) {
    const msg = 'Parâmetro id deve ser um UUID válido.';
    res.status(400).json({ error: msg, mensagem: msg });
    return null;
  }
  return id;
}

function exigirCorpoObjeto(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    const msg = 'Corpo da requisição (JSON) é obrigatório.';
    res.status(400).json({ error: msg, mensagem: msg });
    return null;
  }
  return req.body;
}

export async function getBootstrap(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const data = await service.obterBootstrap();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function postAluno(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const aluno = await service.criarAluno(usuarioId, body);
    res.status(201).json(aluno);
  } catch (err) {
    next(err);
  }
}

export async function putAluno(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const id = exigirUuidParam(req, res);
    if (!id) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const aluno = await service.editarAluno(usuarioId, id, body);
    res.json(aluno);
  } catch (err) {
    next(err);
  }
}

export async function getFichaAluno(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const id = exigirUuidParam(req, res);
    if (!id) return;

    const ficha = await service.obterFichaAluno(id);
    res.json(ficha);
  } catch (err) {
    next(err);
  }
}

export async function postResponsavel(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const resp = await service.criarResponsavel(usuarioId, body);
    res.status(201).json(resp);
  } catch (err) {
    next(err);
  }
}

export async function putResponsavel(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const id = exigirUuidParam(req, res);
    if (!id) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const resp = await service.editarResponsavel(usuarioId, id, body);
    res.json(resp);
  } catch (err) {
    next(err);
  }
}

export async function postAlunoResponsavel(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const vinculo = await service.vincularAlunoResponsavel(usuarioId, body);
    res.status(201).json(vinculo);
  } catch (err) {
    next(err);
  }
}

export async function postFamilia(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const familia = await service.criarFamilia(usuarioId, body);
    res.status(201).json(familia);
  } catch (err) {
    next(err);
  }
}

export async function putFamilia(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const id = exigirUuidParam(req, res);
    if (!id) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const familia = await service.editarFamilia(usuarioId, id, body);
    res.json(familia);
  } catch (err) {
    next(err);
  }
}

export async function postFamiliaAluno(req, res, next) {
  try {
    const usuarioId = exigirUsuarioAutenticado(req, res);
    if (!usuarioId) return;

    const body = exigirCorpoObjeto(req, res);
    if (!body) return;

    const vinculo = await service.vincularFamiliaAluno(usuarioId, body);
    res.status(201).json(vinculo);
  } catch (err) {
    next(err);
  }
}