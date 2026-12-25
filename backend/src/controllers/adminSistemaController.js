import {
  obterUsuarios,
  obterUsuario,
  cadastrarUsuario,
  editarUsuario,
  obterPermissoes,
  atualizarPerfilPermissoes,
  atualizarUsuarioPermissoes,
  atualizarPermissaoCustom,
  executarPresetOperador,
  obterHistoricoLogin,
  obterConfiguracoes,
  atualizarConfiguracao,
  obterDashboardComponentes,
  atualizarDashboardComponente,
  obterAuditLog,
} from '../services/adminSistemaService.js';

function usuarioIdDaReq(req) {
  return req.usuario?.id || req.user?.id || null;
}

export async function getUsuarios(req, res, next) {
  try {
    const dados = await obterUsuarios(usuarioIdDaReq(req));
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function getUsuario(req, res, next) {
  try {
    const usuario = await obterUsuario(usuarioIdDaReq(req), req.params.id);
    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado.', mensagem: 'Usuário não encontrado.' });
    }
    res.json(usuario);
  } catch (err) {
    next(err);
  }
}

export async function postUsuario(req, res, next) {
  try {
    const usuario = await cadastrarUsuario(usuarioIdDaReq(req), req.body);
    res.status(201).json(usuario);
  } catch (err) {
    next(err);
  }
}

export async function patchUsuario(req, res, next) {
  try {
    const usuario = await editarUsuario(usuarioIdDaReq(req), req.params.id, req.body);
    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado.', mensagem: 'Usuário não encontrado.' });
    }
    res.json(usuario);
  } catch (err) {
    next(err);
  }
}

export async function getPermissoes(req, res, next) {
  try {
    const dados = await obterPermissoes(usuarioIdDaReq(req));
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function putPerfilPermissoes(req, res, next) {
  try {
    const resultado = await atualizarPerfilPermissoes(usuarioIdDaReq(req), req.body);
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function putUsuarioPermissoes(req, res, next) {
  try {
    const resultado = await atualizarUsuarioPermissoes(usuarioIdDaReq(req), req.params.id, req.body);
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function putPermissaoCustom(req, res, next) {
  try {
    const resultado = await atualizarPermissaoCustom(usuarioIdDaReq(req), req.params.id, req.body);
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function postPresetOperador(req, res, next) {
  try {
    const resultado = await executarPresetOperador(usuarioIdDaReq(req), req.params.id, req.body);
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function getHistoricoLogin(req, res, next) {
  try {
    const dados = await obterHistoricoLogin(usuarioIdDaReq(req), req.query);
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function getConfiguracoes(req, res, next) {
  try {
    const dados = await obterConfiguracoes(usuarioIdDaReq(req));
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function putConfiguracao(req, res, next) {
  try {
    const resultado = await atualizarConfiguracao(usuarioIdDaReq(req), req.body);
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function getDashboardComponentes(req, res, next) {
  try {
    const dados = await obterDashboardComponentes(usuarioIdDaReq(req));
    res.json(dados);
  } catch (err) {
    next(err);
  }
}

export async function putDashboardComponente(req, res, next) {
  try {
    const resultado = await atualizarDashboardComponente(usuarioIdDaReq(req), req.body);
    if (!resultado) {
      return res.status(404).json({ error: 'Componente não encontrado.', mensagem: 'Componente não encontrado.' });
    }
    res.json(resultado);
  } catch (err) {
    next(err);
  }
}

export async function getAuditLog(req, res, next) {
  try {
    const dados = await obterAuditLog(usuarioIdDaReq(req), req.query);
    res.json(dados);
  } catch (err) {
    next(err);
  }
}