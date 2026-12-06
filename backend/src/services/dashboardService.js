import {
  listarComponentesAtivos,
  obterMetricasDashboard,
} from '../repositories/dashboardRepository.js';

export async function montarDashboard() {
  const [componentes, metricas] = await Promise.all([
    listarComponentesAtivos(),
    obterMetricasDashboard(),
  ]);

  const componentesFormatados = componentes.map((comp) => ({
    ...comp,
    valor:
      Object.prototype.hasOwnProperty.call(metricas, comp.codigo_componente)
        ? metricas[comp.codigo_componente]
        : null,
  }));

  return { componentes: componentesFormatados };
}