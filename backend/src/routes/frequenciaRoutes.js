// src/routes/frequenciaRoutes.js
import { Router } from 'express';

export default function criarFrequenciaRoutes(frequenciaController) {
  const router = Router();

  router.get('/chamada', frequenciaController.getChamada);
  router.put('/chamada', frequenciaController.putChamada);

  router.get('/justificativas', frequenciaController.getJustificativas);
  router.post('/justificativas/:id/aprovar', frequenciaController.postAprovarJustificativa);

  router.get('/historico', frequenciaController.getHistorico);

  router.get('/alertas', frequenciaController.getAlertas);
  router.post('/alertas/verificar', frequenciaController.postVerificarAlertas);
  router.post('/alertas/:id/resolver', frequenciaController.postResolverAlerta);

  return router;
}