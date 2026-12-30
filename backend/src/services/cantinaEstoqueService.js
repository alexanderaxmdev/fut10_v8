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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, 'ID inválido (UUID esperado).');

function criarErroServico(statusCode, mensagem) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function exigirUsuarioId(usuarioId) {
  const id = String(usuarioId || '').trim();
  if (!UUID_REGEX.test(id)) {
    throw criarErroServico(401, 'Sessão inválida ou não autenticada.');
  }
  return id;
}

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

function temPermissao(usuario, codigo) {
  const perfil = String(usuario?.perfil || '').toUpperCase();
  const permissoes = Array.isArray(usuario?.permissoes) ? usuario.permissoes : [];
  return perfil === 'ADMIN' || permissoes.includes(codigo);
}

export async function obterProdutos() {
  return listarProdutos();
}

export async function cadastrarProduto(usuarioId, body) {
  const idUsuario = exigirUsuarioId(usuarioId);
  const parsed = produtoCreateSchema.parse(body);
  return criarProduto(idUsuario, parsed);
}

export async function editarProduto(usuarioId, id, body) {
  const idUsuario = exigirUsuarioId(usuarioId);
  const produtoId = uuidSchema.parse(id);
  const parsed = produtoUpdateSchema.parse(body);
  return atualizarProduto(idUsuario, produtoId, parsed);
}

export async function obterMovimentosEstoque() {
  return listarMovimentosEstoque();
}

export async function criarMovimentoEstoque(usuarioId, body) {
  const idUsuario = exigirUsuarioId(usuarioId);
  const parsed = movimentoEstoqueSchema.parse(body);
  return registrarMovimentoEstoque(idUsuario, parsed);
}

export async function obterVendas() {
  return listarVendas();
}

export async function realizarVenda(usuario, usuarioId, body) {
  const idUsuario = exigirUsuarioId(usuarioId);
  const parsed = vendaCreateSchema.parse(body);
  const isFiado = parsed.forma_pagamento === 'FIADO' || parsed.fiado_autorizado;

  if (isFiado && !temPermissao(usuario, 'FIADO_LIBERAR')) {
    throw criarErroServico(403, 'Você não tem permissão para liberar venda fiado.');
  }

  if (parsed.exceder_limite_autorizado && !temPermissao(usuario, 'FIADO_LIMITE_ALTERAR')) {
    throw criarErroServico(
      403,
      'Você não tem permissão para autorizar compra acima do limite de fiado.'
    );
  }

  return criarVendaCompleta(idUsuario, {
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
  const idUsuario = exigirUsuarioId(usuarioId);
  const parsed = estornoVendaSchema.parse(body);
  return registrarEstornoVenda(idUsuario, parsed);
}

export async function obterCreditos() {
  return listarCreditos();
}

export async function atualizarCredito(usuarioId, body) {
  const idUsuario = exigirUsuarioId(usuarioId);
  const parsed = creditoSchema.parse(body);
  return salvarCreditoCliente(idUsuario, parsed);
}