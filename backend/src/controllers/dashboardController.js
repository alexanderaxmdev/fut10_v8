import { montarDashboard } from '../services/dashboardService.js';

export async function dashboardController(req, res, next) {
  try {
    const dados = await montarDashboard();
    return res.status(200).json(dados);
  } catch (erro) {
    return next(erro);
  }
}