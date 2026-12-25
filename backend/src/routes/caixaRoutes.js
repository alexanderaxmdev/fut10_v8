import { Router } from 'express';
import {
  getCaixaAtual,
  getDetalheCaixa,
  getHistoricoCaixas,
  postAbrirCaixa,
  postFecharCaixa,
  postReabrirCaixa,
  getHistoricoReaberturas,
} from '../controllers/caixaController.js';

const router = Router();

router.get('/atual', getCaixaAtual);
router.get('/historico', getHistoricoCaixas);
router.get('/reaberturas', getHistoricoReaberturas);
router.get('/:id', getDetalheCaixa);

router.post('/abrir', postAbrirCaixa);
router.post('/:id/fechar', postFecharCaixa);
router.post('/:id/reabrir', postReabrirCaixa);

export default router;