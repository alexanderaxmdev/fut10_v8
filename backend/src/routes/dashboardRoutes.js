import { Router } from 'express';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import { dashboardController } from '../controllers/dashboardController.js';

const router = Router();

function exigirSessaoValida(req, res, next) {
  if (!req.usuario?.id) {
    return res.status(401).json({
      error: 'Sessão inválida ou expirada.',
      mensagem: 'Sessão inválida ou expirada.',
    });
  }
  return next();
}

router.get('/', autenticarToken, exigirSessaoValida, dashboardController);

export default router;