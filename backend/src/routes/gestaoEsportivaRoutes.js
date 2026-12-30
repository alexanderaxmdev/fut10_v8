import { Router } from 'express';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import * as controller from '../controllers/gestaoEsportivaController.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validarUuidParam(req, res, next) {
  const { id } = req.params;
  if (!UUID_REGEX.test(String(id || '').trim())) {
    const msg = 'Parâmetro id deve ser um UUID válido.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  return next();
}

const router = Router();

// Defesa em profundidade (app.js também aplica autenticarToken)
router.use(autenticarToken);

router.get('/bootstrap', controller.getBootstrap);

router.post('/categorias', controller.postCategoria);
router.put('/categorias/:id', validarUuidParam, controller.putCategoria);

router.post('/turmas', controller.postTurma);
router.put('/turmas/:id', validarUuidParam, controller.putTurma);
router.post('/turmas/:id/horarios', validarUuidParam, controller.postHorarioTurma);

router.post('/matriculas', controller.postMatricula);
router.put('/matriculas/:id', validarUuidParam, controller.putMatricula);

router.post('/calendario', controller.postCalendario);
router.put('/calendario/:id', validarUuidParam, controller.putCalendario);

router.post('/alertas-abandono/recalcular', controller.postRecalcularAlertas);
router.post('/alertas-abandono/:id/resolver', validarUuidParam, controller.postResolverAlerta);

export default router;