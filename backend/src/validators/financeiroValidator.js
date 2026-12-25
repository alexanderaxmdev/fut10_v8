import { z } from 'zod';

const uuid = z.string().uuid('UUID inválido.');

export const filtroMensalidadesSchema = z.object({
  competencia: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  status: z.enum(['ABERTA', 'PARCIALMENTE_PAGA', 'ATRASADA', 'PAGA', 'CANCELADA']).optional(),
  busca: z.string().trim().max(200).optional(),
});

export const gerarCompetenciaSchema = z.object({
  competencia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-01.'),
  data_referencia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const valorManualSchema = z.object({
  mensalidade_id: uuid,
  valor: z.coerce.number().min(0),
  motivo: z.string().trim().min(3, 'Informe o motivo do ajuste.'),
});

export const criarPagamentoSchema = z.object({
  caixa_id: uuid,
  mensalidade_id: uuid.nullable().optional(),
  responsavel_id: uuid.nullable().optional(),
  valor: z.coerce.number().positive(),
  forma_pagamento: z.enum(['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO']),
  data_pagamento: z.string().min(10).optional(),
  observacao: z.string().trim().max(500).nullable().optional(),
});

export const alocarPagamentoSchema = z.object({
  pagamento_id: uuid,
  mensalidade_id: uuid,
  valor_alocado: z.coerce.number().positive(),
});

export const criarEstornoSchema = z.object({
  pagamento_id: uuid,
  valor: z.coerce.number().positive(),
  motivo: z.string().trim().min(3, 'Motivo do estorno é obrigatório.'),
});

export const criarDescontoSchema = z
  .object({
    aluno_id: uuid,
    tipo: z.enum(['PERCENTUAL', 'FIXO']),
    percentual: z.coerce.number().min(0).max(100).nullable().optional(),
    valor_fixo: z.coerce.number().min(0).nullable().optional(),
    data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    data_fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    motivo: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === 'PERCENTUAL' && (d.percentual == null || d.valor_fixo != null)) {
      ctx.addIssue({ code: 'custom', message: 'Desconto PERCENTUAL exige percentual e sem valor_fixo.' });
    }
    if (d.tipo === 'FIXO' && (d.valor_fixo == null || d.percentual != null)) {
      ctx.addIssue({ code: 'custom', message: 'Desconto FIXO exige valor_fixo e sem percentual.' });
    }
  });

export const salvarPlanoSchema = z.object({
  id: uuid.optional(),
  nome: z.string().trim().min(2).max(100),
  sessoes_semana: z.coerce.number().int().min(1).max(7),
  valor_dia_10: z.coerce.number().min(0),
  valor_dia_20: z.coerce.number().min(0),
  valor_dia_21: z.coerce.number().min(0),
  ativo: z.boolean().default(true),
});