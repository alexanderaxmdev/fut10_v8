import { Router } from 'express';
import { pool } from '../config/db.js';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import criarFinanceiroRepository from '../repositories/financeiroRepository.js';
import criarFinanceiroService from '../services/financeiroService.js';
import criarFinanceiroController from '../controllers/financeiroController.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function exigirJsonEmEscrita(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({
      error: 'Content-Type deve ser application/json.',
      mensagem: 'Content-Type deve ser application/json.',
    });
  }
  return next();
}

function exigirPermissao(...codigosPermissao) {
  return asyncHandler(async (req, res, next) => {
    const usuarioId = req.usuario?.id;
    if (!usuarioId || !UUID_REGEX.test(usuarioId)) {
      return res.status(401).json({
        error: 'Sessão inválida ou expirada.',
        mensagem: 'Sessão inválida ou expirada.',
      });
    }

    const { rows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1
           FROM unnest($2::text[]) AS codigo
          WHERE public.usuario_tem_permissao($1::uuid, codigo)
       ) AS permitido`,
      [usuarioId, codigosPermissao]
    );

    if (!rows[0]?.permitido) {
      return res.status(403).json({
        error: 'Acesso negado para esta operação financeira.',
        mensagem: 'Acesso negado para esta operação financeira.',
      });
    }

    return next();
  });
}

const router = Router();
const controller = criarFinanceiroController(
  criarFinanceiroService(criarFinanceiroRepository(pool))
);

router.use(autenticarToken);
router.use(exigirJsonEmEscrita);

router.get(
  '/resumo',
  exigirPermissao('MENSALIDADE_VER', 'RELATORIOS_VER'),
  asyncHandler(controller.resumo)
);
router.get(
  '/mensalidades',
  exigirPermissao('MENSALIDADE_VER'),
  asyncHandler(controller.listarMensalidades)
);
router.post(
  '/mensalidades/gerar',
  exigirPermissao('MENSALIDADE_RECEBER', 'PRECO_ALTERAR'),
  asyncHandler(controller.gerarMensalidades)
);
router.post(
  '/mensalidades/recalcular-status',
  exigirPermissao('MENSALIDADE_RECEBER', 'PRECO_ALTERAR'),
  asyncHandler(controller.recalcularStatus)
);
router.post(
  '/mensalidades/valor-manual',
  exigirPermissao('DESCONTO_CONCEDER'),
  asyncHandler(controller.definirValorManual)
);

router.get(
  '/pagamentos',
  exigirPermissao('MENSALIDADE_VER', 'MENSALIDADE_RECEBER'),
  asyncHandler(controller.listarPagamentos)
);
router.post(
  '/pagamentos',
  exigirPermissao('MENSALIDADE_RECEBER'),
  asyncHandler(controller.criarPagamento)
);
router.post(
  '/pagamentos/alocar',
  exigirPermissao('MENSALIDADE_RECEBER'),
  asyncHandler(controller.alocarPagamento)
);

router.get(
  '/estornos',
  exigirPermissao('MENSALIDADE_VER', 'ESTORNO_AUTORIZAR'),
  asyncHandler(controller.listarEstornos)
);
router.post(
  '/estornos',
  exigirPermissao('ESTORNO_AUTORIZAR'),
  asyncHandler(controller.criarEstorno)
);

router.get(
  '/descontos',
  exigirPermissao('MENSALIDADE_VER', 'DESCONTO_CONCEDER'),
  asyncHandler(controller.listarDescontos)
);
router.post(
  '/descontos',
  exigirPermissao('DESCONTO_CONCEDER'),
  asyncHandler(controller.criarDesconto)
);

router.get(
  '/planos',
  exigirPermissao('MENSALIDADE_VER', 'PRECO_ALTERAR'),
  asyncHandler(controller.listarPlanos)
);
router.post(
  '/planos',
  exigirPermissao('PRECO_ALTERAR'),
  asyncHandler(controller.salvarPlano)
);

export default router;