import * as service from '../services/gestaoEsportivaService.js';

function obterUsuarioId(req) {
  return req.usuario?.id || req.user?.id || req.headers['x-usuario-id'] || null;
}

export async function getBootstrap(_req, res, next) {
  try {
    res.json(await service.obterBootstrap());
  } catch (err) {
    next(err);
  }
}

export async function postCategoria(req, res, next) {
  try {
    res.status(201).json(await service.criarCategoria(obterUsuarioId(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function putCategoria(req, res, next) {
  try {
    res.json(await service.editarCategoria(obterUsuarioId(req), req.params.id, req.body));
  } catch (err) {
    next(err);
  }
}

export async function postTurma(req, res, next) {
  try {
    res.status(201).json(await service.criarTurma(obterUsuarioId(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function putTurma(req, res, next) {
  try {
    res.json(await service.editarTurma(obterUsuarioId(req), req.params.id, req.body));
  } catch (err) {
    next(err);
  }
}

export async function postHorarioTurma(req, res, next) {
  try {
    res.status(201).json(
      await service.criarHorarioTurma(obterUsuarioId(req), req.params.id, req.body)
    );
  } catch (err) {
    next(err);
  }
}

export async function postMatricula(req, res, next) {
  try {
    res.status(201).json(await service.criarMatricula(obterUsuarioId(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function putMatricula(req, res, next) {
  try {
    res.json(await service.editarMatricula(obterUsuarioId(req), req.params.id, req.body));
  } catch (err) {
    next(err);
  }
}

export async function postCalendario(req, res, next) {
  try {
    res.status(201).json(await service.criarCalendario(obterUsuarioId(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function putCalendario(req, res, next) {
  try {
    res.json(await service.editarCalendario(obterUsuarioId(req), req.params.id, req.body));
  } catch (err) {
    next(err);
  }
}

export async function postRecalcularAlertas(req, res, next) {
  try {
    res.json(await service.recalcularAlertas(obterUsuarioId(req)));
  } catch (err) {
    next(err);
  }
}

export async function postResolverAlerta(req, res, next) {
  try {
    res.json(await service.resolverAlerta(obterUsuarioId(req), req.params.id));
  } catch (err) {
    next(err);
  }
}