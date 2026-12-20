import { withAuditContext } from '../config/db.js';

export default function criarFinanceiroService(repository) {
  return {
    async obterResumo() {
      const { kpis, inadimplentes } = await repository.obterResumo();
      return {
        recebidoMes: Number(kpis.recebido_mes),
        aberto: Number(kpis.aberto),
        atrasado: Number(kpis.atrasado),
        estornosMes: Number(kpis.estornos_mes),
        inadimplentes,
      };
    },
    listarMensalidades: (filtros) => repository.listarMensalidades(filtros),
    gerarMensalidades: (usuarioId, payload) =>
      withAuditContext(usuarioId, async (client) => ({ inseridas: await repository.gerarMensalidades(client, payload) })),
    recalcularStatus: (usuarioId) =>
      withAuditContext(usuarioId, async (client) => ({ recalculadas: await repository.recalcularStatus(client) })),
    definirValorManual: (usuarioId, payload) =>
      withAuditContext(usuarioId, async (client) => {
        await repository.definirValorManual(client, usuarioId, payload);
        return { ok: true };
      }),
    listarPagamentos: () => repository.listarPagamentos(),
    criarPagamento: (usuarioId, payload) =>
      withAuditContext(usuarioId, (client) => repository.criarPagamento(client, usuarioId, payload)),
    alocarPagamento: (usuarioId, payload) =>
      withAuditContext(usuarioId, (client) => repository.alocarPagamento(client, payload)),
    listarEstornos: () => repository.listarEstornos(),
    criarEstorno: (usuarioId, payload) =>
      withAuditContext(usuarioId, (client) => repository.criarEstorno(client, usuarioId, payload)),
    listarDescontos: () => repository.listarDescontos(),
    criarDesconto: (usuarioId, payload) =>
      withAuditContext(usuarioId, (client) => repository.criarDesconto(client, usuarioId, payload)),
    listarPlanos: () => repository.listarPlanos(),
    salvarPlano: (usuarioId, payload) =>
      withAuditContext(usuarioId, (client) => repository.salvarPlano(client, payload)),
  };
}