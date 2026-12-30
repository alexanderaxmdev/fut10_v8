import { z } from 'zod';
import { montarDashboard } from '../services/dashboardService.js';

const schemaQueryDashboard = z.object({}).strict();

export async function dashboardController(req, res, next) {
  try {
    if (!req.usuario?.id) {
      return res.status(401).json({
        error: 'Sessão inválida ou expirada.',
        mensagem: 'Sessão inválida ou expirada.',
      });
    }

    const validacaoQuery = schemaQueryDashboard.safeParse(req.query || {});
    if (!validacaoQuery.success) {
      return res.status(400).json({
        error: 'Parâmetros de consulta inválidos para o painel.',
        mensagem: 'Parâmetros de consulta inválidos para o painel.',
      });
    }

    const dados = await montarDashboard({
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
    });

    return res.status(200).json(dados);
  } catch (erro) {
    return next(erro);
  }
}