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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function obterUsuarioId(req) {
  const id = String(req.usuario?.id || '').trim();
  return UUID_REGEX.test(id) ? id : null;
}

function exigirAutenticado(req, res) {
  const usuarioId = obterUsuarioId(req);
  if (!usuarioId) {
    res.status(401).json({
      error: 'Sessão inválida ou expirada.',
      mensagem: 'Sessão inválida ou expirada.',
    });
    return null;
  }
  return usuarioId;
}

function validarUuid(req, res, id = req.params?.id) {
  const valor = String(id || '').trim();
  if (!UUID_REGEX.test(valor)) {
    res.status(400).json({
      error: 'Parâmetro id inválido (esperado UUID).',
      mensagem: 'Parâmetro id inválido (esperado UUID).',
    });
    return null;
  }
  return valor;
}

function validarCorpoObjeto(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({
      error: 'Corpo da requisição deve ser um objeto JSON.',
      mensagem: 'Corpo da requisição deve ser um objeto JSON.',
    });
    return null;
  }
  return req.body;
}

function normalizarFiltroLogin(query = {}) {
  const filtro = {};
  if (query.sucesso !== undefined && String(query.sucesso).trim() !== '') {
    const val = String(query.sucesso).trim().toLowerCase();
    if (val === 'true' || val === 'false') {
      filtro.sucesso = val === 'true';
    } else {
      const err = new Error('Filtro sucesso inválido (use true ou false).');
      err.statusCode = 400;
      err.publicMessage = err.message;
      throw err;
    }
  }
  return filtro;
}

function normalizarFiltroAuditoria(query = {}) {
  const filtro = {};
  if (query.tabela !== undefined && String(query.tabela).trim() !== '') {
    filtro.tabela = String(query.tabela).trim().slice(0, 100);
  }
  if (query.acao !== undefined && String(query.acao).trim() !== '') {
    const acao = String(query.acao).trim().toUpperCase();
    if (!['INSERT', 'UPDATE', 'DELETE'].includes(acao)) {
      const err = new Error('Filtro acao inválido (use INSERT, UPDATE ou DELETE).');
      err.statusCode = 400;
      err.publicMessage = err.message;
      throw err;
    }
    filtro.acao = acao;
  }
  return filtro;
}

export async function getUsuarios(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const dados = await obterUsuarios(usuarioId);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function getUsuario(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const id = validarUuid(req, res);
    if (!id) return;

    const usuario = await obterUsuario(usuarioId, id);
    if (!usuario) {
      return res.status(404).json({
        error: 'Usuário não encontrado.',
        mensagem: 'Usuário não encontrado.',
      });
    }
    return res.json(usuario);
  } catch (err) {
    return next(err);
  }
}

export async function postUsuario(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const usuario = await cadastrarUsuario(usuarioId, corpo);
    return res.status(201).json(usuario);
  } catch (err) {
    return next(err);
  }
}

export async function patchUsuario(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const id = validarUuid(req, res);
    if (!id) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const usuario = await editarUsuario(usuarioId, id, corpo);
    if (!usuario) {
      return res.status(404).json({
        error: 'Usuário não encontrado.',
        mensagem: 'Usuário não encontrado.',
      });
    }
    return res.json(usuario);
  } catch (err) {
    return next(err);
  }
}

export async function getPermissoes(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const dados = await obterPermissoes(usuarioId);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function putPerfilPermissoes(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await atualizarPerfilPermissoes(usuarioId, corpo);
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function putUsuarioPermissoes(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const id = validarUuid(req, res);
    if (!id) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await atualizarUsuarioPermissoes(usuarioId, id, corpo);
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function putPermissaoCustom(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const id = validarUuid(req, res);
    if (!id) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await atualizarPermissaoCustom(usuarioId, id, corpo);
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function postPresetOperador(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const id = validarUuid(req, res);
    if (!id) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await executarPresetOperador(usuarioId, id, corpo);
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function getHistoricoLogin(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const filtro = normalizarFiltroLogin(req.query);
    const dados = await obterHistoricoLogin(usuarioId, filtro);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function getConfiguracoes(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const dados = await obterConfiguracoes(usuarioId);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function putConfiguracao(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await atualizarConfiguracao(usuarioId, corpo);
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function getDashboardComponentes(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const dados = await obterDashboardComponentes(usuarioId);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function putDashboardComponente(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const corpo = validarCorpoObjeto(req, res);
    if (!corpo) return;

    const resultado = await atualizarDashboardComponente(usuarioId, corpo);
    if (!resultado) {
      return res.status(404).json({
        error: 'Componente não encontrado.',
        mensagem: 'Componente não encontrado.',
      });
    }
    return res.json(resultado);
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLog(req, res, next) {
  try {
    const usuarioId = exigirAutenticado(req, res);
    if (!usuarioId) return;
    const filtro = normalizarFiltroAuditoria(req.query);
    const dados = await obterAuditLog(usuarioId, filtro);
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
}