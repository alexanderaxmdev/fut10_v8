import jwt from 'jsonwebtoken';
import { obterSegredoJwt } from '../config/jwt.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function autenticarToken(req, res, next) {
  const cabecalhoAuth = String(req.headers.authorization || '').trim();

  if (!cabecalhoAuth.toLowerCase().startsWith('bearer ')) {
    return res.status(401).json({
      error: 'Token de autenticação não informado.',
      mensagem: 'Token de autenticação não informado.',
    });
  }

  const token = cabecalhoAuth.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      error: 'Token de autenticação inválido.',
      mensagem: 'Token de autenticação inválido.',
    });
  }

  let segredo;
  try {
    segredo = obterSegredoJwt();
  } catch (erroConfig) {
    return next(erroConfig);
  }

  try {
    const payload = jwt.verify(token, segredo, { algorithms: ['HS256'] });
    const usuarioId = String(payload?.usuarioId || '').trim();
    const perfil = String(payload?.perfil || '').trim();

    if (!usuarioId || !perfil || !UUID_REGEX.test(usuarioId)) {
      return res.status(401).json({
        error: 'Sessão inválida ou expirada.',
        mensagem: 'Sessão inválida ou expirada.',
      });
    }

    req.usuario = {
      id: usuarioId,
      usuario: payload?.usuario ? String(payload.usuario).trim() : null,
      perfil,
    };

    return next();
  } catch (_erro) {
    return res.status(401).json({
      error: 'Sessão inválida ou expirada.',
      mensagem: 'Sessão inválida ou expirada.',
    });
  }
}