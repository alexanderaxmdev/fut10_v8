// src/routes/frequenciaRoutes.js
import { Router } from 'express';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validarParamUuid(nomeParam = 'id') {
  return (req, res, next) => {
    const valor = req.params[nomeParam];
    if (!valor || !UUID_REGEX.test(valor)) {
      return res.status(400).json({
        erro: `Parâmetro "${nomeParam}" inválido. Informe um UUID válido.`,
      });
    }
    return next();
  };
}

export default function criarFrequenciaRoutes(frequenciaController) {
  if (!frequenciaController) {
    throw new Error('frequenciaController é obrigatório em criarFrequenciaRoutes.');
  }

  const router = Router();

  // Chamada (GET consulta, PUT cria/atualiza presença)
  router.get('/chamada', frequenciaController.getChamada);
  router.put('/chamada', frequenciaController.putChamada);

  // Justificativas (aprovação exige FALTA_APROVAR - validado no Service/Banco)
  router.get('/justificativas', frequenciaController.getJustificativas);
  router.post(
    '/justificativas/:id/aprovar',
    validarParamUuid('id'),
    frequenciaController.postAprovarJustificativa
  );

  // Histórico de frequência
  router.get('/historico', frequenciaController.getHistorico);

  // Alertas de abandono (30 faltas consecutivas injustificadas)
  router.get('/alertas', frequenciaController.getAlertas);
  router.post('/alertas/verificar', frequenciaController.postVerificarAlertas);
  router.post(
    '/alertas/:id/resolver',
    validarParamUuid('id'),
    frequenciaController.postResolverAlerta
  );

  return router;
}