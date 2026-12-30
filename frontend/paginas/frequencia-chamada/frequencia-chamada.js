/* =====================================================================
   FUT10 • FREQUÊNCIA E CHAMADA (ES MODULE — API / BACKEND / POSTGRESQL)
   ===================================================================== */

const API_BASE = '/api/frequencia';
const STORAGE_SESSAO = 'fut10_sessao';

const TURMA_SUB13_ID = '0fe02211-7f73-4449-8b80-504ea7081ad2';
const ALUNO_LUCAS_ID = 'f32d6fe8-17f1-4b17-b647-8e274362d780';
const MATRICULA_LUCAS_ID = '3e4cbb0d-19da-441c-a2d0-db9b09605b06';
const ADMIN_USUARIO_ID = 'e0cee688-db15-400d-978c-61c15cb578c7';

const SUBPAGE_TITLES = {
  chamada: 'Chamada e Justificativas',
  aprovacao: 'Aprovação de Faltas',
  'historico-alertas': 'Histórico e Alertas'
};

const state = {
  turmas: [{ id: TURMA_SUB13_ID, nome: 'Sub-13 Tarde' }],
  alunos: [
    {
      id: ALUNO_LUCAS_ID,
      matricula_id: MATRICULA_LUCAS_ID,
      nome: 'Lucas Silva',
      matriculaStatus: 'ATIVA'
    }
  ],
  chamada: [],
  justificativas: [],
  historico: [],
  alertas: []
};

const els = {
  subpageTitle: document.getElementById('subpageTitle'),
  feedbackBanner: document.getElementById('feedbackBanner'),
  btnAtualizarModulo: document.getElementById('btnAtualizarModulo'),
  badgePendentes: document.getElementById('badgePendentes'),
  regraDataHint: document.getElementById('regraDataHint'),
  resumoChamada: document.getElementById('resumoChamada'),
  kpiPresentes: document.getElementById('kpiPresentes'),
  kpiAusentes: document.getElementById('kpiAusentes'),
  kpiJustificadas: document.getElementById('kpiJustificadas'),
  chamadaTurma: document.getElementById('chamadaTurma'),
  chamadaData: document.getElementById('chamadaData'),
  chamadaBusca: document.getElementById('chamadaBusca'),
  chamadaTbody: document.getElementById('chamadaTbody'),
  aprovacaoTurma: document.getElementById('aprovacaoTurma'),
  aprovacaoFiltro: document.getElementById('aprovacaoFiltro'),
  aprovacaoTbody: document.getElementById('aprovacaoTbody'),
  histAluno: document.getElementById('histAluno'),
  histInicio: document.getElementById('histInicio'),
  histFim: document.getElementById('histFim'),
  historicoTbody: document.getElementById('historicoTbody'),
  somenteAlertasAtivos: document.getElementById('somenteAlertasAtivos'),
  alertasTbody: document.getElementById('alertasTbody')
};

const subnavButtons = Array.from(document.querySelectorAll('.subnav-btn'));
const subpageSections = Array.from(document.querySelectorAll('.subpage'));

let feedbackTimer = null;

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateBr(value) {
  if (!value) return '—';
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.slice(0, 10))) {
    const [y, m, d] = raw.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? raw : dt.toLocaleDateString('pt-BR');
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function sanitizeHttpUrl(url) {
  const clean = String(url ?? '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

function getSessaoUsuario() {
  try {
    const raw = sessionStorage.getItem(STORAGE_SESSAO);
    if (raw) {
      const sessao = JSON.parse(raw);
      return {
        token: sessao?.token || window.__FUT10_TOKEN__ || '',
        usuarioId: sessao?.usuario_id || sessao?.id || ADMIN_USUARIO_ID,
        perfil: String(sessao?.perfil || 'ADMIN').toUpperCase()
      };
    }
  } catch {
    // Ignora erro de leitura da sessão
  }

  return {
    token: window.__FUT10_TOKEN__ || sessionStorage.getItem('fut10_token') || '',
    usuarioId: ADMIN_USUARIO_ID,
    perfil: 'ADMIN'
  };
}

function showBanner(message, type = 'ok') {
  if (!els.feedbackBanner) return;
  els.feedbackBanner.textContent = message;
  els.feedbackBanner.className = `feedback-banner is-${type}`;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    els.feedbackBanner.className = 'feedback-banner is-hidden';
  }, 6000);
}

function openSubpage(name) {
  if (!SUBPAGE_TITLES[name]) return;
  els.subpageTitle.textContent = SUBPAGE_TITLES[name];

  subnavButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.subpage === name);
  });

  subpageSections.forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `subpage-${name}`);
  });

  els.feedbackBanner.className = 'feedback-banner is-hidden';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function authHeaders() {
  const sessao = getSessaoUsuario();
  return {
    'Content-Type': 'application/json',
    ...(sessao.token ? { Authorization: `Bearer ${sessao.token}` } : {}),
    'x-usuario-id': sessao.usuarioId,
    'x-usuario-perfil': sessao.perfil
  };
}

function podeAprovarFalta() {
  return getSessaoUsuario().perfil === 'ADMIN';
}

function podeCorrigirData(dataChamada) {
  const perfil = getSessaoUsuario().perfil;
  if (perfil === 'ADMIN') return true;
  if (perfil === 'PROFESSOR') return dataChamada === todayISO();
  return false;
}

function atualizarRegraDataHint() {
  const data = els.chamadaData.value || todayISO();
  const permitido = podeCorrigirData(data);
  els.regraDataHint.textContent = permitido
    ? 'Chamada liberada para edição nesta data.'
    : 'Atenção: alterar chamada de outra data exige permissão de administrador.';
  els.regraDataHint.classList.toggle('is-danger', !permitido);
}

async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'same-origin',
      ...options,
      headers: { ...authHeaders(), ...(options.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Erro HTTP ${res.status}`);
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError) return null;
    throw err;
  }
}

function popularSelects() {
  const turmaOpts = state.turmas
    .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.nome)}</option>`)
    .join('');

  els.chamadaTurma.innerHTML = turmaOpts;
  els.aprovacaoTurma.innerHTML = `<option value="">Todas as turmas</option>${turmaOpts}`;

  els.histAluno.innerHTML = state.alunos
    .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nome)}</option>`)
    .join('');
}

function montarChamadaInicial() {
  const data = els.chamadaData.value || todayISO();
  state.chamada = state.alunos.map((a) => ({
    id: null,
    turma_id: els.chamadaTurma.value,
    aluno_id: a.id,
    matricula_id: a.matricula_id || null,
    aluno_nome: a.nome,
    matricula_status: a.matriculaStatus,
    data_chamada: data,
    status: 'NAO_MARCADA',
    justificativa: '',
    documento_url: '',
    aprovada_por: null,
    aprovada_em: null
  }));
}

function renderResumoChamada() {
  const counts = {
    PRESENTE: 0,
    AUSENTE: 0,
    JUSTIFICADA: 0,
    NAO_MARCADA: 0
  };

  state.chamada.forEach((r) => {
    counts[r.status] = (counts[r.status] || 0) + 1;
  });

  els.kpiPresentes.textContent = String(counts.PRESENTE);
  els.kpiAusentes.textContent = String(counts.AUSENTE);
  els.kpiJustificadas.textContent = String(counts.JUSTIFICADA);

  els.resumoChamada.innerHTML = Object.entries(counts)
    .map(
      ([k, v]) =>
        `<span class="meta-pill"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</span>`
    )
    .join('');
}

function renderChamada() {
  const filtro = (els.chamadaBusca.value || '').trim().toLowerCase();
  const data = els.chamadaData.value || todayISO();
  const bloqueiaEdicao = !podeCorrigirData(data);

  const linhas = state.chamada
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !filtro || String(item.aluno_nome || '').toLowerCase().includes(filtro));

  if (!linhas.length) {
    els.chamadaTbody.innerHTML = `<tr><td colspan="6">Nenhum aluno encontrado para o filtro.</td></tr>`;
    renderResumoChamada();
    return;
  }

  els.chamadaTbody.innerHTML = linhas
    .map(({ item: r, idx }) => {
      const disabledStatus = bloqueiaEdicao && r.status !== 'NAO_MARCADA' ? 'disabled' : '';
      const aprovTxt = r.aprovada_em
        ? `Aprovada em ${formatDateBr(r.aprovada_em)}`
        : r.status === 'JUSTIFICADA'
          ? 'Pendente'
          : '—';

      return `
        <tr data-aluno-id="${escapeHtml(r.aluno_id)}">
          <td><strong>${escapeHtml(r.aluno_nome)}</strong></td>
          <td><span class="badge badge-ativo">${escapeHtml(r.matricula_status || 'ATIVA')}</span></td>
          <td>
            <select class="table-input inp-status" data-idx="${idx}" ${disabledStatus}>
              <option value="NAO_MARCADA" ${r.status === 'NAO_MARCADA' ? 'selected' : ''}>NAO_MARCADA</option>
              <option value="PRESENTE" ${r.status === 'PRESENTE' ? 'selected' : ''}>PRESENTE</option>
              <option value="AUSENTE" ${r.status === 'AUSENTE' ? 'selected' : ''}>AUSENTE</option>
              <option value="JUSTIFICADA" ${r.status === 'JUSTIFICADA' ? 'selected' : ''}>JUSTIFICADA</option>
            </select>
          </td>
          <td>
            <input class="table-input inp-just" data-idx="${idx}" type="text"
              value="${escapeHtml(r.justificativa || '')}"
              placeholder="${r.status === 'JUSTIFICADA' ? 'Obrigatória' : 'Opcional'}" />
          </td>
          <td>
            <input class="table-input inp-doc" data-idx="${idx}" type="url"
              value="${escapeHtml(r.documento_url || '')}" placeholder="https://..." />
          </td>
          <td>${escapeHtml(aprovTxt)}</td>
        </tr>
      `;
    })
    .join('');

  els.chamadaTbody.querySelectorAll('.inp-status').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const idx = Number(e.target.dataset.idx);
      state.chamada[idx].status = e.target.value;
      renderResumoChamada();
    });
  });

  els.chamadaTbody.querySelectorAll('.inp-just').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      state.chamada[idx].justificativa = e.target.value;
    });
  });

  els.chamadaTbody.querySelectorAll('.inp-doc').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      state.chamada[idx].documento_url = e.target.value;
    });
  });

  renderResumoChamada();
}

async function carregarChamada() {
  const turmaId = els.chamadaTurma.value;
  const data = els.chamadaData.value || todayISO();
  atualizarRegraDataHint();

  try {
    const dataApi = await apiFetch(
      `/chamada?turma_id=${encodeURIComponent(turmaId)}&data=${encodeURIComponent(data)}`
    );
    if (Array.isArray(dataApi?.itens) && dataApi.itens.length) {
      state.chamada = dataApi.itens.map((item) => ({
        ...item,
        matricula_id: item.matricula_id || MATRICULA_LUCAS_ID,
        matricula_status: item.matricula_status || 'ATIVA'
      }));
    } else {
      montarChamadaInicial();
    }
    renderChamada();
  } catch (err) {
    montarChamadaInicial();
    renderChamada();
    showBanner(err.message, 'err');
  }
}

async function salvarChamada() {
  const turmaId = els.chamadaTurma.value;
  const data = els.chamadaData.value || todayISO();
  const sessao = getSessaoUsuario();

  for (const item of state.chamada) {
    if (item.status === 'JUSTIFICADA' && !String(item.justificativa || '').trim()) {
      showBanner(`Informe a justificativa para ${item.aluno_nome} (status JUSTIFICADA).`, 'err');
      return;
    }
  }

  try {
    const itensPayload = state.chamada.map((item) => ({
      ...item,
      matricula_id: item.matricula_id || MATRICULA_LUCAS_ID
    }));

    const resp = await apiFetch('/chamada', {
      method: 'PUT',
      body: JSON.stringify({
        turma_id: turmaId,
        data_chamada: data,
        usuario_id: sessao.usuarioId,
        itens: itensPayload
      })
    });

    if (!resp) {
      const turmaNome = state.turmas.find((t) => t.id === turmaId)?.nome || turmaId;
      state.justificativas = state.chamada
        .filter((i) => i.status === 'JUSTIFICADA')
        .map((i) => ({
          id: i.id || crypto.randomUUID(),
          data_chamada: data,
          turma_nome: turmaNome,
          aluno_nome: i.aluno_nome,
          justificativa: i.justificativa,
          documento_url: i.documento_url,
          aprovada_por: i.aprovada_por,
          aprovada_em: i.aprovada_em
        }));
      renderAprovacoes();
      showBanner('Chamada validada localmente (backend offline).', 'warn');
      return;
    }

    showBanner('Chamada salva com sucesso.', 'ok');
    await Promise.all([carregarChamada(), carregarAprovacoes()]);
  } catch (err) {
    showBanner(err.message, 'err');
  }
}

async function carregarAprovacoes() {
  const turmaId = els.aprovacaoTurma.value;
  const filtro = els.aprovacaoFiltro.value;
  const qs = new URLSearchParams({ turma_id: turmaId, filtro }).toString();

  try {
    const dataApi = await apiFetch(`/justificativas?${qs}`);
    if (Array.isArray(dataApi?.itens)) {
      state.justificativas = dataApi.itens;
    }
    renderAprovacoes();
  } catch (err) {
    showBanner(err.message, 'err');
  }
}

function renderAprovacoes() {
  const pendentes = state.justificativas.filter((j) => !j.aprovada_por).length;
  els.badgePendentes.textContent = String(pendentes);

  const filtro = els.aprovacaoFiltro.value;
  const lista = state.justificativas.filter((j) => {
    if (filtro === 'PENDENTES') return !j.aprovada_por;
    if (filtro === 'APROVADAS') return Boolean(j.aprovada_por);
    return true;
  });

  if (!lista.length) {
    els.aprovacaoTbody.innerHTML = `<tr><td colspan="7">Nenhuma justificativa encontrada.</td></tr>`;
    return;
  }

  const permitido = podeAprovarFalta();
  els.aprovacaoTbody.innerHTML = lista
    .map((j) => {
      const tag = j.aprovada_por
        ? `<span class="badge badge-ativo">Aprovada</span>`
        : `<span class="badge st-PENDENTE">Pendente</span>`;
      const safeUrl = sanitizeHttpUrl(j.documento_url);
      const doc = safeUrl
        ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Abrir</a>`
        : '—';
      const acao = j.aprovada_por
        ? escapeHtml(formatDateBr(j.aprovada_em))
        : `<button type="button" class="btn btn-accent btn-sm btn-aprovar" data-id="${escapeHtml(
            j.id
          )}" ${permitido ? '' : "disabled title='Permissão restrita ao administrador'"}>Aprovar</button>`;

      return `
        <tr>
          <td>${escapeHtml(formatDateBr(j.data_chamada))}</td>
          <td>${escapeHtml(j.turma_nome)}</td>
          <td><strong>${escapeHtml(j.aluno_nome)}</strong></td>
          <td>${escapeHtml(j.justificativa)}</td>
          <td>${doc}</td>
          <td>${tag}</td>
          <td>${acao}</td>
        </tr>
      `;
    })
    .join('');

  els.aprovacaoTbody.querySelectorAll('.btn-aprovar').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!podeAprovarFalta()) {
        showBanner('Apenas administradores podem aprovar justificativas.', 'err');
        return;
      }
      try {
        const aprovadorId = getSessaoUsuario().usuarioId;
        const resp = await apiFetch(
          `/justificativas/${encodeURIComponent(btn.dataset.id)}/aprovar`,
          {
            method: 'POST',
            body: JSON.stringify({ aprovada_por: aprovadorId })
          }
        );
        if (!resp) {
          const item = state.justificativas.find((x) => x.id === btn.dataset.id);
          if (item) {
            item.aprovada_por = aprovadorId;
            item.aprovada_em = new Date().toISOString();
          }
          renderAprovacoes();
          showBanner('Justificativa aprovada localmente (backend offline).', 'warn');
          return;
        }
        showBanner('Justificativa aprovada.', 'ok');
        await carregarAprovacoes();
      } catch (err) {
        showBanner(err.message, 'err');
      }
    });
  });
}

async function carregarHistorico() {
  const alunoId = els.histAluno.value;
  const inicio = els.histInicio.value;
  const fim = els.histFim.value;
  const qs = new URLSearchParams({ aluno_id: alunoId, inicio, fim }).toString();

  try {
    const dataApi = await apiFetch(`/historico?${qs}`);
    if (Array.isArray(dataApi?.itens)) {
      state.historico = dataApi.itens;
    }
  } catch (err) {
    showBanner(err.message, 'err');
  }

  if (!state.historico.length) {
    els.historicoTbody.innerHTML = `<tr><td colspan="5">Sem registros no período.</td></tr>`;
    return;
  }

  els.historicoTbody.innerHTML = state.historico
    .map(
      (h) => `
        <tr>
          <td>${escapeHtml(formatDateBr(h.data_chamada))}</td>
          <td>${escapeHtml(h.turma_nome)}</td>
          <td><span class="badge st-${escapeHtml(h.status)}">${escapeHtml(h.status)}</span></td>
          <td>${escapeHtml(h.justificativa || '—')}</td>
          <td>${escapeHtml(h.aprovada_em ? formatDateBr(h.aprovada_em) : '—')}</td>
        </tr>
      `
    )
    .join('');
}

async function carregarAlertas(verificarAgora = false) {
  try {
    if (verificarAgora) {
      const resp = await apiFetch('/alertas/verificar', { method: 'POST' });
      if (resp) {
        showBanner(`Verificação concluída: ${resp.total ?? 0} alerta(s) atualizado(s).`, 'ok');
      } else {
        showBanner('Verificação de alertas disparada (backend offline).', 'warn');
      }
    }

    const ativos = els.somenteAlertasAtivos.checked;
    const dataApi = await apiFetch(`/alertas?ativos=${ativos}`);
    if (Array.isArray(dataApi?.itens)) {
      state.alertas = dataApi.itens;
    }

    const lista = ativos ? state.alertas.filter((a) => a.ativo) : state.alertas;
    if (!lista.length) {
      els.alertasTbody.innerHTML = `<tr><td colspan="5">Nenhum alerta de abandono encontrado.</td></tr>`;
      return;
    }

    els.alertasTbody.innerHTML = lista
      .map(
        (a) => `
          <tr>
            <td><strong>${escapeHtml(a.aluno_nome)}</strong></td>
            <td>${escapeHtml(a.faltas_consecutivas)}</td>
            <td>${escapeHtml(formatDateBr(a.data_ultima_falta))}</td>
            <td><span class="badge ${a.ativo ? 'st-ALERTA' : 'st-OK'}">${
              a.ativo ? 'ATIVO' : 'RESOLVIDO'
            }</span></td>
            <td>${escapeHtml(a.resolvido_em ? formatDateBr(a.resolvido_em) : '—')}</td>
          </tr>
        `
      )
      .join('');
  } catch (err) {
    showBanner(err.message, 'err');
  }
}

function bindEvents() {
  subnavButtons.forEach((btn) => {
    btn.addEventListener('click', () => openSubpage(btn.dataset.subpage));
  });

  els.btnAtualizarModulo?.addEventListener('click', async () => {
    await Promise.all([
      carregarChamada(),
      carregarAprovacoes(),
      carregarHistorico(),
      carregarAlertas(false)
    ]);
    showBanner('Dados atualizados direto do servidor/banco.', 'ok');
  });

  els.chamadaData.value = todayISO();
  els.chamadaData.addEventListener('change', () => {
    atualizarRegraDataHint();
    carregarChamada();
  });
  els.chamadaTurma.addEventListener('change', carregarChamada);
  els.chamadaBusca.addEventListener('input', renderChamada);

  document.getElementById('btnCarregarChamada').addEventListener('click', carregarChamada);
  document.getElementById('btnSalvarChamada').addEventListener('click', salvarChamada);
  document.getElementById('btnAtualizarAprovacoes').addEventListener('click', carregarAprovacoes);
  els.aprovacaoTurma.addEventListener('change', carregarAprovacoes);
  els.aprovacaoFiltro.addEventListener('change', renderAprovacoes);

  document.getElementById('btnFiltrarHistorico').addEventListener('click', carregarHistorico);
  document
    .getElementById('btnVerificarAlertas')
    .addEventListener('click', () => carregarAlertas(true));
  els.somenteAlertasAtivos.addEventListener('change', () => carregarAlertas(false));
}

popularSelects();
bindEvents();
carregarChamada();
renderAprovacoes();
carregarHistorico();
carregarAlertas(false);