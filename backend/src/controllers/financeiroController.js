import {
  alocarPagamentoSchema,
  criarDescontoSchema,
  criarEstornoSchema,
  criarPagamentoSchema,
  filtroMensalidadesSchema,
  gerarCompetenciaSchema,
  salvarPlanoSchema,
  valorManualSchema,
} from '../validators/financeiroValidator.js';

const uid = (req) => req.usuario?.id || req.user?.id || req.user?.sub;

export default function criarFinanceiroController(service) {
  return {
    resumo: async (req, res, next) => {
      try {
        res.json(await service.obterResumo());
      } catch (e) {
        next(e);
      }
    },
    listarMensalidades: async (req, res, next) => {
      try {
        res.json(await service.listarMensalidades(filtroMensalidadesSchema.parse(req.query)));
      } catch (e) {
        next(e);
      }
    },
    gerarMensalidades: async (req, res, next) => {
      try {
        res.status(201).json(await service.gerarMensalidades(uid(req), gerarCompetenciaSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    recalcularStatus: async (req, res, next) => {
      try {
        res.json(await service.recalcularStatus(uid(req)));
      } catch (e) {
        next(e);
      }
    },
    definirValorManual: async (req, res, next) => {
      try {
        res.json(await service.definirValorManual(uid(req), valorManualSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    listarPagamentos: async (req, res, next) => {
      try {
        res.json(await service.listarPagamentos());
      } catch (e) {
        next(e);
      }
    },
    criarPagamento: async (req, res, next) => {
      try {
        res.status(201).json(await service.criarPagamento(uid(req), criarPagamentoSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    alocarPagamento: async (req, res, next) => {
      try {
        res.status(201).json(await service.alocarPagamento(uid(req), alocarPagamentoSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    listarEstornos: async (req, res, next) => {
      try {
        res.json(await service.listarEstornos());
      } catch (e) {
        next(e);
      }
    },
    criarEstorno: async (req, res, next) => {
      try {
        res.status(201).json(await service.criarEstorno(uid(req), criarEstornoSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    listarDescontos: async (req, res, next) => {
      try {
        res.json(await service.listarDescontos());
      } catch (e) {
        next(e);
      }
    },
    criarDesconto: async (req, res, next) => {
      try {
        res.status(201).json(await service.criarDesconto(uid(req), criarDescontoSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
    listarPlanos: async (req, res, next) => {
      try {
        res.json(await service.listarPlanos());
      } catch (e) {
        next(e);
      }
    },
    salvarPlano: async (req, res, next) => {
      try {
        res.status(201).json(await service.salvarPlano(uid(req), salvarPlanoSchema.parse(req.body)));
      } catch (e) {
        next(e);
      }
    },
  };
}