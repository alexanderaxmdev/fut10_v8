import { Router } from 'express';
import { z } from 'zod';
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, 'ID do caixa inválido (UUID esperado).');

const saldoInicialSchema = z.coerce
  .number()
  .finite('Saldo inicial inválido.')
  .min(0, 'Saldo inicial não pode ser negativo.');

const abrirCaixaSchema = z
  .object({
    data_referencia: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de referência deve estar no formato AAAA-MM-DD.')
      .optional(),
    saldo_inicial: saldoInicialSchema.optional().default(0),
  })
  .strict();

const fecharCaixaSchema = z
  .object({
    saldo_final: saldoInicialSchema,
    observacao: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const reabrirCaixaSchema = z
  .object({
    motivo: z.string().trim().min(3, 'Informe o motivo da reabertura.').max(500),
  })
  .strict();

function exigirSessao(req, res, next) {
  const usuarioId = String(req.usuario?.id || '').trim();
  if (!usuarioId || !UUID_REGEX.test(usuarioId)) {
    return res.status(401).json({
      error: 'Sessão inválida ou não autenticada.',
      mensagem: 'Sessão inválida ou não autenticada.',
    });
  }
  return next();
}

function validarIdParam(req, _res, next) {
  try {
    req.params.id = uuidSchema.parse(req.params.id);
    return next();
  } catch (err) {
    return next(err);
  }
}

function validarBody(schema) {
  return (req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({
        error: 'Corpo da requisição inválido ou vazio.',
        mensagem: 'Envie um objeto JSON válido no corpo da requisição.',
      });
    }
    try {
      req.body = schema.parse(req.body);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

router.use(exigirSessao);

router.get('/atual', getCaixaAtual);
router.get('/historico', getHistoricoCaixas);
router.get('/reaberturas', getHistoricoReaberturas);
router.get('/:id', validarIdParam, getDetalheCaixa);

router.post('/abrir', validarBody(abrirCaixaSchema), postAbrirCaixa);
router.post('/:id/fechar', validarIdParam, validarBody(fecharCaixaSchema), postFecharCaixa);
router.post('/:id/reabrir', validarIdParam, validarBody(reabrirCaixaSchema), postReabrirCaixa);

export default router;