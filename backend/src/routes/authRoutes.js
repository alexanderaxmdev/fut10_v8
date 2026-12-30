import { Router } from 'express';
import { loginController } from '../controllers/authController.js';

const router = Router();

// Limite simples em memória por IP para reduzir força bruta em /login
const JANELA_MS = 60 * 1000;
const MAX_TENTATIVAS = 15;
const tentativasPorIp = new Map();

function limitarTentativasLogin(req, res, next) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'desconhecido');
  const agora = Date.now();
  const registro = tentativasPorIp.get(ip);

  if (!registro || agora - registro.inicio > JANELA_MS) {
    tentativasPorIp.set(ip, { inicio: agora, contador: 1 });
    return next();
  }

  registro.contador += 1;
  if (registro.contador > MAX_TENTATIVAS) {
    return res.status(429).json({
      error: 'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
      mensagem: 'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
    });
  }

  return next();
}

function exigirObjetoLogin(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({
      error: 'Corpo da requisição deve ser um objeto JSON.',
      mensagem: 'Corpo da requisição deve ser um objeto JSON.',
    });
  }
  return next();
}

router.post('/login', limitarTentativasLogin, exigirObjetoLogin, loginController);

export default router;