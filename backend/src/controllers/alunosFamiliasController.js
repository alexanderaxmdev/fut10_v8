import * as service from '../services/alunosFamiliasService.js';

function obterUsuarioId(req) {
  return req.user?.id || req.headers['x-usuario-id'] || null;
}

export async function getBootstrap(_req, res, next) {
  try {
    const data = await service.obterBootstrap();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function postAluno(req, res, next) {
  try {
    const aluno = await service.criarAluno(obterUsuarioId(req), req.body);
    res.status(201).json(aluno);
  } catch (err) {
    next(err);
  }
}

export async function putAluno(req, res, next) {
  try {
    const aluno = await service.editarAluno(obterUsuarioId(req), req.params.id, req.body);
    res.json(aluno);
  } catch (err) {
    next(err);
  }
}

export async function getFichaAluno(req, res, next) {
  try {
    const ficha = await service.obterFichaAluno(req.params.id);
    res.json(ficha);
  } catch (err) {
    next(err);
  }
}

export async function postResponsavel(req, res, next) {
  try {
    const resp = await service.criarResponsavel(obterUsuarioId(req), req.body);
    res.status(201).json(resp);
  } catch (err) {
    next(err);
  }
}

export async function putResponsavel(req, res, next) {
  try {
    const resp = await service.editarResponsavel(obterUsuarioId(req), req.params.id, req.body);
    res.json(resp);
  } catch (err) {
    next(err);
  }
}

export async function postAlunoResponsavel(req, res, next) {
  try {
    const vinculo = await service.vincularAlunoResponsavel(obterUsuarioId(req), req.body);
    res.status(201).json(vinculo);
  } catch (err) {
    next(err);
  }
}

export async function postFamilia(req, res, next) {
  try {
    const familia = await service.criarFamilia(obterUsuarioId(req), req.body);
    res.status(201).json(familia);
  } catch (err) {
    next(err);
  }
}

export async function putFamilia(req, res, next) {
  try {
    const familia = await service.editarFamilia(obterUsuarioId(req), req.params.id, req.body);
    res.json(familia);
  } catch (err) {
    next(err);
  }
}

export async function postFamiliaAluno(req, res, next) {
  try {
    const vinculo = await service.vincularFamiliaAluno(obterUsuarioId(req), req.body);
    res.status(201).json(vinculo);
  } catch (err) {
    next(err);
  }
}