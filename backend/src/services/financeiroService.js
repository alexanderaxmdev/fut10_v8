import { withAuditContext } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function criarErroServico(status, mensagem) {
  const err = new Error(mensagem);
  err.status = status;
  err.statusCode = status;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function exigirUsuarioId(usuarioId) {
  const id = String(usuarioId || '').trim();
  if (!id || !UUID_REGEX.test(id)) {
    throw criarErroServico(401, 'Sessão inválida ou expirada.');
  }
  return id;
}

function exigirPayloadObjeto(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw criarErroServico(400, 'Dados da requisição inválidos.');
  }
  return payload;
}

function exigirNumeroPositivo(valor, campo) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) {
    throw criarErroServico(422, `O campo ${campo} deve ser maior que zero.`);
  }
  return num;
}

function numeroSeguro(valor) {
  const num = Number(valor);
  return Number.isFinite(num) ? num : 0;
}

export default function criarFinanceiroService(repository) {
  return {
    async obterResumo() {
      const { kpis = {}, inadimplentes = [] } = await repository.obterResumo();
      return {
        recebidoMes: numeroSeguro(kpis.recebido_mes),
        aberto: numeroSeguro(kpis.aberto),
        atrasado: numeroSeguro(kpis.atrasado),
        estornosMes: numeroSeguro(kpis.estornos_mes),
        inadimplentes,
      };
    },

    listarMensalidades: (filtros) => repository.listarMensalidades(filtros ?? {}),

    gerarMensalidades: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      return withAuditContext(uid, async (client) => ({
        inseridas: await repository.gerarMensalidades(client, dados),
      }));
    },

    recalcularStatus: (usuarioId) => {
      const uid = exigirUsuarioId(usuarioId);
      return withAuditContext(uid, async (client) => ({
        recalculadas: await repository.recalcularStatus(client),
      }));
    },

    definirValorManual: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      const valor = Number(dados.valor);
      if (!Number.isFinite(valor) || valor < 0) {
        throw criarErroServico(422, 'Valor manual deve ser maior ou igual a zero.');
      }
      if (!String(dados.motivo || '').trim()) {
        throw criarErroServico(422, 'Informe o motivo do ajuste manual.');
      }

      return withAuditContext(uid, async (client) => {
        await repository.definirValorManual(client, uid, {
          ...dados,
          valor,
          motivo: String(dados.motivo).trim(),
        });
        return { ok: true };
      });
    },

    listarPagamentos: () => repository.listarPagamentos(),

    criarPagamento: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      exigirNumeroPositivo(dados.valor, 'valor');

      return withAuditContext(uid, async (client) => {
        if (dados.mensalidade_id) {
          const men = await repository.buscarMensalidadePorId(client, dados.mensalidade_id);
          if (!men) {
            throw criarErroServico(404, 'Mensalidade não encontrada.');
          }
          if (men.status === 'CANCELADA') {
            throw criarErroServico(409, 'Não é possível registrar pagamento para mensalidade cancelada.');
          }
          if (men.status === 'PAGA') {
            throw criarErroServico(409, 'Esta mensalidade já está quitada.');
          }
        }
        return repository.criarPagamento(client, uid, dados);
      });
    },

    alocarPagamento: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      exigirNumeroPositivo(dados.valor_alocado ?? dados.valor, 'valor_alocado');
      return withAuditContext(uid, (client) => repository.alocarPagamento(client, dados));
    },

    listarEstornos: () => repository.listarEstornos(),

    criarEstorno: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      exigirNumeroPositivo(dados.valor, 'valor');
      if (!String(dados.motivo || '').trim()) {
        throw criarErroServico(422, 'Informe o motivo do estorno.');
      }
      return withAuditContext(uid, (client) =>
        repository.criarEstorno(client, uid, {
          ...dados,
          motivo: String(dados.motivo).trim(),
        })
      );
    },

    listarDescontos: () => repository.listarDescontos(),

    criarDesconto: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      return withAuditContext(uid, (client) => repository.criarDesconto(client, uid, dados));
    },

    listarPlanos: () => repository.listarPlanos(),

    salvarPlano: (usuarioId, payload) => {
      const uid = exigirUsuarioId(usuarioId);
      const dados = exigirPayloadObjeto(payload);
      const nome = String(dados.nome || '').trim();
      if (!nome) {
        throw criarErroServico(422, 'Informe o nome do plano.');
      }

      return withAuditContext(uid, async (client) => {
        const existente = await repository.buscarPlanoPorNome(client, nome, dados.id ?? null);
        if (existente) {
          throw criarErroServico(409, 'Já existe um plano com este nome.');
        }
        const salvo = await repository.salvarPlano(client, { ...dados, nome });
        return {
          ...salvo,
          atualizado: Boolean(dados.id),
        };
      });
    },
  };
}