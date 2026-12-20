import { Router } from 'express';
import { pool } from '../config/db.js';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import criarFinanceiroRepository from '../repositories/financeiroRepository.js';
import criarFinanceiroService from '../services/financeiroService.js';
import criarFinanceiroController from '../controllers/financeiroController.js';

const router = Router();
const controller = criarFinanceiroController(
  criarFinanceiroService(criarFinanceiroRepository(pool))
);

router.use(autenticarToken);

router.get('/resumo', controller.resumo);
router.get('/mensalidades', controller.listarMensalidades);
router.post('/mensalidades/gerar', controller.gerarMensalidades);
router.post('/mensalidades/recalcular-status', controller.recalcularStatus);
router.post('/mensalidades/valor-manual', controller.definirValorManual);
router.get('/pagamentos', controller.listarPagamentos);
router.post('/pagamentos', controller.criarPagamento);
router.post('/pagamentos/alocar', controller.alocarPagamento);
router.get('/estornos', controller.listarEstornos);
router.post('/estornos', controller.criarEstorno);
router.get('/descontos', controller.listarDescontos);
router.post('/descontos', controller.criarDesconto);
router.get('/planos', controller.listarPlanos);
router.post('/planos', controller.salvarPlano);

export default router;