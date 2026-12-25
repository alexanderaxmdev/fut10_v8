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

const uuidSchema = z.string().uuid('ID inválido.');

const produtoCreateSchema = z.object({
  nome: z.string().trim().min(1, 'Nome do produto é obrigatório.').max(150),
  tipo: z.string().trim().max(50).nullable().optional(),
  preco_atual: z.coerce.number().min(0, 'Preço não pode ser negativo.'),
  estoque_atual: z.coerce.number().int().min(0).optional().default(0),
  estoque_minimo: z.coerce.number().int().min(0).optional().default(0),
  ativo: z.boolean().optional().default(true),
});

const produtoUpdateSchema = produtoCreateSchema.partial();

const movimentoEstoqueSchema = z.object({
  produto_id: uuidSchema,
  tipo: z.enum(['ENTRADA', 'SAIDA', 'AJUSTE', 'PERDA', 'DEVOLUCAO']),
  quantidade: z.coerce
    .number()
    .int()
    .refine((v) => v !== 0, 'Quantidade não pode ser zero.'),
  venda_id: uuidSchema.nullable().optional(),
  observacao: z.string().trim().max(500).nullable().optional(),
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
        z.object({
          produto_id: uuidSchema,
          quantidade: z.coerce.number().int().min(1, 'Quantidade deve ser maior que zero.'),
        })
      )
      .min(1, 'Informe ao menos um item na venda.'),
  })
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
  });

const estornoVendaSchema = z.object({
  pagamento_venda_id: uuidSchema,
  valor: z.coerce.number().positive('Valor do estorno deve ser maior que zero.'),
  motivo: z.string().trim().min(1, 'Motivo do estorno é obrigatório.'),
});

const creditoSchema = z
  .object({
    aluno_id: uuidSchema,
    responsavel_id: uuidSchema.nullable().optional(),
    limite: z.coerce.number().min(0, 'Limite não pode ser negativo.'),
    bloqueado: z.boolean().optional().default(false),
    motivo_bloqueio: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.bloqueado && (!dados.motivo_bloqueio || dados.motivo_bloqueio.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['motivo_bloqueio'],
        message: 'Informe o motivo do bloqueio de crédito.',
      });
    }
  });

function extrairUsuarioId(req) {
  return (
    req.usuario?.id ||
    req.user?.id ||
    req.auth?.usuarioId ||
    req.headers['x-usuario-id'] ||
    null
  );
}

function exigirUsuario(req, res, next) {
  const usuarioId = extrairUsuarioId(req);
  if (!usuarioId) {
    return res.status(401).json({
      error: 'Sessão inválida ou não autenticada.',
      mensagem: 'Sessão inválida ou não autenticada.',
    });
  }
  req.usuarioId = usuarioId;
  return next();
}

function exigirPermissao(codigo) {
  return (req, res, next) => {
    const perfil = req.usuario?.perfil || req.user?.perfil;
    const permissoes =
      req.usuario?.permissoes ||
      req.user?.permissoes ||
      [];

    if (perfil === 'ADMIN' || (Array.isArray(permissoes) && permissoes.includes(codigo))) {
      return next();
    }

    return res.status(403).json({
      error: `Sem permissão (${codigo}).`,
      mensagem: `Você não tem permissão para executar esta ação (${codigo}).`,
    });
  };
}

router.use(exigirUsuario);

/* Produtos */
router.get('/produtos', async (req, res, next) => {
  try {
    const dados = await listarProdutos();
    res.json(dados);
  } catch (err) {
    next(err);
  }
});

router.post('/produtos', exigirPermissao('PRECO_ALTERAR'), async (req, res, next) => {
  try {
    const parsed = produtoCreateSchema.parse(req.body);
    const criado = await criarProduto(req.usuarioId, parsed);
    res.status(201).json(criado);
  } catch (err) {
    next(err);
  }
});

router.put('/produtos/:id', exigirPermissao('PRECO_ALTERAR'), async (req, res, next) => {
  try {
    const id = uuidSchema.parse(req.params.id);
    const parsed = produtoUpdateSchema.parse(req.body);
    const atualizado = await atualizarProduto(req.usuarioId, id, parsed);
    if (!atualizado) {
      return res.status(404).json({ error: 'Produto não encontrado.', mensagem: 'Produto não encontrado.' });
    }
    res.json(atualizado);
  } catch (err) {
    next(err);
  }
});

/* Estoque */
router.get('/estoque/movimentos', async (req, res, next) => {
  try {
    const dados = await listarMovimentosEstoque();
    res.json(dados);
  } catch (err) {
    next(err);
  }
});

router.post('/estoque/movimentos', exigirPermissao('PRECO_ALTERAR'), async (req, res, next) => {
  try {
    const parsed = movimentoEstoqueSchema.parse(req.body);
    const criado = await registrarMovimentoEstoque(req.usuarioId, parsed);
    res.status(201).json(criado);
  } catch (err) {
    next(err);
  }
});

/* Vendas e Fiado */
router.get('/vendas', async (req, res, next) => {
  try {
    const dados = await listarVendas();
    res.json(dados);
  } catch (err) {
    next(err);
  }
});

router.post('/vendas', exigirPermissao('CANTINA_VENDER'), async (req, res, next) => {
  try {
    const parsed = vendaCreateSchema.parse(req.body);
    const isFiado = parsed.forma_pagamento === 'FIADO' || parsed.fiado_autorizado;

    if (isFiado) {
      const perfil = req.usuario?.perfil || req.user?.perfil;
      const permissoes = req.usuario?.permissoes || req.user?.permissoes || [];
      const podeFiado = perfil === 'ADMIN' || permissoes.includes('FIADO_LIBERAR');
      if (!podeFiado) {
        return res.status(403).json({
          error: 'Sem permissão (FIADO_LIBERAR).',
          mensagem: 'Você não tem permissão para liberar venda fiado.',
        });
      }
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

    res.status(201).json(venda);
  } catch (err) {
    next(err);
  }
});

router.get('/fiados-atrasados', async (req, res, next) => {
  try {
    const dados = await listarFiadosAtrasados();
    res.json(dados);
  } catch (err) {
    next(err);
  }
});

router.post('/vendas/estornos', exigirPermissao('ESTORNO_AUTORIZAR'), async (req, res, next) => {
  try {
    const parsed = estornoVendaSchema.parse(req.body);
    const estorno = await registrarEstornoVenda(req.usuarioId, parsed);
    res.status(201).json(estorno);
  } catch (err) {
    next(err);
  }
});

/* Crédito (Fiado) */
router.get('/creditos', async (req, res, next) => {
  try {
    const dados = await listarCreditos();
    res.json(dados);
  } catch (err) {
    next(err);
  }
});

router.put('/creditos', exigirPermissao('FIADO_LIMITE_ALTERAR'), async (req, res, next) => {
  try {
    const parsed = creditoSchema.parse(req.body);
    const credito = await salvarCreditoCliente(req.usuarioId, parsed);
    res.json(credito);
  } catch (err) {
    next(err);
  }
});

export default router;