import jwt from 'jsonwebtoken';

export function autenticarToken(req, res, next) {
  const cabecalhoAuth = req.headers.authorization || '';

  if (!cabecalhoAuth.startsWith('Bearer ')) {
    return res.status(401).json({ mensagem: 'Token de autenticação não informado.' });
  }

  const token = cabecalhoAuth.slice(7).trim();
  if (!token) {
    return res.status(401).json({ mensagem: 'Token de autenticação inválido.' });
  }

  try {
    const segredo = process.env.JWT_SECRET || 'fut10_chave_secreta_temporaria';
    const payload = jwt.verify(token, segredo);

    req.usuario = {
      id: payload.usuarioId,
      usuario: payload.usuario,
      perfil: payload.perfil,
    };

    return next();
  } catch (erro) {
    return res.status(401).json({ mensagem: 'Sessão inválida ou expirada.' });
  }
}