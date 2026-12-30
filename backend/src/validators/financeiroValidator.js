import { z } from 'zod';

const uuid = z.string().trim().uuid('UUID inválido.');

const competenciaMesRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
const dataIsoRegex = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function dataCalendarioValida(valor) {
  const m = dataIsoRegex.exec(valor);
  if (!m) return false;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

const dataIsoSchema = z
  .string()
  .trim()
  .refine(dataCalendarioValida, 'Data inválida. Use AAAA-MM-DD.');

const dataPagamentoSchema = z
  .string()
  .trim()
  .min(10, 'Data de pagamento inválida.')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Data/hora de pagamento inválida.');

function moedaSchema({ min = 0, max = 9999999999.99, obrigatorioPositivo = false } = {}) {
  return z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return val;
      if (typeof val === 'number') return val;
      if (typeof val === 'string') {
        const limpo = val.trim().replace(',', '.');
        if (!/^[+-]?\d+(\.\d+)?$/.test(limpo)) return Number.NaN;
        return Number(limpo);
      }
      return Number.NaN;
    },
    z
      .number({ invalid_type_error: 'Valor numérico inválido.' })
      .finite('Valor numérico inválido.')
      .min(min, `Valor deve ser maior ou igual a ${min}.`)
      .max(max, `Valor excede o limite permitido.`)
      .refine((n) => (!obrigatorioPositivo ? true : n > 0), 'Valor deve ser maior que zero.')
      .refine((n) => Math.round(n * 100) / 100 === n, 'Use no máximo 2 casas decimais.')
  );
}

export const filtroMensalidadesSchema = z
  .object({
    competencia: z
      .string()
      .trim()
      .regex(competenciaMesRegex, 'Competência inválida. Use AAAA-MM.')
      .optional(),
    status: z
      .enum(['ABERTA', 'PARCIALMENTE_PAGA', 'ATRASADA', 'PAGA', 'CANCELADA'])
      .optional(),
    busca: z.string().trim().max(200, 'Busca muito longa.').optional(),
  })
  .strict();

export const gerarCompetenciaSchema = z
  .object({
    competencia: dataIsoSchema,
    data_referencia: dataIsoSchema.optional(),
  })
  .strict();

export const valorManualSchema = z
  .object({
    mensalidade_id: uuid,
    valor: moedaSchema({ min: 0 }),
    motivo: z
      .string()
      .trim()
      .min(3, 'Informe o motivo do ajuste.')
      .max(500, 'Motivo muito longo.'),
  })
  .strict();

export const criarPagamentoSchema = z
  .object({
    caixa_id: uuid,
    mensalidade_id: uuid.nullable().optional(),
    responsavel_id: uuid.nullable().optional(),
    valor: moedaSchema({ min: 0.01, obrigatorioPositivo: true }),
    forma_pagamento: z.enum(['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO']),
    data_pagamento: dataPagamentoSchema.optional(),
    observacao: z.string().trim().max(500, 'Observação muito longa.').nullable().optional(),
  })
  .strict();

export const alocarPagamentoSchema = z
  .object({
    pagamento_id: uuid,
    mensalidade_id: uuid,
    valor_alocado: moedaSchema({ min: 0.01, obrigatorioPositivo: true }),
  })
  .strict();

export const criarEstornoSchema = z
  .object({
    pagamento_id: uuid,
    valor: moedaSchema({ min: 0.01, obrigatorioPositivo: true }),
    motivo: z
      .string()
      .trim()
      .min(3, 'Motivo do estorno é obrigatório.')
      .max(500, 'Motivo muito longo.'),
  })
  .strict();

export const criarDescontoSchema = z
  .object({
    aluno_id: uuid,
    tipo: z.enum(['PERCENTUAL', 'FIXO']),
    percentual: moedaSchema({ min: 0, max: 100 }).nullable().optional(),
    valor_fixo: moedaSchema({ min: 0, max: 99999999.99 }).nullable().optional(),
    data_inicio: dataIsoSchema,
    data_fim: dataIsoSchema.nullable().optional(),
    motivo: z.string().trim().max(500, 'Motivo muito longo.').nullable().optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.tipo === 'PERCENTUAL' && (d.percentual == null || d.valor_fixo != null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['percentual'],
        message: 'Desconto PERCENTUAL exige percentual e sem valor_fixo.',
      });
    }
    if (d.tipo === 'FIXO' && (d.valor_fixo == null || d.percentual != null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['valor_fixo'],
        message: 'Desconto FIXO exige valor_fixo e sem percentual.',
      });
    }
    if (d.data_fim && d.data_fim < d.data_inicio) {
      ctx.addIssue({
        code: 'custom',
        path: ['data_fim'],
        message: 'Data final não pode ser anterior à data inicial.',
      });
    }
  });

export const salvarPlanoSchema = z
  .object({
    id: uuid.optional(),
    nome: z.string().trim().min(2, 'Nome muito curto.').max(100, 'Nome muito longo.'),
    sessoes_semana: z.coerce
      .number()
      .int('Sessões por semana deve ser inteiro.')
      .min(1, 'Mínimo de 1 sessão por semana.')
      .max(7, 'Máximo de 7 sessões por semana.'),
    valor_dia_10: moedaSchema({ min: 0, max: 99999999.99 }),
    valor_dia_20: moedaSchema({ min: 0, max: 99999999.99 }),
    valor_dia_21: moedaSchema({ min: 0, max: 99999999.99 }),
    ativo: z.boolean().default(true),
  })
  .strict();