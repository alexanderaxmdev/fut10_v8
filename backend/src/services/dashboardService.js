import {
  listarComponentesAtivos,
  obterMetricasDashboard,
} from '../repositories/dashboardRepository.js';

function normalizarMetricas(metricas) {
  if (!metricas || typeof metricas !== 'object' || Array.isArray(metricas)) {
    return {};
  }
  const mapa = Object.create(null);
  for (const [chave, valor] of Object.entries(metricas)) {
    if (typeof chave === 'string' && chave.length > 0) {
      mapa[chave] = valor;
    }
  }
  return mapa;
}

export async function montarDashboard(contexto = {}) {
  const [componentes, metricasBrutas] = await Promise.all([
    listarComponentesAtivos(),
    obterMetricasDashboard(contexto),
  ]);

  const metricas = normalizarMetricas(metricasBrutas);
  const listaComponentes = Array.isArray(componentes) ? componentes : [];

  const componentesFormatados = listaComponentes.map((comp) => {
    const codigo =
      typeof comp?.codigo_componente === 'string' ? comp.codigo_componente : '';
    const temValor =
      codigo.length > 0 && Object.prototype.hasOwnProperty.call(metricas, codigo);

    return {
      ...comp,
      valor: temValor ? metricas[codigo] : null,
    };
  });

  return { componentes: componentesFormatados };
}