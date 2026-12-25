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
    withAuditContext(usuarioId, async (client) => {
      if (payload.mensalidade_id) {
        const men = await repository.buscarMensalidadePorId(client, payload.mensalidade_id);
        if (!men) {
          const err = new Error('Mensalidade n?o encontrada.');
          err.statusCode = 404;
          throw err;
        }
      }
      return repository.criarPagamento(client, usuarioId, payload);
    }),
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
      withAuditContext(usuarioId, async (client) => {
        const existente = await repository.buscarPlanoPorNome(client, payload.nome, payload.id ?? null);
        if (existente) {
          const err = new Error('Já existe um plano com este nome.');
          err.statusCode = 409;
          throw err;
        }
        return repository.salvarPlano(client, payload);
      }),
  };
}