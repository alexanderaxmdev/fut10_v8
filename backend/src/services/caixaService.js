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

const uuidSchema = z.string().uuid('ID de caixa inválido.');

const abrirCaixaSchema = z.object({
  data_referencia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de referência deve estar no formato YYYY-MM-DD.')
    .optional(),
  saldo_inicial: z.coerce.number().min(0, 'Saldo inicial não pode ser negativo.').default(0),
});

const fecharCaixaSchema = z.object({
  saldo_final: z.coerce.number().min(0, 'Saldo final não pode ser negativo.'),
});

const reabrirCaixaSchema = z.object({
  motivo: z.string().trim().min(3, 'Informe o motivo da reabertura (mínimo 3 caracteres).').max(500),
});

function hojeIso() {
  return new Date().toISOString().slice(0, 10);
}

async function exigirPermissaoNoBanco(usuarioId, codigo) {
  const permitida = await verificarPermissaoUsuario(usuarioId, codigo);
  if (!permitida) {
    const err = new Error(`Sem permissão (${codigo}).`);
    err.statusCode = 403;
    throw err;
  }
}

export async function obterCaixaAtual() {
  const caixa = await buscarCaixaAtual();
  if (!caixa) return null;
  const resumo = await calcularResumoFinanceiroCaixa(caixa.id);
  const saldoEsperado = Number((Number(caixa.saldo_inicial || 0) + resumo.saldo_liquido_movimentos).toFixed(2));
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
  const resumo = await calcularResumoFinanceiroCaixa(caixa.id);
  const saldoEsperado = Number((Number(caixa.saldo_inicial || 0) + resumo.saldo_liquido_movimentos).toFixed(2));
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
  const limite = Number(limiteQuery);
  const seguro = Number.isFinite(limite) && limite > 0 ? Math.min(limite, 365) : 60;
  return listarHistoricoCaixas(seguro);
}

export async function realizarAberturaCaixa(usuarioId, body) {
  await exigirPermissaoNoBanco(usuarioId, 'CAIXA_ABRIR_FECHAR');
  const parsed = abrirCaixaSchema.parse(body || {});
  return abrirCaixa(usuarioId, {
    data_referencia: parsed.data_referencia || hojeIso(),
    saldo_inicial: parsed.saldo_inicial,
  });
}

export async function realizarFechamentoCaixa(usuarioId, caixaId, body) {
  await exigirPermissaoNoBanco(usuarioId, 'CAIXA_ABRIR_FECHAR');
  const id = uuidSchema.parse(caixaId);
  const parsed = fecharCaixaSchema.parse(body || {});
  return fecharCaixa(usuarioId, id, parsed);
}

export async function realizarReaberturaCaixa(usuarioId, caixaId, body) {
  await exigirPermissaoNoBanco(usuarioId, 'CAIXA_REABRIR');
  const id = uuidSchema.parse(caixaId);
  const parsed = reabrirCaixaSchema.parse(body || {});
  return reabrirCaixa(usuarioId, id, parsed.motivo);
}

export async function obterHistoricoReaberturas(limiteQuery) {
  const limite = Number(limiteQuery);
  const seguro = Number.isFinite(limite) && limite > 0 ? Math.min(limite, 365) : 100;
  return listarHistoricoReaberturas(seguro);
}