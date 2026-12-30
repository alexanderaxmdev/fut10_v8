import { z } from 'zod';
import {
  verificarPermissaoUsuario,
  buscarCaixaAtual,
  buscarCaixaPorId,
  calcularResumoFinanceiroCaixa,
  listarHistoricoCaixas,
  abrirCaixa,
  fecharCaixa,
  reabrirCaixa,
  listarHistoricoReaberturas,
} from '../repositories/caixaRepository.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

function validarDataCalendario(dataStr) {
  if (!DATA_ISO_REGEX.test(dataStr)) return false;
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    dt.getUTCFullYear() === ano &&
    dt.getUTCMonth() === mes - 1 &&
    dt.getUTCDate() === dia
  );
}

const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, 'ID de caixa inválido.');

const dataReferenciaSchema = z
  .string()
  .trim()
  .refine(validarDataCalendario, 'Data de referência inválida (use AAAA-MM-DD).');

const valorMonetarioSchema = z.coerce
  .number()
  .finite('Valor monetário inválido.')
  .min(0, 'Valor não pode ser negativo.');

const abrirCaixaSchema = z
  .object({
    data_referencia: dataReferenciaSchema.optional(),
    saldo_inicial: valorMonetarioSchema.optional().default(0),
  })
  .strict();

const fecharCaixaSchema = z
  .object({
    saldo_final: valorMonetarioSchema,
    observacao: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const reabrirCaixaSchema = z
  .object({
    motivo: z
      .string()
      .trim()
      .min(3, 'Informe o motivo da reabertura (mínimo 3 caracteres).')
      .max(500),
  })
  .strict();

function hojeIsoBrasil() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const ano = partes.find((p) => p.type === 'year')?.value;
  const mes = partes.find((p) => p.type === 'month')?.value;
  const dia = partes.find((p) => p.type === 'day')?.value;
  return `${ano}-${mes}-${dia}`;
}

async function exigirPermissaoNoBanco(usuarioId, codigo) {
  const id = exigirUsuarioId(usuarioId);
  const permitida = await verificarPermissaoUsuario(id, codigo);
  if (!permitida) {
    throw criarErroServico(403, `Sem permissão (${codigo}).`);
  }
  return id;
}

function normalizarResumo(resumo) {
  const saldoLiquido = Number(resumo?.saldo_liquido_movimentos ?? 0);
  return {
    ...(resumo || {}),
    saldo_liquido_movimentos: Number.isFinite(saldoLiquido) ? saldoLiquido : 0,
  };
}

export async function obterCaixaAtual() {
  const caixa = await buscarCaixaAtual();
  if (!caixa) return null;
  const resumo = normalizarResumo(await calcularResumoFinanceiroCaixa(caixa.id));
  const saldoInicial = Number(caixa.saldo_inicial || 0);
  const saldoEsperado = Number((saldoInicial + resumo.saldo_liquido_movimentos).toFixed(2));
  return {
    ...caixa,
    resumo,
    saldo_esperado: saldoEsperado,
  };
}

export async function obterDetalheCaixa(caixaId) {
  const id = uuidSchema.parse(caixaId);
  const caixa = await buscarCaixaPorId(id);
  if (!caixa) return null;
  const resumo = normalizarResumo(await calcularResumoFinanceiroCaixa(caixa.id));
  const saldoInicial = Number(caixa.saldo_inicial || 0);
  const saldoEsperado = Number((saldoInicial + resumo.saldo_liquido_movimentos).toFixed(2));
  const diferenca =
    caixa.saldo_final !== null && caixa.saldo_final !== undefined
      ? Number((Number(caixa.saldo_final) - saldoEsperado).toFixed(2))
      : null;
  return {
    ...caixa,
    resumo,
    saldo_esperado: saldoEsperado,
    diferenca,
  };
}

export async function obterHistoricoCaixas(limiteQuery) {
  if (limiteQuery === undefined || limiteQuery === null || String(limiteQuery).trim() === '') {
    return listarHistoricoCaixas(60);
  }
  const limite = Number(limiteQuery);
  if (!Number.isInteger(limite) || limite < 1) {
    throw criarErroServico(400, 'Parâmetro limite inválido.');
  }
  return listarHistoricoCaixas(Math.min(limite, 365));
}

export async function realizarAberturaCaixa(usuarioId, body) {
  const atorId = await exigirPermissaoNoBanco(usuarioId, 'CAIXA_ABRIR_FECHAR');
  const parsed = abrirCaixaSchema.parse(body || {});
  return abrirCaixa(atorId, {
    data_referencia: parsed.data_referencia || hojeIsoBrasil(),
    saldo_inicial: parsed.saldo_inicial,
  });
}

export async function realizarFechamentoCaixa(usuarioId, caixaId, body) {
  const atorId = await exigirPermissaoNoBanco(usuarioId, 'CAIXA_ABRIR_FECHAR');
  const id = uuidSchema.parse(caixaId);
  const parsed = fecharCaixaSchema.parse(body || {});
  return fecharCaixa(atorId, id, parsed);
}

export async function realizarReaberturaCaixa(usuarioId, caixaId, body) {
  const atorId = await exigirPermissaoNoBanco(usuarioId, 'CAIXA_REABRIR');
  const id = uuidSchema.parse(caixaId);
  const parsed = reabrirCaixaSchema.parse(body || {});
  return reabrirCaixa(atorId, id, parsed.motivo);
}

export async function obterHistoricoReaberturas(limiteQuery) {
  if (limiteQuery === undefined || limiteQuery === null || String(limiteQuery).trim() === '') {
    return listarHistoricoReaberturas(100);
  }
  const limite = Number(limiteQuery);
  if (!Number.isInteger(limite) || limite < 1) {
    throw criarErroServico(400, 'Parâmetro limite inválido.');
  }
  return listarHistoricoReaberturas(Math.min(limite, 365));
}