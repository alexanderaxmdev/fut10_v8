import { Router } from 'express';
import { z } from 'zod';
import {
  listarProdutos,
  criarProduto,
  atualizarProduto,
  listarMovimentosEstoque,
  registrarMovimentoEstoque,
  listarVendas,
  criarVendaCompleta,
  listarFiadosAtrasados,
  registrarEstornoVenda,
  listarCreditos,
  salvarCreditoCliente,
} from '../repositories/cantinaEstoqueRepository.js';

const router = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, 'ID inválido (UUID esperado).');

const produtoCreateSchema = z
  .object({
    nome: z.string().trim().min(1, 'Nome do produto é obrigatório.').max(150),
    tipo: z.string().trim().max(50).nullable().optional(),
    preco_atual: z.coerce.number().finite().min(0, 'Preço não pode ser negativo.'),
    estoque_atual: z.coerce.number().int().min(0).optional().default(0),
    estoque_minimo: z.coerce.number().int().min(0).optional().default(0),
    ativo: z.boolean().optional().default(true),
  })
  .strict();

const produtoUpdateSchema = produtoCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

const movimentoEstoqueSchema = z
  .object({
    produto_id: uuidSchema,
    tipo: z.enum(['ENTRADA', 'SAIDA', 'AJUSTE', 'PERDA', 'DEVOLUCAO']),
    quantidade: z.coerce
      .number()
      .int()
      .refine((v) => v !== 0, 'Quantidade não pode ser zero.'),
    venda_id: uuidSchema.nullable().optional(),
    observacao: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .superRefine((dados, ctx) => {
    if (['ENTRADA', 'DEVOLUCAO'].includes(dados.tipo) && dados.quantidade <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantidade'],
        message: 'Entradas e devoluções devem ter quantidade positiva.',
      });
    }
    if (['SAIDA', 'PERDA'].includes(dados.tipo) && dados.quantidade >= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantidade'],
        message: 'Saídas e perdas devem ter quantidade negativa.',
      });
    }
  });

const vendaCreateSchema = z
  .object({
    aluno_id: uuidSchema.nullable().optional(),
    responsavel_id: uuidSchema.nullable().optional(),
    forma_pagamento: z.enum(['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'FIADO']),
    total_parcelas: z.coerce.number().int().min(1).max(6).optional().default(1),
    fiado_autorizado: z.boolean().optional().default(false),
    exceder_limite_autorizado: z.boolean().optional().default(false),
    motivo_fiado: z.string().trim().max(500).nullable().optional(),
    itens: z
      .array(
        z
          .object({
            produto_id: uuidSchema,
            quantidade: z.coerce.number().int().min(1, 'Quantidade deve ser maior que zero.'),
          })
          .strict()
      )
      .min(1, 'Informe ao menos um item na venda.'),
  })
  .strict()
  .superRefine((dados, ctx) => {
    const isFiado = dados.forma_pagamento === 'FIADO' || dados.fiado_autorizado;
    if (isFiado && !dados.aluno_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['aluno_id'],
        message: 'Fiado deve estar vinculado a um aluno matriculado.',
      });
    }
    if (isFiado && (!dados.motivo_fiado || dados.motivo_fiado.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['motivo_fiado'],
        message: 'Informe o motivo do fiado.',
      });
    }
    if (dados.forma_pagamento !== 'CREDITO' && dados.total_parcelas > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['total_parcelas'],
        message: 'Parcelamento só é permitido para pagamento em CREDITO.',
      });
    }
  });

const estornoVendaSchema = z
  .object({
    pagamento_venda_id: uuidSchema,
    valor: z.coerce.number().finite().positive('Valor do estorno deve ser maior que zero.'),
    motivo: z.string().trim().min(1, 'Motivo do estorno é obrigatório.').max(500),
  })
  .strict();

const creditoSchema = z
  .object({
    aluno_id: uuidSchema,
    responsavel_id: uuidSchema.nullable().optional(),
    limite: z.coerce.number().finite().min(0, 'Limite não pode ser negativo.'),
    bloqueado: z.boolean().optional().default(false),
    motivo_bloqueio: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .superRefine((dados, ctx) => {
    if (dados.bloqueado && (!dados.motivo_bloqueio || dados.motivo_bloqueio.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['motivo_bloqueio'],
        message: 'Informe o motivo do bloqueio de crédito.',
      });
    }
  });

function validarBodyObjeto(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({
      error: 'Corpo da requisição inválido ou vazio.',
      mensagem: 'Envie um objeto JSON válido no corpo da requisição.',
    });
  }
  return next();
}

function exigirUsuarioAutenticado(req, res, next) {
  const usuarioId = String(req.usuario?.id || '').trim();
  const perfil = String(req.usuario?.perfil || '').trim();

  if (!usuarioId || !UUID_REGEX.test(usuarioId) || !perfil) {
    return res.status(401).json({
      error: 'Sessão inválida ou não autenticada.',
      mensagem: 'Sessão inválida ou não autenticada.',
    });
  }

  req.usuarioId = usuarioId;
  return next();
}

function exigirPermissao(...codigosPermitidos) {
  return (req, res, next) => {
    const perfil = String(req.usuario?.perfil || '').toUpperCase();
    const permissoes = Array.isArray(req.usuario?.permissoes) ? req.usuario.permissoes : [];

    if (perfil === 'ADMIN' || codigosPermitidos.some((cod) => permissoes.includes(cod))) {
      return next();
    }

    return res.status(403).json({
      error: `Sem permissão (${codigosPermitidos.join(' ou ')}).`,
      mensagem: 'Você não tem permissão para executar esta ação.',
    });
  };
}

router.use(exigirUsuarioAutenticado);

/* Produtos */
router.get('/produtos', async (_req, res, next) => {
  try {
    const dados = await listarProdutos();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/produtos',
  exigirPermissao('PRECO_ALTERAR'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const parsed = produtoCreateSchema.parse(req.body);
      const criado = await criarProduto(req.usuarioId, parsed);
      return res.status(201).json(criado);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/produtos/:id',
  exigirPermissao('PRECO_ALTERAR'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const id = uuidSchema.parse(req.params.id);
      const parsed = produtoUpdateSchema.parse(req.body);
      const atualizado = await atualizarProduto(req.usuarioId, id, parsed);
      if (!atualizado) {
        return res.status(404).json({
          error: 'Produto não encontrado.',
          mensagem: 'Produto não encontrado.',
        });
      }
      return res.json(atualizado);
    } catch (err) {
      return next(err);
    }
  }
);

/* Estoque */
router.get('/estoque/movimentos', async (_req, res, next) => {
  try {
    const dados = await listarMovimentosEstoque();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/estoque/movimentos',
  exigirPermissao('PRECO_ALTERAR', 'CANTINA_VENDER'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const parsed = movimentoEstoqueSchema.parse(req.body);
      const criado = await registrarMovimentoEstoque(req.usuarioId, parsed);
      return res.status(201).json(criado);
    } catch (err) {
      return next(err);
    }
  }
);

/* Vendas e Fiado */
router.get('/vendas', async (_req, res, next) => {
  try {
    const dados = await listarVendas();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/vendas',
  exigirPermissao('CANTINA_VENDER'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const parsed = vendaCreateSchema.parse(req.body);
      const isFiado = parsed.forma_pagamento === 'FIADO' || parsed.fiado_autorizado;
      const perfil = String(req.usuario?.perfil || '').toUpperCase();
      const permissoes = Array.isArray(req.usuario?.permissoes) ? req.usuario.permissoes : [];

      if (isFiado && perfil !== 'ADMIN' && !permissoes.includes('FIADO_LIBERAR')) {
        return res.status(403).json({
          error: 'Sem permissão (FIADO_LIBERAR).',
          mensagem: 'Você não tem permissão para liberar venda fiado.',
        });
      }

      if (
        parsed.exceder_limite_autorizado &&
        perfil !== 'ADMIN' &&
        !permissoes.includes('FIADO_LIMITE_ALTERAR')
      ) {
        return res.status(403).json({
          error: 'Sem permissão (FIADO_LIMITE_ALTERAR).',
          mensagem: 'Você não tem permissão para autorizar compra acima do limite de fiado.',
        });
      }

      const venda = await criarVendaCompleta(req.usuarioId, {
        aluno_id: parsed.aluno_id ?? null,
        responsavel_id: parsed.responsavel_id ?? null,
        fiado_autorizado: isFiado,
        exceder_limite_autorizado: parsed.exceder_limite_autorizado,
        motivo_fiado: parsed.motivo_fiado ?? null,
        itens: parsed.itens,
        pagamento: isFiado
          ? null
          : {
              forma_pagamento: parsed.forma_pagamento,
              total_parcelas: parsed.total_parcelas,
            },
      });

      return res.status(201).json(venda);
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/fiados-atrasados', async (_req, res, next) => {
  try {
    const dados = await listarFiadosAtrasados();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/vendas/estornos',
  exigirPermissao('ESTORNO_AUTORIZAR'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const parsed = estornoVendaSchema.parse(req.body);
      const estorno = await registrarEstornoVenda(req.usuarioId, parsed);
      return res.status(201).json(estorno);
    } catch (err) {
      return next(err);
    }
  }
);

/* Crédito (Fiado) */
router.get('/creditos', async (_req, res, next) => {
  try {
    const dados = await listarCreditos();
    return res.json(dados);
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/creditos',
  exigirPermissao('FIADO_LIMITE_ALTERAR'),
  validarBodyObjeto,
  async (req, res, next) => {
    try {
      const parsed = creditoSchema.parse(req.body);
      const credito = await salvarCreditoCliente(req.usuarioId, parsed);
      return res.json(credito);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;