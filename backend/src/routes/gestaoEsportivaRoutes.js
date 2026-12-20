import { Router } from 'express';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import * as controller from '../controllers/gestaoEsportivaController.js';

const router = Router();

router.use(autenticarToken);

router.get('/bootstrap', controller.getBootstrap);

router.post('/categorias', controller.postCategoria);
router.put('/categorias/:id', controller.putCategoria);

router.post('/turmas', controller.postTurma);
router.put('/turmas/:id', controller.putTurma);
router.post('/turmas/:id/horarios', controller.postHorarioTurma);

router.post('/matriculas', controller.postMatricula);
router.put('/matriculas/:id', controller.putMatricula);

router.post('/calendario', controller.postCalendario);
router.put('/calendario/:id', controller.putCalendario);

router.post('/alertas-abandono/recalcular', controller.postRecalcularAlertas);
router.post('/alertas-abandono/:id/resolver', controller.postResolverAlerta);

export default router;