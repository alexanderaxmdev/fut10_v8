/* =====================================================================
   FUT10 • GESTÃO ESPORTIVA (ES MODULE — API / BACKEND / POSTGRESQL)
   ===================================================================== */

const API_BASE = '/api/gestao-esportiva';

const SUBPAGE_TITLES = {
  turmas: 'Turmas e Horários',
  categorias: 'Categorias por Idade',
  matriculas: 'Matrículas e Situações',
  calendario: 'Calendário Esportivo',
  alertas: 'Situação e Alertas de Abandono'
};

const DIAS_SEMANA = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado'
};

let state = {
  categorias: [],
  turmas: [],
  horarios: [],
  matriculas: [],
  calendario: [],
  alertas: [],
  alunos: []
};

/* ------------------------- Autenticação e Fetch ------------------------- */

function getAuthToken() {
  if (window.__FUT10_TOKEN__) return window.__FUT10_TOKEN__;
  try {
    const sessao = JSON.parse(sessionStorage.getItem('fut10_sessao') || 'null');
    if (sessao?.token) return sessao.token;
  } catch {
    // Ignora erro de JSON
  }
  return sessionStorage.getItem('fut10_token') || '';
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { message: text } : null;
  }

  if (!response.ok) {
    const msg =
      (data && (data.mensagem || data.error || data.message)) ||
      `Erro na comunicação com o servidor (HTTP ${response.status}).`;
    throw new Error(msg);
  }

  return data;
}

/* ---------------------------- Utilitários ------------------------------- */

function cleanText(val) {
  return String(val ?? '').trim();
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatDateBr(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = String(isoDate).slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function formatHora(hora) {
  if (!hora) return '—';
  return String(hora).slice(0, 5);
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* --------------------- Feedback e Navegação ----------------------------- */

const feedbackBanner = document.getElementById('feedbackBanner');
let feedbackTimer = null;

function showFeedback(message, type = 'success') {
  feedbackBanner.textContent = message;
  feedbackBanner.className = `feedback-banner is-${type}`;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    feedbackBanner.className = 'feedback-banner is-hidden';
  }, 6000);
}

const subpageTitleEl = document.getElementById('subpageTitle');
const subnavButtons = Array.from(document.querySelectorAll('.subnav-btn'));
const subpageSections = Array.from(document.querySelectorAll('.subpage'));

function openSubpage(name) {
  if (!SUBPAGE_TITLES[name]) return;
  subpageTitleEl.textContent = SUBPAGE_TITLES[name];

  subnavButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.subpage === name);
  });

  subpageSections.forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `subpage-${name}`);
  });

  feedbackBanner.className = 'feedback-banner is-hidden';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

subnavButtons.forEach((btn) => {
  btn.addEventListener('click', () => openSubpage(btn.dataset.subpage));
});

/* ----------------------- Carregamento de Dados -------------------------- */

async function carregarDadosModulo() {
  try {
    const data = await apiRequest('/bootstrap');
    state.categorias = Array.isArray(data?.categorias) ? data.categorias : [];
    state.turmas = Array.isArray(data?.turmas) ? data.turmas : [];
    state.horarios = Array.isArray(data?.horarios) ? data.horarios : [];
    state.matriculas = Array.isArray(data?.matriculas) ? data.matriculas : [];
    state.calendario = Array.isArray(data?.calendario) ? data.calendario : [];
    state.alertas = Array.isArray(data?.alertas) ? data.alertas : [];
    state.alunos = Array.isArray(data?.alunos) ? data.alunos : [];
    renderAll();
  } catch (err) {
    renderAll();
    showFeedback(`Não foi possível carregar dados do servidor: ${err.message}`, 'error');
  }
}

/* ------------------------- KPIs e Selects ------------------------------- */

function renderKpis() {
  const turmasAtivas = state.turmas.filter((t) => t.status === 'ATIVA').length;
  const matriculasAtivas = state.matriculas.filter((m) => m.status === 'ATIVA').length;
  const alertasAtivos = state.alertas.filter((a) => a.ativo !== false).length;

  document.getElementById('kpiTurmasAtivas').textContent = String(turmasAtivas);
  document.getElementById('kpiMatriculasAtivas').textContent = String(matriculasAtivas);
  document.getElementById('kpiAlertasAtivos').textContent = String(alertasAtivos);
}

function populateSelects() {
  const catOptions = state.categorias
    .filter((c) => c.ativa !== false)
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nome)} (${escapeHtml(
          c.ano_inicial
        )}–${escapeHtml(c.ano_final)})</option>`
    )
    .join('');

  document.getElementById('turmaCategoriaSelect').innerHTML = catOptions
    ? `<option value="">Selecione a categoria</option>${catOptions}`
    : `<option value="">Nenhuma categoria ativa</option>`;

  const turmaOptions = state.turmas
    .map(
      (t) =>
        `<option value="${escapeHtml(t.id)}">${escapeHtml(t.nome)} (${escapeHtml(
          t.status
        )})</option>`
    )
    .join('');

  document.getElementById('horarioTurmaSelect').innerHTML = turmaOptions
    ? `<option value="">Selecione a turma</option>${turmaOptions}`
    : `<option value="">Nenhuma turma cadastrada</option>`;

  document.getElementById('matriculaTurmaSelect').innerHTML = turmaOptions
    ? `<option value="">Selecione a turma</option>${turmaOptions}`
    : `<option value="">Nenhuma turma cadastrada</option>`;

  const alunoOptions = state.alunos
    .map(
      (a) =>
        `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nome_completo)} (${escapeHtml(
          a.status
        )})</option>`
    )
    .join('');

  document.getElementById('matriculaAlunoSelect').innerHTML = alunoOptions
    ? `<option value="">Selecione o aluno</option>${alunoOptions}`
    : `<option value="">Nenhum aluno disponível</option>`;
}

/* ------------------- Subpágina 1: Turmas e Horários --------------------- */

const formTurma = document.getElementById('formTurma');

function resetFormTurma() {
  formTurma.reset();
  document.getElementById('turmaId').value = '';
  document.getElementById('turmaCapacidade').value = '20';
  document.getElementById('turmaStatus').value = 'ATIVA';
  document.getElementById('formTurmaTitulo').textContent = 'Nova Turma';
}

document.getElementById('btnLimparTurma').addEventListener('click', resetFormTurma);

formTurma.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = cleanText(document.getElementById('turmaId').value);
  const categoria_id = cleanText(document.getElementById('turmaCategoriaSelect').value);
  const nome = cleanText(document.getElementById('turmaNome').value);
  const capacidade = Number(document.getElementById('turmaCapacidade').value);
  const status = cleanText(document.getElementById('turmaStatus').value) || 'ATIVA';

  if (!categoria_id || !nome) {
    showFeedback('Selecione a categoria e informe o nome da turma.', 'error');
    return;
  }

  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 20) {
    showFeedback('A capacidade da turma deve ser um número inteiro entre 1 e 20.', 'error');
    return;
  }

  try {
    if (id) {
      await apiRequest(`/turmas/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ categoria_id, nome, capacidade, status })
      });
    } else {
      await apiRequest('/turmas', {
        method: 'POST',
        body: JSON.stringify({ categoria_id, nome, capacidade, status })
      });
    }

    resetFormTurma();
    await carregarDadosModulo();
    showFeedback(id ? 'Turma atualizada no banco!' : 'Turma cadastrada no banco!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('formHorario').addEventListener('submit', async (event) => {
  event.preventDefault();
  const turma_id = cleanText(document.getElementById('horarioTurmaSelect').value);
  const dia_semana = Number(document.getElementById('horarioDiaSemana').value);
  const hora_inicio = cleanText(document.getElementById('horarioInicio').value);
  const hora_fim = cleanText(document.getElementById('horarioFim').value);

  if (!turma_id || !hora_inicio || !hora_fim) {
    showFeedback('Preencha turma, hora de início e hora de fim.', 'error');
    return;
  }

  if (hora_inicio >= hora_fim) {
    showFeedback('A hora de início deve ser anterior à hora de fim.', 'error');
    return;
  }

  try {
    await apiRequest(`/turmas/${encodeURIComponent(turma_id)}/horarios`, {
      method: 'POST',
      body: JSON.stringify({ dia_semana, hora_inicio, hora_fim, ativo: true })
    });

    document.getElementById('formHorario').reset();
    await carregarDadosModulo();
    showFeedback('Horário salvo para a turma!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderTurmas() {
  const container = document.getElementById('listaTurmasContainer');
  if (!state.turmas.length) {
    container.innerHTML = `<div class="empty-state">Nenhuma turma cadastrada ainda.</div>`;
    return;
  }

  container.innerHTML = state.turmas
    .map((turma) => {
      const cat = state.categorias.find((c) => c.id === turma.categoria_id);
      const ativasCount = state.matriculas.filter(
        (m) => m.turma_id === turma.id && m.status === 'ATIVA'
      ).length;
      const horariosTurma = state.horarios.filter(
        (h) => h.turma_id === turma.id && h.ativo !== false
      );

      const horariosPills = horariosTurma.length
        ? horariosTurma
            .map(
              (h) =>
                `<span class="meta-pill">${escapeHtml(
                  DIAS_SEMANA[h.dia_semana] ?? `Dia ${h.dia_semana}`
                )}: ${formatHora(h.hora_inicio)}–${formatHora(h.hora_fim)}</span>`
            )
            .join('')
        : `<span class="meta-pill">Sem horários cadastrados</span>`;

      return `
        <article class="item-card ${turma.status === 'ATIVA' ? '' : 'is-inactive'}">
          <div class="item-card-top">
            <div>
              <h4 class="item-title">${escapeHtml(turma.nome)}</h4>
              <p class="item-subtitle">
                Categoria: ${escapeHtml(cat?.nome || '—')} • Vagas: ${ativasCount}/${escapeHtml(
                  turma.capacidade
                )}
              </p>
            </div>
            <span class="badge ${
              turma.status === 'ATIVA' ? 'badge-ativo' : 'badge-inativo'
            }">${escapeHtml(turma.status)}</span>
          </div>

          <div class="item-meta">${horariosPills}</div>

          <div class="item-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-turma" data-id="${escapeHtml(
              turma.id
            )}">
              Editar Turma
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaTurmasContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action="editar-turma"]');
  if (!btn) return;
  const turma = state.turmas.find((t) => t.id === btn.dataset.id);
  if (!turma) return;

  document.getElementById('turmaId').value = turma.id;
  document.getElementById('formTurmaTitulo').textContent = `Editar Turma: ${turma.nome}`;
  document.getElementById('turmaCategoriaSelect').value = turma.categoria_id;
  document.getElementById('turmaNome').value = turma.nome;
  document.getElementById('turmaCapacidade').value = turma.capacidade;
  document.getElementById('turmaStatus').value = turma.status;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ----------------------- Subpágina 2: Categorias ------------------------ */

const formCategoria = document.getElementById('formCategoria');

function resetFormCategoria() {
  formCategoria.reset();
  document.getElementById('categoriaId').value = '';
  document.getElementById('categoriaAtiva').value = 'true';
  document.getElementById('formCategoriaTitulo').textContent = 'Nova Categoria';
}

document.getElementById('btnLimparCategoria').addEventListener('click', resetFormCategoria);

formCategoria.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = cleanText(document.getElementById('categoriaId').value);
  const nome = cleanText(document.getElementById('categoriaNome').value);
  const ano_inicial = Number(document.getElementById('categoriaAnoInicial').value);
  const ano_final = Number(document.getElementById('categoriaAnoFinal').value);
  const idadeMinRaw = cleanText(document.getElementById('categoriaIdadeMin').value);
  const idadeMaxRaw = cleanText(document.getElementById('categoriaIdadeMax').value);
  const ativa = document.getElementById('categoriaAtiva').value === 'true';

  if (!nome || !Number.isInteger(ano_inicial) || !Number.isInteger(ano_final)) {
    showFeedback('Informe o nome e os anos inicial e final da categoria.', 'error');
    return;
  }

  if (ano_inicial > ano_final) {
    showFeedback('O ano inicial não pode ser maior que o ano final.', 'error');
    return;
  }

  const idade_minima = idadeMinRaw === '' ? null : Number(idadeMinRaw);
  const idade_maxima = idadeMaxRaw === '' ? null : Number(idadeMaxRaw);

  if (
    idade_minima !== null &&
    idade_maxima !== null &&
    (!Number.isInteger(idade_minima) || !Number.isInteger(idade_maxima) || idade_minima > idade_maxima)
  ) {
    showFeedback('Verifique as idades mínima e máxima da categoria.', 'error');
    return;
  }

  try {
    const payload = { nome, ano_inicial, ano_final, idade_minima, idade_maxima, ativa };
    if (id) {
      await apiRequest(`/categorias/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      await apiRequest('/categorias', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }

    resetFormCategoria();
    await carregarDadosModulo();
    showFeedback(id ? 'Categoria atualizada!' : 'Categoria cadastrada!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderCategorias() {
  const container = document.getElementById('listaCategoriasContainer');
  if (!state.categorias.length) {
    container.innerHTML = `<div class="empty-state">Nenhuma categoria cadastrada ainda.</div>`;
    return;
  }

  container.innerHTML = state.categorias
    .map((cat) => {
      const idadeTexto =
        cat.idade_minima !== null || cat.idade_maxima !== null
          ? ` • Idade: ${cat.idade_minima ?? '—'} a ${cat.idade_maxima ?? '—'} anos`
          : '';
      return `
        <article class="item-card ${cat.ativa === false ? 'is-inactive' : ''}">
          <div class="item-card-top">
            <div>
              <h4 class="item-title">${escapeHtml(cat.nome)}</h4>
              <p class="item-subtitle">
                Nascimento: ${escapeHtml(cat.ano_inicial)} a ${escapeHtml(
                  cat.ano_final
                )}${escapeHtml(idadeTexto)}
              </p>
            </div>
            <span class="badge ${
              cat.ativa === false ? 'badge-inativo' : 'badge-ativo'
            }">${cat.ativa === false ? 'INATIVA' : 'ATIVA'}</span>
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-cat" data-id="${escapeHtml(
              cat.id
            )}">
              Editar
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaCategoriasContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action="editar-cat"]');
  if (!btn) return;
  const cat = state.categorias.find((c) => c.id === btn.dataset.id);
  if (!cat) return;

  document.getElementById('categoriaId').value = cat.id;
  document.getElementById('formCategoriaTitulo').textContent = `Editar Categoria: ${cat.nome}`;
  document.getElementById('categoriaNome').value = cat.nome;
  document.getElementById('categoriaAnoInicial').value = cat.ano_inicial;
  document.getElementById('categoriaAnoFinal').value = cat.ano_final;
  document.getElementById('categoriaIdadeMin').value = cat.idade_minima ?? '';
  document.getElementById('categoriaIdadeMax').value = cat.idade_maxima ?? '';
  document.getElementById('categoriaAtiva').value = String(cat.ativa !== false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ----------------------- Subpágina 3: Matrículas ------------------------ */

const formMatricula = document.getElementById('formMatricula');
const matriculaStatusEl = document.getElementById('matriculaStatus');
const matriculaSituacaoTempEl = document.getElementById('matriculaSituacaoTemp');
const blocoMotivoStatus = document.getElementById('blocoMotivoStatus');
const blocoSituacaoTemporaria = document.getElementById('blocoSituacaoTemporaria');

function atualizarVisibilidadeCamposMatricula() {
  blocoMotivoStatus.classList.toggle('is-hidden', matriculaStatusEl.value === 'ATIVA');
  blocoSituacaoTemporaria.classList.toggle('is-hidden', matriculaSituacaoTempEl.value === 'NORMAL');
}

matriculaStatusEl.addEventListener('change', atualizarVisibilidadeCamposMatricula);
matriculaSituacaoTempEl.addEventListener('change', atualizarVisibilidadeCamposMatricula);

function resetFormMatricula() {
  formMatricula.reset();
  document.getElementById('matriculaId').value = '';
  document.getElementById('matriculaStatus').value = 'ATIVA';
  document.getElementById('matriculaDataInicio').value = todayIso();
  document.getElementById('matriculaSituacaoTemp').value = 'NORMAL';
  document.getElementById('formMatriculaTitulo').textContent = 'Nova Matrícula';
  atualizarVisibilidadeCamposMatricula();
}

document.getElementById('btnLimparMatricula').addEventListener('click', resetFormMatricula);

formMatricula.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = cleanText(document.getElementById('matriculaId').value);
  const aluno_id = cleanText(document.getElementById('matriculaAlunoSelect').value);
  const turma_id = cleanText(document.getElementById('matriculaTurmaSelect').value);
  const status = cleanText(matriculaStatusEl.value) || 'ATIVA';
  const data_inicio = cleanText(document.getElementById('matriculaDataInicio').value);
  const data_fim = cleanText(document.getElementById('matriculaDataFim').value) || null;
  const motivo_status = cleanText(document.getElementById('matriculaMotivoStatus').value) || null;
  const situacao_temporaria = cleanText(matriculaSituacaoTempEl.value) || 'NORMAL';
  const lesao_na_escolinha = document.getElementById('matriculaLesaoEscolinha').checked;
  const situacao_inicio = cleanText(document.getElementById('matriculaSituacaoInicio').value) || null;
  const diasRaw = cleanText(document.getElementById('matriculaSituacaoDias').value);
  const situacao_dias = diasRaw === '' ? null : Number(diasRaw);
  const observacao_situacao =
    cleanText(document.getElementById('matriculaObservacaoSituacao').value) || null;

  if (!aluno_id || !turma_id || !data_inicio) {
    showFeedback('Selecione o aluno, a turma e a data de início.', 'error');
    return;
  }

  if (status !== 'ATIVA' && !motivo_status) {
    showFeedback('Informe o motivo quando o status da matrícula não for ATIVA.', 'error');
    return;
  }

  if (situacao_temporaria !== 'NORMAL') {
    if (!situacao_inicio || !situacao_dias || situacao_dias < 1) {
      showFeedback('Para AFASTADO ou SUSPENSO, informe data de início e quantidade de dias (> 0).', 'error');
      return;
    }
  }

  const payload = {
    aluno_id,
    turma_id,
    status,
    data_inicio,
    data_fim,
    motivo_status,
    situacao_temporaria,
    lesao_na_escolinha,
    situacao_inicio,
    situacao_dias,
    observacao_situacao
  };

  try {
    if (id) {
      await apiRequest(`/matriculas/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      await apiRequest('/matriculas', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }

    resetFormMatricula();
    await carregarDadosModulo();
    showFeedback(id ? 'Matrícula atualizada!' : 'Matrícula registrada!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderMatriculas() {
  const container = document.getElementById('listaMatriculasContainer');
  if (!state.matriculas.length) {
    container.innerHTML = `<div class="empty-state">Nenhuma matrícula cadastrada ainda.</div>`;
    return;
  }

  container.innerHTML = state.matriculas
    .map((m) => {
      const aluno = state.alunos.find((a) => a.id === m.aluno_id);
      const turma = state.turmas.find((t) => t.id === m.turma_id);
      const isAtiva = m.status === 'ATIVA';

      return `
        <article class="item-card ${isAtiva ? '' : 'is-inactive'}">
          <div class="item-card-top">
            <div>
              <h4 class="item-title">${escapeHtml(aluno?.nome_completo || 'Aluno')}</h4>
              <p class="item-subtitle">
                Turma: ${escapeHtml(turma?.nome || '—')} • Início: ${formatDateBr(m.data_inicio)}
              </p>
            </div>
            <span class="badge ${isAtiva ? 'badge-ativo' : 'badge-inativo'}">${escapeHtml(
              m.status
            )}</span>
          </div>

          <div class="item-meta">
            <span class="meta-pill">Situação: ${escapeHtml(m.situacao_temporaria || 'NORMAL')}</span>
            ${
              m.situacao_temporaria && m.situacao_temporaria !== 'NORMAL'
                ? `<span class="meta-pill">${escapeHtml(m.situacao_dias)} dia(s) desde ${formatDateBr(
                    m.situacao_inicio
                  )}</span>`
                : ''
            }
            ${
              m.lesao_na_escolinha
                ? `<span class="badge badge-gold">Lesão na escolinha</span>`
                : ''
            }
            ${
              m.motivo_status
                ? `<span class="meta-pill">Motivo: ${escapeHtml(m.motivo_status)}</span>`
                : ''
            }
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-mat" data-id="${escapeHtml(
              m.id
            )}">
              Editar Matrícula
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaMatriculasContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action="editar-mat"]');
  if (!btn) return;
  const m = state.matriculas.find((item) => item.id === btn.dataset.id);
  if (!m) return;

  document.getElementById('matriculaId').value = m.id;
  document.getElementById('formMatriculaTitulo').textContent = 'Editar Matrícula';
  document.getElementById('matriculaAlunoSelect').value = m.aluno_id;
  document.getElementById('matriculaTurmaSelect').value = m.turma_id;
  matriculaStatusEl.value = m.status;
  document.getElementById('matriculaDataInicio').value = String(m.data_inicio || '').slice(0, 10);
  document.getElementById('matriculaDataFim').value = String(m.data_fim || '').slice(0, 10);
  document.getElementById('matriculaMotivoStatus').value = m.motivo_status || '';
  matriculaSituacaoTempEl.value = m.situacao_temporaria || 'NORMAL';
  document.getElementById('matriculaLesaoEscolinha').checked = Boolean(m.lesao_na_escolinha);
  document.getElementById('matriculaSituacaoInicio').value = String(m.situacao_inicio || '').slice(
    0,
    10
  );
  document.getElementById('matriculaSituacaoDias').value = m.situacao_dias ?? '';
  document.getElementById('matriculaObservacaoSituacao').value = m.observacao_situacao || '';
  atualizarVisibilidadeCamposMatricula();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ----------------------- Subpágina 4: Calendário ------------------------ */

const formCalendario = document.getElementById('formCalendario');
const calendarioTipoEl = document.getElementById('calendarioTipo');

calendarioTipoEl.addEventListener('change', () => {
  if (calendarioTipoEl.value === 'RECESSO') {
    document.getElementById('calendarioCobraMensalidade').checked = false;
    document.getElementById('calendarioGeraAtraso').checked = false;
  }
});

function resetFormCalendario() {
  formCalendario.reset();
  document.getElementById('calendarioId').value = '';
  document.getElementById('calendarioCobraMensalidade').checked = true;
  document.getElementById('calendarioGeraAtraso').checked = true;
  document.getElementById('formCalendarioTitulo').textContent = 'Novo Evento / Período no Calendário';
}

document.getElementById('btnLimparCalendario').addEventListener('click', resetFormCalendario);

formCalendario.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = cleanText(document.getElementById('calendarioId').value);
  const tipo = cleanText(calendarioTipoEl.value);
  const data_inicial = cleanText(document.getElementById('calendarioDataInicial').value);
  const data_final = cleanText(document.getElementById('calendarioDataFinal').value);
  const descricao = cleanText(document.getElementById('calendarioDescricao').value) || null;
  const cobra_mensalidade = document.getElementById('calendarioCobraMensalidade').checked;
  const gera_atraso = document.getElementById('calendarioGeraAtraso').checked;
  const mes_recesso = document.getElementById('calendarioMesRecesso').checked;

  if (!tipo || !data_inicial || !data_final) {
    showFeedback('Informe tipo, data inicial e data final.', 'error');
    return;
  }

  if (data_final < data_inicial) {
    showFeedback('A data final não pode ser anterior à data inicial.', 'error');
    return;
  }

  const payload = {
    tipo,
    data_inicial,
    data_final,
    descricao,
    cobra_mensalidade,
    gera_atraso,
    mes_recesso
  };

  try {
    if (id) {
      await apiRequest(`/calendario/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      await apiRequest('/calendario', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }

    resetFormCalendario();
    await carregarDadosModulo();
    showFeedback(id ? 'Evento do calendário atualizado!' : 'Evento adicionado ao calendário!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderCalendario() {
  const container = document.getElementById('listaCalendarioContainer');
  if (!state.calendario.length) {
    container.innerHTML = `<div class="empty-state">Nenhum período ou feriado cadastrado.</div>`;
    return;
  }

  container.innerHTML = state.calendario
    .map(
      (item) => `
      <article class="item-card">
        <div class="item-card-top">
          <div>
            <h4 class="item-title">${escapeHtml(item.descricao || item.tipo)}</h4>
            <p class="item-subtitle">
              ${formatDateBr(item.data_inicial)} até ${formatDateBr(item.data_final)}
            </p>
          </div>
          <span class="badge badge-ativo">${escapeHtml(item.tipo)}</span>
        </div>

        <div class="item-meta">
          <span class="meta-pill">${
            item.cobra_mensalidade ? 'Cobra mensalidade' : 'Sem cobrança'
          }</span>
          <span class="meta-pill">${
            item.gera_atraso ? 'Conta dias úteis/atraso' : 'Não gera atraso'
          }</span>
          ${item.mes_recesso ? `<span class="badge badge-gold">Mês de recesso</span>` : ''}
        </div>
      </article>
    `
    )
    .join('');
}

/* --------------- Subpágina 5: Situação e Alertas de Abandono ----------- */

document.getElementById('btnRecalcularAlertas').addEventListener('click', async () => {
  try {
    await apiRequest('/alertas-abandono/recalcular', { method: 'POST' });
    await carregarDadosModulo();
    showFeedback('Verificação de faltas consecutivas concluída.');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderAlertasESituacao() {
  const alertasContainer = document.getElementById('listaAlertasContainer');
  const alertasAtivos = state.alertas.filter((a) => a.ativo !== false);

  if (!alertasAtivos.length) {
    alertasContainer.innerHTML = `<div class="empty-state">Nenhum alerta ativo de risco de abandono no momento.</div>`;
  } else {
    alertasContainer.innerHTML = alertasAtivos
      .map((alerta) => {
        const aluno = state.alunos.find((a) => a.id === alerta.aluno_id);
        return `
          <article class="item-card is-alert">
            <div class="item-card-top">
              <div>
                <h4 class="item-title">${escapeHtml(alerta.aluno_nome || aluno?.nome_completo || 'Aluno')}</h4>
                <p class="item-subtitle">
                  ${escapeHtml(alerta.faltas_consecutivas)} faltas seguidas • Última falta: ${formatDateBr(
                    alerta.data_ultima_falta
                  )}
                </p>
              </div>
              <span class="badge badge-alerta">ALERTA ATIVO</span>
            </div>

            <div class="item-actions">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                data-action="resolver-alerta"
                data-id="${escapeHtml(alerta.id)}"
              >
                Marcar como Resolvido
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  const situacaoContainer = document.getElementById('listaSituacaoMatriculasContainer');
  if (!state.matriculas.length) {
    situacaoContainer.innerHTML = `<div class="empty-state">Nenhuma matrícula para exibir situação.</div>`;
    return;
  }

  situacaoContainer.innerHTML = state.matriculas
    .map((m) => {
      const aluno = state.alunos.find((a) => a.id === m.aluno_id);
      const turma = state.turmas.find((t) => t.id === m.turma_id);

      let regraCobranca = 'Regra normal';
      if (m.status === 'ATIVA' && m.situacao_temporaria === 'AFASTADO' && m.lesao_na_escolinha) {
        regraCobranca = 'Isento por lesão na escolinha';
      } else if (
        m.status === 'ATIVA' &&
        (m.situacao_temporaria === 'AFASTADO' || m.situacao_temporaria === 'SUSPENSO')
      ) {
        regraCobranca = 'Cobra normalmente';
      }

      return `
        <article class="item-card ${m.status === 'ATIVA' ? '' : 'is-inactive'}">
          <div class="item-card-top">
            <div>
              <h4 class="item-title">${escapeHtml(aluno?.nome_completo || 'Aluno')}</h4>
              <p class="item-subtitle">
                Turma: ${escapeHtml(turma?.nome || '—')} • Status: ${escapeHtml(m.status)}
              </p>
            </div>
            <span class="badge ${
              m.situacao_temporaria && m.situacao_temporaria !== 'NORMAL'
                ? 'badge-gold'
                : 'badge-ativo'
            }">${escapeHtml(m.situacao_temporaria || 'NORMAL')}</span>
          </div>

          <div class="item-meta">
            <span class="meta-pill">Cobrança: ${escapeHtml(regraCobranca)}</span>
            ${
              m.situacao_dias
                ? `<span class="meta-pill">${escapeHtml(m.situacao_dias)} dia(s)</span>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaAlertasContainer').addEventListener('click', async (event) => {
  const btn = event.target.closest('button[data-action="resolver-alerta"]');
  if (!btn) return;
  try {
    await apiRequest(`/alertas-abandono/${encodeURIComponent(btn.dataset.id)}/resolver`, {
      method: 'POST'
    });
    await carregarDadosModulo();
    showFeedback('Alerta de abandono marcado como resolvido!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

/* ------------------------------ Inicialização --------------------------- */

document.getElementById('btnAtualizarDados').addEventListener('click', async () => {
  await carregarDadosModulo();
  showFeedback('Dados atualizados do servidor.');
});

function renderAll() {
  renderKpis();
  populateSelects();
  renderTurmas();
  renderCategorias();
  renderMatriculas();
  renderCalendario();
  renderAlertasESituacao();
}

document.getElementById('matriculaDataInicio').value = todayIso();
atualizarVisibilidadeCamposMatricula();
renderAll();
carregarDadosModulo();