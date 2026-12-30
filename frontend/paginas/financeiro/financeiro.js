/* =====================================================================
   FUT10 • FINANCEIRO (ES MODULE — API / BACKEND / POSTGRESQL)
   ===================================================================== */

const API_BASE = '/api/financeiro';
const STORAGE_SESSAO = 'fut10_sessao';
const ROTA_LOGIN = '../login/login.html';

const SUBPAGE_TITLES = {
  visao: 'Visão Geral',
  mensalidades: 'Mensalidades',
  receber: 'Receber & Alocar',
  estornos: 'Estornos',
  descontos: 'Descontos',
  planos: 'Planos'
};

const fmtBRL = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

const feedbackBanner = document.getElementById('feedbackBanner');
const subpageTitleEl = document.getElementById('subpageTitle');
const subnavButtons = Array.from(document.querySelectorAll('.subnav-btn'));
const subpageSections = Array.from(document.querySelectorAll('.subpage'));
let feedbackTimer = null;

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function cleanText(value) {
  return String(value ?? '').trim();
}

function showFeedback(message, type = 'success') {
  if (!feedbackBanner) return;
  feedbackBanner.textContent = message;
  feedbackBanner.className = `feedback-banner is-${type}`;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    feedbackBanner.className = 'feedback-banner is-hidden';
  }, 6000);
}

function getAuthToken() {
  if (window.__FUT10_TOKEN__) return window.__FUT10_TOKEN__;
  try {
    const rawSessao = sessionStorage.getItem(STORAGE_SESSAO);
    if (rawSessao) {
      const sessao = JSON.parse(rawSessao);
      if (sessao?.token) return sessao.token;
    }
  } catch {
    // Ignora JSON inválido no sessionStorage
  }
  return sessionStorage.getItem('fut10_token') || '';
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : { message: await res.text().catch(() => '') };

  if (res.status === 401) {
    sessionStorage.removeItem(STORAGE_SESSAO);
    const msg = data?.error || data?.message || 'Sessão expirada (401). Redirecionando...';
    showFeedback(msg, 'error');
    setTimeout(() => window.location.replace(ROTA_LOGIN), 800);
    throw new Error(msg);
  }

  if (!res.ok) {
    const detalhe = data?.error || data?.message || `Erro na comunicação com o servidor (HTTP ${res.status}).`;
    throw new Error(detalhe);
  }

  return data;
}

function openSubpage(name, { updateHash = false } = {}) {
  if (!SUBPAGE_TITLES[name]) return;
  if (subpageTitleEl) subpageTitleEl.textContent = SUBPAGE_TITLES[name];

  subnavButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.subpage === name);
  });

  subpageSections.forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `subpage-${name}`);
  });

  if (updateHash && window.location.hash !== `#${name}`) {
    history.replaceState(null, '', `#${name}`);
  }

  if (feedbackBanner) feedbackBanner.className = 'feedback-banner is-hidden';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

subnavButtons.forEach((btn) => {
  btn.addEventListener('click', () => openSubpage(btn.dataset.subpage, { updateHash: true }));
});

window.addEventListener('hashchange', () => {
  const hash = (window.location.hash || '').replace('#', '');
  if (SUBPAGE_TITLES[hash]) {
    openSubpage(hash);
  }
});

const descontoTipo = document.getElementById('desconto-tipo');
descontoTipo?.addEventListener('change', () => {
  const isPct = descontoTipo.value === 'PERCENTUAL';
  document.getElementById('campo-valor-fixo')?.classList.toggle('is-hidden', isPct);
  document.getElementById('campo-percentual')?.classList.toggle('is-hidden', !isPct);
});

function badgeStatus(status) {
  const safe = escapeHtml(status || '');
  if (status === 'PAGA' || status === 'CONFIRMADO') {
    return `<span class="badge badge-ativo">${safe}</span>`;
  }
  if (status === 'ATRASADA' || status === 'ESTORNADO' || status === 'CANCELADA') {
    return `<span class="badge badge-erro">${safe}</span>`;
  }
  return `<span class="badge badge-gold">${safe}</span>`;
}

function renderEmptyRow(tbody, colspan, text) {
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="${colspan}" class="empty-state">${escapeHtml(text)}</td></tr>`;
}

async function carregarResumo() {
  const data = await apiRequest('/resumo');
  document.getElementById('kpi-recebido').textContent = fmtBRL(data.recebidoMes);
  document.getElementById('kpi-aberto').textContent = fmtBRL(data.aberto);
  document.getElementById('kpi-atrasado').textContent = fmtBRL(data.atrasado);
  document.getElementById('kpi-estorno').textContent = fmtBRL(data.estornosMes);

  const tbodyInad = document.querySelector('#tbl-inadimplencia tbody');
  const rows = Array.isArray(data.inadimplentes) ? data.inadimplentes : [];
  if (!rows.length) {
    renderEmptyRow(tbodyInad, 6, 'Nenhuma mensalidade em atraso.');
    return;
  }

  tbodyInad.innerHTML = rows
    .map(
      (m) => `
      <tr>
        <td>${escapeHtml(m.aluno_nome)}</td>
        <td>${escapeHtml(String(m.competencia || '').slice(0, 7))}</td>
        <td>${escapeHtml(String(m.data_vencimento || '').slice(0, 10))}</td>
        <td>${escapeHtml(fmtBRL(m.valor_devido))}</td>
        <td>${badgeStatus(m.status)}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-pagar-mensalidade="${escapeHtml(m.id)}">Receber</button></td>
      </tr>`
    )
    .join('');
}

async function carregarMensalidades() {
  const comp = cleanText(document.getElementById('filtro-competencia')?.value);
  const status = cleanText(document.getElementById('filtro-status')?.value);
  const busca = cleanText(document.getElementById('filtro-aluno')?.value);
  const qs = new URLSearchParams({
    ...(comp && { competencia: comp }),
    ...(status && { status }),
    ...(busca && { busca })
  });

  const rows = await apiRequest(`/mensalidades?${qs}`);
  const tbody = document.querySelector('#tbl-mensalidades tbody');
  if (!Array.isArray(rows) || !rows.length) {
    renderEmptyRow(tbody, 9, 'Nenhuma mensalidade encontrada.');
    return;
  }

  tbody.innerHTML = rows
    .map(
      (m) => `
      <tr>
        <td>${escapeHtml(m.aluno_nome)}</td>
        <td>${escapeHtml(String(m.competencia || '').slice(0, 7))}</td>
        <td>${escapeHtml(fmtBRL(m.valor_base))}</td>
        <td>${escapeHtml(fmtBRL(m.desconto))}</td>
        <td>${escapeHtml(fmtBRL(m.valor_devido))}</td>
        <td>${m.valor_manual ? 'Sim' : 'Não'}</td>
        <td>${escapeHtml(String(m.data_vencimento || '').slice(0, 10))}</td>
        <td>${badgeStatus(m.status)}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-fill-manual="${escapeHtml(m.id)}">Ajustar</button></td>
      </tr>`
    )
    .join('');
}

async function carregarSecundarias() {
  const [pags, ests, descs, planos] = await Promise.all([
    apiRequest('/pagamentos'),
    apiRequest('/estornos'),
    apiRequest('/descontos'),
    apiRequest('/planos')
  ]);

  const tbodyPags = document.querySelector('#tbl-pagamentos tbody');
  tbodyPags.innerHTML = (pags || []).length
    ? pags
        .map(
          (p) => `
      <tr>
        <td>${escapeHtml(String(p.data_pagamento || '').slice(0, 16).replace('T', ' '))}</td>
        <td>${escapeHtml(p.responsavel_nome || '-')}</td>
        <td>${escapeHtml(p.forma_pagamento)}</td>
        <td>${escapeHtml(fmtBRL(p.valor))}</td>
        <td>${escapeHtml(fmtBRL(p.valor_alocado_total))}</td>
        <td>${badgeStatus(p.status)}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="empty-state">Nenhum pagamento registrado.</td></tr>`;

  const tbodyEsts = document.querySelector('#tbl-estornos tbody');
  tbodyEsts.innerHTML = (ests || []).length
    ? ests
        .map(
          (e) => `
      <tr>
        <td>${escapeHtml(String(e.created_at || '').slice(0, 16).replace('T', ' '))}</td>
        <td>${escapeHtml(String(e.pagamento_id || '').slice(0, 8))}…</td>
        <td>${escapeHtml(fmtBRL(e.valor))}</td>
        <td>${escapeHtml(e.motivo)}</td>
        <td>${escapeHtml(e.usuario_nome || '-')}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="5" class="empty-state">Nenhum estorno registrado.</td></tr>`;

  const tbodyDescs = document.querySelector('#tbl-descontos tbody');
  tbodyDescs.innerHTML = (descs || []).length
    ? descs
        .map(
          (d) => `
      <tr>
        <td>${escapeHtml(d.aluno_nome)}</td>
        <td>${escapeHtml(d.tipo)}</td>
        <td>${escapeHtml(d.tipo === 'PERCENTUAL' ? `${d.percentual}%` : fmtBRL(d.valor_fixo))}</td>
        <td>${escapeHtml(d.data_inicio)} → ${escapeHtml(d.data_fim || 'indeterminado')}</td>
        <td>${d.ativo ? 'Sim' : 'Não'}</td>
        <td>${escapeHtml(d.motivo || '-')}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="empty-state">Nenhum desconto cadastrado.</td></tr>`;

  const tbodyPlanos = document.querySelector('#tbl-planos tbody');
  tbodyPlanos.innerHTML = (planos || []).length
    ? planos
        .map(
          (pl) => `
      <tr>
        <td>${escapeHtml(pl.nome)}</td>
        <td>${escapeHtml(pl.sessoes_semana)}x</td>
        <td>${escapeHtml(fmtBRL(pl.valor_dia_10))}</td>
        <td>${escapeHtml(fmtBRL(pl.valor_dia_20))}</td>
        <td>${escapeHtml(fmtBRL(pl.valor_dia_21))}</td>
        <td>${pl.ativo ? 'Sim' : 'Não'}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="empty-state">Nenhum plano cadastrado.</td></tr>`;
}

document.getElementById('btn-gerar-competencia')?.addEventListener('click', async () => {
  try {
    const comp =
      document.getElementById('filtro-competencia')?.value || new Date().toISOString().slice(0, 7);
    await apiRequest('/mensalidades/gerar', {
      method: 'POST',
      body: JSON.stringify({ competencia: `${comp}-01` })
    });
    showFeedback('Mensalidades geradas.');
    await Promise.all([carregarResumo(), carregarMensalidades()]);
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('btn-recalcular-status')?.addEventListener('click', async () => {
  try {
    await apiRequest('/mensalidades/recalcular-status', { method: 'POST' });
    showFeedback('Status recalculados.');
    await Promise.all([carregarResumo(), carregarMensalidades()]);
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function bindForm(id, endpoint, method, transform) {
  document.getElementById(id)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const raw = Object.fromEntries(new FormData(e.target).entries());
      const payload = transform ? transform(raw) : raw;
      await apiRequest(endpoint, { method, body: JSON.stringify(payload) });
      e.target.reset();
      showFeedback('Salvo com sucesso.');
      await Promise.all([carregarResumo(), carregarMensalidades(), carregarSecundarias()]);
    } catch (err) {
      showFeedback(err.message, 'error');
    }
  });
}

bindForm('form-ajuste-manual', '/mensalidades/valor-manual', 'POST', (r) => ({
  mensalidade_id: cleanText(r.mensalidade_id),
  valor: Number(r.valor),
  motivo: cleanText(r.motivo)
}));

bindForm('form-pagamento', '/pagamentos', 'POST', (r) => ({
  caixa_id: cleanText(r.caixa_id),
  responsavel_id: cleanText(r.responsavel_id) || null,
  valor: Number(r.valor),
  forma_pagamento: r.forma_pagamento,
  data_pagamento: r.data_pagamento || undefined,
  observacao: cleanText(r.observacao) || null
}));

bindForm('form-alocacao', '/pagamentos/alocar', 'POST', (r) => ({
  pagamento_id: cleanText(r.pagamento_id),
  mensalidade_id: cleanText(r.mensalidade_id),
  valor_alocado: Number(r.valor_alocado)
}));

bindForm('form-estorno', '/estornos', 'POST', (r) => ({
  pagamento_id: cleanText(r.pagamento_id),
  valor: Number(r.valor),
  motivo: cleanText(r.motivo)
}));

bindForm('form-desconto', '/descontos', 'POST', (r) => ({
  aluno_id: cleanText(r.aluno_id),
  tipo: r.tipo,
  valor_fixo: r.tipo === 'FIXO' ? Number(r.valor_fixo) : null,
  percentual: r.tipo === 'PERCENTUAL' ? Number(r.percentual) : null,
  data_inicio: r.data_inicio,
  data_fim: r.data_fim || null,
  motivo: cleanText(r.motivo) || null
}));

bindForm('form-plano', '/planos', 'POST', (r) => ({
  nome: cleanText(r.nome),
  sessoes_semana: Number(r.sessoes_semana),
  valor_dia_10: Number(r.valor_dia_10),
  valor_dia_20: Number(r.valor_dia_20),
  valor_dia_21: Number(r.valor_dia_21),
  ativo: r.ativo === 'true'
}));

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-fill-manual], button[data-pagar-mensalidade]');
  if (!btn) return;

  if (btn.dataset.fillManual) {
    openSubpage('mensalidades', { updateHash: true });
    const input = document.querySelector('#form-ajuste-manual [name="mensalidade_id"]');
    if (input) input.value = btn.dataset.fillManual;
  } else if (btn.dataset.pagarMensalidade) {
    openSubpage('receber', { updateHash: true });
    const input = document.querySelector('#form-alocacao [name="mensalidade_id"]');
    if (input) input.value = btn.dataset.pagarMensalidade;
  }
});

['filtro-competencia', 'filtro-status', 'filtro-aluno'].forEach((id) =>
  document
    .getElementById(id)
    ?.addEventListener('input', () => carregarMensalidades().catch((err) => showFeedback(err.message, 'error')))
);

document.getElementById('btnAtualizarFinanceiro')?.addEventListener('click', async () => {
  try {
    await Promise.all([carregarResumo(), carregarMensalidades(), carregarSecundarias()]);
    showFeedback('Dados atualizados direto do servidor/banco.');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

(async function init() {
  const hash = (window.location.hash || '').replace('#', '');
  if (SUBPAGE_TITLES[hash]) {
    openSubpage(hash);
  }
  try {
    await Promise.all([carregarResumo(), carregarMensalidades(), carregarSecundarias()]);
  } catch (err) {
    showFeedback(`API ainda não conectada: ${err.message}`, 'error');
  }
})();