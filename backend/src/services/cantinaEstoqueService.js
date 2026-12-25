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

function temPermissao(usuario, codigo) {
  const perfil = usuario?.perfil;
  const permissoes = usuario?.permissoes || [];
  return perfil === 'ADMIN' || (Array.isArray(permissoes) && permissoes.includes(codigo));
}

export async function obterProdutos() {
  return listarProdutos();
}

export async function cadastrarProduto(usuarioId, body) {
  const parsed = produtoCreateSchema.parse(body);
  return criarProduto(usuarioId, parsed);
}

export async function editarProduto(usuarioId, id, body) {
  const produtoId = uuidSchema.parse(id);
  const parsed = produtoUpdateSchema.parse(body);
  return atualizarProduto(usuarioId, produtoId, parsed);
}

export async function obterMovimentosEstoque() {
  return listarMovimentosEstoque();
}

export async function criarMovimentoEstoque(usuarioId, body) {
  const parsed = movimentoEstoqueSchema.parse(body);
  return registrarMovimentoEstoque(usuarioId, parsed);
}

export async function obterVendas() {
  return listarVendas();
}

export async function realizarVenda(usuario, usuarioId, body) {
  const parsed = vendaCreateSchema.parse(body);
  const isFiado = parsed.forma_pagamento === 'FIADO' || parsed.fiado_autorizado;

  if (isFiado && !temPermissao(usuario, 'FIADO_LIBERAR')) {
    const err = new Error('Você não tem permissão para liberar venda fiado.');
    err.statusCode = 403;
    throw err;
  }

  return criarVendaCompleta(usuarioId, {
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
}

export async function obterFiadosAtrasados() {
  return listarFiadosAtrasados();
}

export async function estornarVenda(usuarioId, body) {
  const parsed = estornoVendaSchema.parse(body);
  return registrarEstornoVenda(usuarioId, parsed);
}

export async function obterCreditos() {
  return listarCreditos();
}

export async function atualizarCredito(usuarioId, body) {
  const parsed = creditoSchema.parse(body);
  return salvarCreditoCliente(usuarioId, parsed);
}