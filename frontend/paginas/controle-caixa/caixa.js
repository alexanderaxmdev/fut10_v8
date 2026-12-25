const API_BASE = '/api/caixa';

const el = {
  badgeStatus: document.getElementById('badge-status'),
  textoRef: document.getElementById('texto-ref'),
  usuarioLogado: document.getElementById('usuario-logado'),
  btnAtualizar: document.getElementById('btn-atualizar'),
  alerta: document.getElementById('alerta'),
  infoAbertura: document.getElementById('info-abertura'),
  infoFechamento: document.getElementById('info-fechamento'),
  kpiInicial: document.getElementById('kpi-saldo-inicial'),
  kpiEntradas: document.getElementById('kpi-entradas'),
  kpiEntradasDetalhe: document.getElementById('kpi-entradas-detalhe'),
  kpiEstornos: document.getElementById('kpi-estornos'),
  kpiEsperado: document.getElementById('kpi-saldo-esperado'),
  kpiFinal: document.getElementById('kpi-saldo-final'),
  btnAbrirModal: document.getElementById('btn-abrir-modal'),
  btnFecharModal: document.getElementById('btn-fechar-modal'),
  btnReabrirModal: document.getElementById('btn-reabrir-modal'),
  resumoVazio: document.getElementById('resumo-vazio'),
  resumoLista: document.getElementById('resumo-lista'),
  tbodyHistorico: document.getElementById('tbody-historico'),
  tbodyReaberturas: document.getElementById('tbody-reaberturas'),
  modalAbrir: document.getElementById('modal-abrir'),
  formAbrir: document.getElementById('form-abrir'),
  abrirData: document.getElementById('abrir-data'),
  abrirSaldo: document.getElementById('abrir-saldo'),
  modalFechar: document.getElementById('modal-fechar'),
  formFechar: document.getElementById('form-fechar'),
  fecharInicial: document.getElementById('fechar-saldo-inicial'),
  fecharEsperado: document.getElementById('fechar-saldo-esperado'),
  fecharSaldo: document.getElementById('fechar-saldo'),
  fecharDiferenca: document.getElementById('fechar-diferenca'),
  modalReabrir: document.getElementById('modal-reabrir'),
  formReabrir: document.getElementById('form-reabrir'),
  reabrirMotivo: document.getElementById('reabrir-motivo'),
  modalDetalhe: document.getElementById('modal-detalhe'),
  detalheConteudo: document.getElementById('detalhe-conteudo'),
};

let caixaAtual = null;

function obterToken() {
  return (
    localStorage.getItem('fut10_token') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('fut10_token') ||
    ''
  );
}

function obterUsuarioSalvo() {
  const raw = localStorage.getItem('fut10_usuario') || localStorage.getItem('usuario');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatarMoeda(valor) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return '—';
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarData(iso) {
  if (!iso) return '—';
  const parte = String(iso).slice(0, 10);
  const [ano, mes, dia] = parte.split('-');
  if (!ano || !mes || !dia) return String(iso);
  return `${dia}/${mes}/${ano}`;
}

function formatarDataHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function mostrarAlerta(mensagem, tipo = 'erro') {
  el.alerta.textContent = mensagem;
  el.alerta.className = `alerta ${tipo === 'ok' ? 'ok' : ''}`;
}

function limparAlerta() {
  el.alerta.className = 'alerta oculto';
  el.alerta.textContent = '';
}

async function apiFetch(caminho, opcoes = {}) {
  const token = obterToken();
  const headers = {
    ...(opcoes.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opcoes.headers || {}),
  };

  const resp = await fetch(`${API_BASE}${caminho}`, { ...opcoes, headers });
  const data = await resp.json().catch(() => ({}));

  if (resp.status === 401) {
    mostrarAlerta('Sessão inválida ou expirada. Faça login novamente.');
    throw new Error(data.mensagem || 'Não autenticado');
  }

  if (!resp.ok) {
    throw new Error(data.mensagem || data.error || 'Erro na requisição.');
  }

  return data;
}

function aplicarBadgeStatus(status) {
  const s = status || 'SEM_CAIXA';
  el.badgeStatus.textContent = s;
  el.badgeStatus.className = 'badge';
  if (s === 'ABERTO') el.badgeStatus.classList.add('badge-aberto');
  else if (s === 'REABERTO') el.badgeStatus.classList.add('badge-reaberto');
  else if (s === 'FECHADO') el.badgeStatus.classList.add('badge-fechado');
  else el.badgeStatus.classList.add('badge-neutro');
}

function renderizarResumoLista(target, caixa) {
  if (!caixa) {
    target.innerHTML = '';
    return;
  }
  const resumo = caixa.resumo || {};
  const itens = [
    ['Data de Referência', formatarData(caixa.data_referencia)],
    ['Status', caixa.status],
    ['Saldo Inicial', formatarMoeda(caixa.saldo_inicial)],
    ['Entradas (Mensalidades)', formatarMoeda(resumo.total_mensalidades ?? 0)],
    ['Entradas (Cantina)', formatarMoeda(resumo.total_vendas_cantina ?? 0)],
    ['Estornos', formatarMoeda(resumo.total_estornos ?? 0)],
    ['Saldo Esperado', formatarMoeda(caixa.saldo_esperado)],
    ['Saldo Final', formatarMoeda(caixa.saldo_final)],
    ['Diferença', caixa.diferenca !== null && caixa.diferenca !== undefined ? formatarMoeda(caixa.diferenca) : '—'],
    ['Abertura', `${caixa.usuario_abertura_nome || '—'} (${formatarDataHora(caixa.aberto_em)})`],
    ['Fechamento', caixa.fechado_em ? `${caixa.usuario_fechamento_nome || '—'} (${formatarDataHora(caixa.fechado_em)})` : '—'],
  ];
  target.innerHTML = itens
    .map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`)
    .join('');
}

function renderizarCaixaAtual(caixa) {
  caixaAtual = caixa;

  if (!caixa) {
    aplicarBadgeStatus('SEM_CAIXA');
    el.textoRef.textContent = 'Ref: —';
    el.infoAbertura.textContent = '—';
    el.infoFechamento.textContent = '—';
    el.kpiInicial.textContent = 'R$ 0,00';
    el.kpiEntradas.textContent = 'R$ 0,00';
    el.kpiEntradasDetalhe.textContent = 'Mensalidades R$ 0,00 · Cantina R$ 0,00';
    el.kpiEstornos.textContent = 'R$ 0,00';
    el.kpiEsperado.textContent = 'R$ 0,00';
    el.kpiFinal.textContent = '—';
    el.resumoVazio.classList.remove('oculto');
    el.resumoLista.classList.add('oculto');
    el.btnAbrirModal.disabled = false;
    el.btnFecharModal.disabled = true;
    el.btnReabrirModal.disabled = true;
    return;
  }

  const resumo = caixa.resumo || {};
  aplicarBadgeStatus(caixa.status);
  el.textoRef.textContent = `Ref: ${formatarData(caixa.data_referencia)}`;
  el.infoAbertura.textContent = `${caixa.usuario_abertura_nome || '—'} (${formatarDataHora(caixa.aberto_em)})`;
  el.infoFechamento.textContent = caixa.fechado_em
    ? `${caixa.usuario_fechamento_nome || '—'} (${formatarDataHora(caixa.fechado_em)})`
    : '—';

  el.kpiInicial.textContent = formatarMoeda(caixa.saldo_inicial);
  el.kpiEntradas.textContent = formatarMoeda(resumo.total_entradas ?? 0);
  el.kpiEntradasDetalhe.textContent = `Mensalidades ${formatarMoeda(resumo.total_mensalidades ?? 0)} · Cantina ${formatarMoeda(resumo.total_vendas_cantina ?? 0)}`;
  el.kpiEstornos.textContent = formatarMoeda(resumo.total_estornos ?? 0);
  el.kpiEsperado.textContent = formatarMoeda(caixa.saldo_esperado);
  el.kpiFinal.textContent = formatarMoeda(caixa.saldo_final);

  el.resumoVazio.classList.add('oculto');
  el.resumoLista.classList.remove('oculto');
  renderizarResumoLista(el.resumoLista, caixa);

  const podeFechar = caixa.status === 'ABERTO' || caixa.status === 'REABERTO';
  const podeReabrir = caixa.status === 'FECHADO';
  el.btnAbrirModal.disabled = podeFechar;
  el.btnFecharModal.disabled = !podeFechar;
  el.btnReabrirModal.disabled = !podeReabrir;
}

async function carregarAtual() {
  const caixa = await apiFetch('/atual');
  renderizarCaixaAtual(caixa);
}

async function carregarHistorico() {
  const linhas = await apiFetch('/historico');
  if (!Array.isArray(linhas) || linhas.length === 0) {
    el.tbodyHistorico.innerHTML = '<tr><td colspan="6" class="meta">Nenhum caixa registrado.</td></tr>';
    return;
  }
  el.tbodyHistorico.innerHTML = linhas
    .map(
      (c) => `
      <tr>
        <td>${formatarData(c.data_referencia)}</td>
        <td><span class="badge badge-${String(c.status || '').toLowerCase()}">${c.status}</span></td>
        <td>${formatarMoeda(c.saldo_inicial)}</td>
        <td>${formatarMoeda(c.saldo_final)}</td>
        <td>${c.usuario_abertura_nome || '—'} / ${c.usuario_fechamento_nome || '—'}</td>
        <td><button type="button" class="btn btn-secundario" data-ver-caixa="${c.id}">Ver</button></td>
      </tr>
    `
    )
    .join('');
}

async function carregarReaberturas() {
  const linhas = await apiFetch('/reaberturas');
  if (!Array.isArray(linhas) || linhas.length === 0) {
    el.tbodyReaberturas.innerHTML = '<tr><td colspan="4" class="meta">Nenhuma reabertura registrada.</td></tr>';
    return;
  }
  el.tbodyReaberturas.innerHTML = linhas
    .map(
      (r) => `
      <tr>
        <td>${formatarDataHora(r.created_at)}</td>
        <td>${formatarData(r.data_referencia)}</td>
        <td>${r.usuario_nome || '—'}</td>
        <td>${r.motivo}</td>
      </tr>
    `
    )
    .join('');
}

async function atualizarTudo() {
  limparAlerta();
  try {
    await Promise.all([carregarAtual(), carregarHistorico(), carregarReaberturas()]);
  } catch (err) {
    mostrarAlerta(err.message);
  }
}

function atualizarDiferencaFechamento() {
  const esperado = Number(caixaAtual?.saldo_esperado ?? 0);
  const finalInformado = Number(el.fecharSaldo.value);
  if (Number.isNaN(finalInformado)) {
    el.fecharDiferenca.textContent = '—';
    return;
  }
  el.fecharDiferenca.textContent = formatarMoeda(Number((finalInformado - esperado).toFixed(2)));
}

/* Abas */
document.querySelectorAll('.aba').forEach((botao) => {
  botao.addEventListener('click', () => {
    const alvo = botao.dataset.aba;
    document.querySelectorAll('.aba').forEach((b) => b.classList.toggle('ativa', b === botao));
    document.getElementById('painel-atual').classList.toggle('oculto', alvo !== 'atual');
    document.getElementById('painel-historico').classList.toggle('oculto', alvo !== 'historico');
    document.getElementById('painel-reaberturas').classList.toggle('oculto', alvo !== 'reaberturas');
  });
});

/* Fechar modais */
document.querySelectorAll('[data-fechar]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const modal = document.getElementById(btn.dataset.fechar);
    if (modal) modal.close();
  });
});

/* Abrir Caixa */
el.btnAbrirModal.addEventListener('click', () => {
  el.abrirData.value = new Date().toISOString().slice(0, 10);
  el.abrirSaldo.value = '0.00';
  el.modalAbrir.showModal();
});

el.formAbrir.addEventListener('submit', async (e) => {
  e.preventDefault();
  limparAlerta();
  try {
    await apiFetch('/abrir', {
      method: 'POST',
      body: JSON.stringify({
        data_referencia: el.abrirData.value,
        saldo_inicial: Number(el.abrirSaldo.value),
      }),
    });
    el.modalAbrir.close();
    mostrarAlerta('Caixa aberto com sucesso.', 'ok');
    await atualizarTudo();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

/* Fechar Caixa */
el.btnFecharModal.addEventListener('click', () => {
  if (!caixaAtual) return;
  el.fecharInicial.textContent = formatarMoeda(caixaAtual.saldo_inicial);
  el.fecharEsperado.textContent = formatarMoeda(caixaAtual.saldo_esperado);
  el.fecharSaldo.value = Number(caixaAtual.saldo_esperado ?? 0).toFixed(2);
  atualizarDiferencaFechamento();
  el.modalFechar.showModal();
});

el.fecharSaldo.addEventListener('input', atualizarDiferencaFechamento);

el.formFechar.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!caixaAtual) return;
  limparAlerta();
  try {
    await apiFetch(`/${caixaAtual.id}/fechar`, {
      method: 'POST',
      body: JSON.stringify({
        saldo_final: Number(el.fecharSaldo.value),
      }),
    });
    el.modalFechar.close();
    mostrarAlerta('Caixa fechado com sucesso.', 'ok');
    await atualizarTudo();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

/* Reabrir Caixa */
el.btnReabrirModal.addEventListener('click', () => {
  if (!caixaAtual) return;
  el.reabrirMotivo.value = '';
  el.modalReabrir.showModal();
});

el.formReabrir.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!caixaAtual) return;
  limparAlerta();
  try {
    await apiFetch(`/${caixaAtual.id}/reabrir`, {
      method: 'POST',
      body: JSON.stringify({
        motivo: el.reabrirMotivo.value.trim(),
      }),
    });
    el.modalReabrir.close();
    mostrarAlerta('Caixa reaberto e registrado no log.', 'ok');
    await atualizarTudo();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

/* Detalhe do Histórico */
el.tbodyHistorico.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-ver-caixa]');
  if (!btn) return;
  limparAlerta();
  try {
    const detalhe = await apiFetch(`/${btn.dataset.verCaixa}`);
    renderizarResumoLista(el.detalheConteudo, detalhe);
    el.modalDetalhe.showModal();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.btnAtualizar.addEventListener('click', atualizarTudo);

const usuario = obterUsuarioSalvo();
if (usuario?.nome) {
  el.usuarioLogado.textContent = `${usuario.nome} (${usuario.perfil || ''})`;
}

atualizarTudo();