/* =====================================================================
   FUT10 • ALUNOS E FAMÍLIAS (ES MODULE — API / BACKEND / POSTGRESQL)
   ===================================================================== */

const API_BASE = '/api/alunos-familias';

const SUBPAGE_TITLES = {
  lista: 'Lista de Alunos',
  'cadastro-aluno': 'Cadastro de Alunos',
  responsaveis: 'Cadastro de Responsáveis',
  familias: 'Famílias e Irmãos',
  ficha: 'Ficha Individual do Aluno'
};

let state = {
  alunos: [],
  responsaveis: [],
  aluno_responsavel: [],
  familias: [],
  familia_aluno: [],
  ficha_complementar: null
};

let selectedFichaAlunoId = '';

// =====================================================================
// CAMADA DE COMUNICAÇÃO COM A API (BACKEND -> POSTGRESQL)
// =====================================================================

function getAuthToken() {
  return window.__FUT10_TOKEN__ || sessionStorage.getItem('fut10_token') || '';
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
      (data && (data.error || data.message)) ||
      `Erro na comunicação com o servidor (HTTP ${response.status}).`;
    throw new Error(msg);
  }

  return data;
}

// =====================================================================
// UTILITÁRIOS DE FORMATAÇÃO E VALIDAÇÃO
// =====================================================================

function uuid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function onlyDigits(value) {
  return String(value || '').replace(/\D+/g, '');
}

function cleanText(value) {
  return String(value ?? '').trim();
}

function formatCpf(cpf) {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return cpf || '';
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

function formatDateBr(isoDate) {
  if (!isoDate) return '—';
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function calcAge(isoDate) {
  if (!isoDate) return null;
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanText(email));
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// =====================================================================
// MÁSCARAS DE ENTRADA (CPF, RG, TELEFONE, DATA, CEP)
// =====================================================================

function maskCpf(value) {
  return onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function maskRg(value) {
  const clean = String(value || '')
    .replace(/[^0-9Xx]/g, '')
    .toUpperCase()
    .slice(0, 9);
  return clean
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})([0-9X])$/, '.$1-$2');
}

function maskTelefone(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2');
}

function maskDataBr(value) {
  return onlyDigits(value)
    .slice(0, 8)
    .replace(/(\d{2})(\d)/, '$1/$2')
    .replace(/(\d{2})(\d)/, '$1/$2');
}

function maskCep(value) {
  return onlyDigits(value)
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, '$1-$2');
}

function bindMask(selector, maskFn) {
  document.querySelectorAll(selector).forEach((input) => {
    if (input.dataset.maskBound === 'true') {
      if (input.value) input.value = maskFn(input.value);
      return;
    }
    input.dataset.maskBound = 'true';
    input.addEventListener('input', () => {
      input.value = maskFn(input.value);
    });
    if (input.value) {
      input.value = maskFn(input.value);
    }
  });
}

function applyInputMasks() {
  bindMask('[data-mask="cpf"], #alunoCpf, #respCpf', maskCpf);
  bindMask('[data-mask="rg"]', maskRg);
  bindMask('[data-mask="telefone"], #alunoTelefoneEmergencia, #respTelefone', maskTelefone);
  bindMask('[data-mask="data"]', maskDataBr);
  bindMask('[data-mask="cep"]', maskCep);
}

// =====================================================================
// FEEDBACK E NAVEGAÇÃO ENTRE SUBPÁGINAS
// =====================================================================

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
  if (name === 'ficha' && selectedFichaAlunoId) {
    loadFichaComplementar(selectedFichaAlunoId);
  }
}

subnavButtons.forEach((btn) => {
  btn.addEventListener('click', () => openSubpage(btn.dataset.subpage));
});

// =====================================================================
// CONSULTAS REAIS AO BACKEND
// =====================================================================

async function carregarDadosModulo() {
  try {
    const data = await apiRequest('/bootstrap');
    state.alunos = Array.isArray(data?.alunos) ? data.alunos : [];
    state.responsaveis = Array.isArray(data?.responsaveis) ? data.responsaveis : [];
    state.aluno_responsavel = Array.isArray(data?.aluno_responsavel) ? data.aluno_responsavel : [];
    state.familias = Array.isArray(data?.familias) ? data.familias : [];
    state.familia_aluno = Array.isArray(data?.familia_aluno) ? data.familia_aluno : [];

    if (!selectedFichaAlunoId && state.alunos[0]?.id) {
      selectedFichaAlunoId = state.alunos[0].id;
    }

    renderAll();
    if (selectedFichaAlunoId) {
      await loadFichaComplementar(selectedFichaAlunoId);
    }
  } catch (err) {
    renderAll();
    showFeedback(
      `Não foi possível carregar dados do servidor: ${err.message}`,
      'error'
    );
  }
}

async function loadFichaComplementar(alunoId) {
  if (!alunoId) {
    state.ficha_complementar = null;
    renderFichaIndividual();
    return;
  }
  try {
    const ficha = await apiRequest(`/alunos/${encodeURIComponent(alunoId)}/ficha`);
    state.ficha_complementar = ficha;
  } catch {
    state.ficha_complementar = null;
  }
  renderFichaIndividual();
}

function getIrmaosDoAluno(alunoId) {
  const familiasDoAluno = new Set(
    state.familia_aluno
      .filter((fa) => fa.aluno_id === alunoId && fa.ativo)
      .map((fa) => fa.familia_id)
  );

  const responsaveisDoAluno = new Set(
    state.aluno_responsavel
      .filter((ar) => ar.aluno_id === alunoId && ar.ativo)
      .map((ar) => ar.responsavel_id)
  );

  const irmaoIds = new Set();

  state.familia_aluno.forEach((fa) => {
    if (fa.ativo && fa.aluno_id !== alunoId && familiasDoAluno.has(fa.familia_id)) {
      irmaoIds.add(fa.aluno_id);
    }
  });

  state.aluno_responsavel.forEach((ar) => {
    if (ar.ativo && ar.aluno_id !== alunoId && responsaveisDoAluno.has(ar.responsavel_id)) {
      irmaoIds.add(ar.aluno_id);
    }
  });

  return state.alunos.filter((a) => irmaoIds.has(a.id));
}

function temDescontoIrmao(aluno) {
  if (!aluno || aluno.status !== 'ATIVO') return false;
  if (typeof aluno.elegivel_desconto_irmao === 'boolean') {
    return aluno.elegivel_desconto_irmao;
  }
  return getIrmaosDoAluno(aluno.id).some((irmao) => irmao.status === 'ATIVO');
}

// =====================================================================
// RENDERIZAÇÃO DE KPIs, SELECTS E SUBPÁGINAS
// =====================================================================

function renderKpis() {
  const ativos = state.alunos.filter((a) => a.status === 'ATIVO').length;
  const inativos = state.alunos.filter((a) => a.status === 'INATIVO').length;
  document.getElementById('kpiAlunosAtivos').textContent = String(ativos);
  document.getElementById('kpiAlunosInativos').textContent = String(inativos);
  document.getElementById('kpiFamilias').textContent = String(state.familias.length);
}

function populateSelects() {
  const familiaInicial = document.getElementById('alunoFamiliaInicial');
  const famSelect = document.getElementById('famAlunoFamiliaSelect');
  const famOptions = state.familias
    .map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.nome)}</option>`)
    .join('');

  familiaInicial.innerHTML = `<option value="">Sem família vinculada agora</option>${famOptions}`;
  famSelect.innerHTML = famOptions
    ? `<option value="">Selecione uma família</option>${famOptions}`
    : `<option value="">Nenhuma família cadastrada</option>`;

  const respInicial = document.getElementById('alunoResponsavelInicial');
  const vincResp = document.getElementById('vincResponsavelSelect');
  const respOptions = state.responsaveis
    .map(
      (r) =>
        `<option value="${escapeHtml(r.id)}">${escapeHtml(r.nome)} (${formatCpf(r.cpf)})</option>`
    )
    .join('');

  respInicial.innerHTML = `<option value="">Sem responsável vinculado agora</option>${respOptions}`;
  vincResp.innerHTML = respOptions
    ? `<option value="">Selecione um responsável</option>${respOptions}`
    : `<option value="">Nenhum responsável cadastrado</option>`;

  const alunoOptions = state.alunos
    .map(
      (a) =>
        `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nome_completo)} (${escapeHtml(
          a.status
        )})</option>`
    )
    .join('');

  document.getElementById('vincAlunoSelect').innerHTML = alunoOptions
    ? `<option value="">Selecione um aluno</option>${alunoOptions}`
    : `<option value="">Nenhum aluno cadastrado</option>`;

  document.getElementById('famAlunoAlunoSelect').innerHTML = alunoOptions
    ? `<option value="">Selecione um aluno</option>${alunoOptions}`
    : `<option value="">Nenhum aluno cadastrado</option>`;

  const fichaSelect = document.getElementById('fichaAlunoSelect');
  if (!state.alunos.length) {
    selectedFichaAlunoId = '';
    fichaSelect.innerHTML = `<option value="">Nenhum aluno cadastrado</option>`;
  } else {
    if (!state.alunos.some((a) => a.id === selectedFichaAlunoId)) {
      selectedFichaAlunoId = state.alunos[0].id;
    }
    fichaSelect.innerHTML = state.alunos
      .map(
        (a) =>
          `<option value="${escapeHtml(a.id)}" ${
            a.id === selectedFichaAlunoId ? 'selected' : ''
          }>${escapeHtml(a.nome_completo)}</option>`
      )
      .join('');
  }
}

function renderListaAlunos() {
  const busca = cleanText(document.getElementById('buscaAlunoInput').value).toLowerCase();
  const buscaDigits = onlyDigits(busca);
  const statusFiltro = document.getElementById('filtroStatusAluno').value;
  const container = document.getElementById('listaAlunosContainer');

  const filtrados = state.alunos.filter((aluno) => {
    if (statusFiltro !== 'TODOS' && aluno.status !== statusFiltro) return false;
    if (!busca) return true;
    const matchNome = String(aluno.nome_completo || '').toLowerCase().includes(busca);
    const matchCpf = buscaDigits.length > 0 && onlyDigits(aluno.cpf).includes(buscaDigits);
    return matchNome || matchCpf;
  });

  if (!filtrados.length) {
    container.innerHTML = `
      <div class="empty-state">
        Nenhum aluno encontrado no banco de dados com os filtros atuais.
      </div>
    `;
    return;
  }

  container.innerHTML = filtrados
    .map((aluno) => {
      const idade = calcAge(aluno.data_nascimento);
      const irmaoDesconto = temDescontoIrmao(aluno);
      const isAtivo = aluno.status === 'ATIVO';

      return `
        <article class="item-card ${isAtivo ? '' : 'is-inactive'}">
          <div class="item-card-top">
            <div>
              <h3 class="item-title">${escapeHtml(aluno.nome_completo)}</h3>
              <p class="item-subtitle">
                CPF: ${formatCpf(aluno.cpf)} • Nasc.: ${formatDateBr(aluno.data_nascimento)}${
                  idade !== null ? ` (${idade} anos)` : ''
                }
              </p>
            </div>
            <span class="badge ${isAtivo ? 'badge-ativo' : 'badge-inativo'}">${escapeHtml(
              aluno.status
            )}</span>
          </div>

          <div class="item-meta">
            ${aluno.pe_dominante ? `<span class="meta-pill">Pé: ${escapeHtml(aluno.pe_dominante)}</span>` : ''}
            ${
              aluno.habilidade_estrelas
                ? `<span class="meta-pill">${'★'.repeat(Number(aluno.habilidade_estrelas))} (${Number(
                    aluno.habilidade_estrelas
                  )}/5)</span>`
                : ''
            }
            ${
              irmaoDesconto
                ? `<span class="badge badge-gold">Elegível desconto irmão</span>`
                : ''
            }
            <span class="meta-pill">Emergência: ${escapeHtml(
              maskTelefone(aluno.telefone_emergencia)
            )}</span>
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="ficha" data-id="${escapeHtml(
              aluno.id
            )}">
              Ver Ficha
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-aluno" data-id="${escapeHtml(
              aluno.id
            )}">
              Editar
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('buscaAlunoInput').addEventListener('input', renderListaAlunos);
document.getElementById('filtroStatusAluno').addEventListener('change', renderListaAlunos);
document.getElementById('btnIrNovoAluno').addEventListener('click', () => {
  resetFormAluno();
  openSubpage('cadastro-aluno');
});

document.getElementById('listaAlunosContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'ficha') {
    selectedFichaAlunoId = id;
    openSubpage('ficha');
  } else if (action === 'editar-aluno') {
    loadAlunoIntoForm(id);
    openSubpage('cadastro-aluno');
  }
});

// =====================================================================
// SUBPÁGINA 2: CADASTRO / EDIÇÃO DE ALUNO (POST / PUT -> API)
// =====================================================================

const formAluno = document.getElementById('formAluno');
const blocoRelacionamentoInicial = document.getElementById('blocoRelacionamentoInicial');
const alunoResponsavelInicial = document.getElementById('alunoResponsavelInicial');

const alunoFotoArquivo = document.getElementById('alunoFotoArquivo');
const alunoFotoPreview = document.getElementById('alunoFotoPreview');
let fotoPreviewObjectUrl = null;

function setFotoPreview(src) {
  if (fotoPreviewObjectUrl) {
    URL.revokeObjectURL(fotoPreviewObjectUrl);
    fotoPreviewObjectUrl = null;
  }
  if (src) {
    alunoFotoPreview.src = src;
    alunoFotoPreview.style.display = 'block';
  } else {
    alunoFotoPreview.removeAttribute('src');
    alunoFotoPreview.style.display = 'none';
  }
}

alunoFotoArquivo.addEventListener('change', () => {
  const file = alunoFotoArquivo.files?.[0];
  if (!file) {
    const fotoAtual = cleanText(document.getElementById('alunoFotoUrl').value);
    setFotoPreview(fotoAtual || null);
    return;
  }
  fotoPreviewObjectUrl = URL.createObjectURL(file);
  setFotoPreview(fotoPreviewObjectUrl);
});

alunoResponsavelInicial.addEventListener('change', () => {
  blocoRelacionamentoInicial.classList.toggle('is-hidden', !alunoResponsavelInicial.value);
});

function resetFormAluno() {
  formAluno.reset();
  document.getElementById('alunoId').value = '';
  document.getElementById('alunoStatus').value = 'ATIVO';
  document.getElementById('alunoFotoArquivo').value = '';
  document.getElementById('alunoFotoUrl').value = '';
  setFotoPreview(null);
  document.getElementById('formAlunoTitulo').textContent = 'Cadastrar Novo Aluno';
  blocoRelacionamentoInicial.classList.add('is-hidden');
  applyInputMasks();
}

document.getElementById('btnCancelarEdicaoAluno').addEventListener('click', () => {
  resetFormAluno();
  showFeedback('Formulário de aluno limpo.');
});

function loadAlunoIntoForm(alunoId) {
  const aluno = state.alunos.find((a) => a.id === alunoId);
  if (!aluno) return;

  document.getElementById('alunoId').value = aluno.id;
  document.getElementById('formAlunoTitulo').textContent = `Editar Aluno: ${aluno.nome_completo}`;
  document.getElementById('alunoNomeCompleto').value = aluno.nome_completo;
  document.getElementById('alunoDataNascimento').value = String(aluno.data_nascimento || '').slice(
    0,
    10
  );
  document.getElementById('alunoCpf').value = maskCpf(aluno.cpf);
  document.getElementById('alunoFotoArquivo').value = '';
  document.getElementById('alunoFotoUrl').value = aluno.foto_url || '';
  setFotoPreview(aluno.foto_url || null);
  document.getElementById('alunoEndereco').value = aluno.endereco;
  document.getElementById('alunoContatoEmergencia').value = aluno.contato_emergencia;
  document.getElementById('alunoTelefoneEmergencia').value = maskTelefone(
    aluno.telefone_emergencia
  );
  document.getElementById('alunoInformacoesSaude').value = aluno.informacoes_saude;
  document.getElementById('alunoPeDominante').value = aluno.pe_dominante || '';
  document.getElementById('alunoHabilidade').value = aluno.habilidade_estrelas
    ? String(aluno.habilidade_estrelas)
    : '';
  document.getElementById('alunoStatus').value = aluno.status;
  blocoRelacionamentoInicial.classList.add('is-hidden');
  applyInputMasks();
}

formAluno.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = cleanText(document.getElementById('alunoId').value);
  const nomeCompleto = cleanText(document.getElementById('alunoNomeCompleto').value);
  const dataNascimento = cleanText(document.getElementById('alunoDataNascimento').value);
  const cpf = onlyDigits(document.getElementById('alunoCpf').value);
  const arquivoFoto = alunoFotoArquivo.files?.[0];
  let fotoUrl = cleanText(document.getElementById('alunoFotoUrl').value);
  const endereco = cleanText(document.getElementById('alunoEndereco').value);
  const contatoEmergencia = cleanText(document.getElementById('alunoContatoEmergencia').value);
  const telefoneEmergencia = onlyDigits(document.getElementById('alunoTelefoneEmergencia').value);
  const informacoesSaude = cleanText(document.getElementById('alunoInformacoesSaude').value);
  const peDominanteRaw = cleanText(document.getElementById('alunoPeDominante').value);
  const habilidadeRaw = cleanText(document.getElementById('alunoHabilidade').value);
  const status = cleanText(document.getElementById('alunoStatus').value) || 'ATIVO';

  if (
    !nomeCompleto ||
    !dataNascimento ||
    (!arquivoFoto && !fotoUrl) ||
    !endereco ||
    !contatoEmergencia ||
    !telefoneEmergencia ||
    !informacoesSaude
  ) {
    showFeedback('Preencha todos os campos obrigatórios do aluno sem deixar em branco.', 'error');
    return;
  }

  if (dataNascimento > todayIso()) {
    showFeedback('A data de nascimento não pode ser futura.', 'error');
    return;
  }

  if (!/^\d{11}$/.test(cpf)) {
    showFeedback('O CPF do aluno deve conter exatamente 11 dígitos numéricos.', 'error');
    return;
  }

  const habilidadeEstrelas = habilidadeRaw ? Number(habilidadeRaw) : null;
  if (habilidadeEstrelas !== null && (habilidadeEstrelas < 1 || habilidadeEstrelas > 5)) {
    showFeedback('A habilidade deve estar entre 1 e 5 estrelas.', 'error');
    return;
  }

  try {
    if (arquivoFoto) {
      const formData = new FormData();
      formData.append('foto', arquivoFoto);

      const token = getAuthToken();
      const uploadRes = await fetch(`${API_BASE}/upload-foto`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData
      });

      const uploadData = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploadData?.url) {
        throw new Error(uploadData?.error || uploadData?.message || 'Falha ao enviar a foto do aluno.');
      }
      fotoUrl = uploadData.url;
    }

    const payload = {
      nome_completo: nomeCompleto,
      data_nascimento: dataNascimento,
      cpf,
      foto_url: fotoUrl,
      endereco,
      contato_emergencia: contatoEmergencia,
      telefone_emergencia: telefoneEmergencia,
      informacoes_saude: informacoesSaude,
      pe_dominante: peDominanteRaw || null,
      habilidade_estrelas: habilidadeEstrelas,
      status
    };

    if (!id) {
      const familiaInicialId = cleanText(document.getElementById('alunoFamiliaInicial').value);
      const respInicialId = cleanText(document.getElementById('alunoResponsavelInicial').value);
      if (familiaInicialId) {
        payload.familia_id = familiaInicialId;
      }
      if (respInicialId) {
        payload.responsavel_vinculo = {
          responsavel_id: respInicialId,
          tipo_relacionamento: document.getElementById('alunoTipoRelacionamentoInicial').value,
          responsavel_legal: document.getElementById('alunoRespLegalInicial').checked,
          responsavel_financeiro: document.getElementById('alunoRespFinanceiroInicial').checked,
          principal: document.getElementById('alunoRespPrincipalInicial').checked,
          ativo: true
        };
      }
    }

    const salvo = id
      ? await apiRequest(`/alunos/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        })
      : await apiRequest('/alunos', {
          method: 'POST',
          body: JSON.stringify(payload)
        });

    selectedFichaAlunoId = salvo?.id || id || selectedFichaAlunoId;
    resetFormAluno();
    await carregarDadosModulo();
    showFeedback(
      id ? 'Dados do aluno atualizados no banco!' : 'Aluno cadastrado no banco com sucesso!'
    );
    openSubpage('lista');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

// =====================================================================
// SUBPÁGINA 3: RESPONSÁVEIS E VÍNCULO ALUNO-RESPONSÁVEL
// =====================================================================

const formResponsavel = document.getElementById('formResponsavel');

function resetFormResponsavel() {
  formResponsavel.reset();
  document.getElementById('responsavelId').value = '';
  document.getElementById('respAtivo').value = 'true';
  document.getElementById('formResponsavelTitulo').textContent = 'Cadastrar Responsável';
  applyInputMasks();
}

document.getElementById('btnLimparResponsavel').addEventListener('click', resetFormResponsavel);

formResponsavel.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = cleanText(document.getElementById('responsavelId').value);
  const nome = cleanText(document.getElementById('respNome').value);
  const cpf = onlyDigits(document.getElementById('respCpf').value);
  const telefone = onlyDigits(document.getElementById('respTelefone').value);
  const email = cleanText(document.getElementById('respEmail').value);
  const ativo = document.getElementById('respAtivo').value === 'true';

  if (!nome || !telefone || !email) {
    showFeedback('Nome, telefone e e-mail do responsável são obrigatórios.', 'error');
    return;
  }

  if (!/^\d{11}$/.test(cpf)) {
    showFeedback('O CPF do responsável deve conter exatamente 11 dígitos numéricos.', 'error');
    return;
  }

  if (!isValidEmail(email)) {
    showFeedback('Informe um endereço de e-mail válido para o responsável.', 'error');
    return;
  }

  const payload = { nome, cpf, telefone, email, ativo };

  try {
    if (id) {
      await apiRequest(`/responsaveis/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      await apiRequest('/responsaveis', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }

    resetFormResponsavel();
    await carregarDadosModulo();
    showFeedback(
      id ? 'Responsável atualizado no banco!' : 'Responsável cadastrado no banco com sucesso!'
    );
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('formVincularResponsavel').addEventListener('submit', async (event) => {
  event.preventDefault();

  const alunoId = cleanText(document.getElementById('vincAlunoSelect').value);
  const responsavelId = cleanText(document.getElementById('vincResponsavelSelect').value);
  const tipoRelacionamento = cleanText(document.getElementById('vincTipoRelacionamento').value);
  const ativo = document.getElementById('vincAtivo').value === 'true';
  const responsavelLegal = document.getElementById('vincRespLegal').checked;
  const responsavelFinanceiro = document.getElementById('vincRespFinanceiro').checked;
  const principal = document.getElementById('vincPrincipal').checked;

  if (!alunoId || !responsavelId || !tipoRelacionamento) {
    showFeedback('Selecione o aluno, o responsável e o tipo de relacionamento.', 'error');
    return;
  }

  try {
    await apiRequest('/aluno-responsavel', {
      method: 'POST',
      body: JSON.stringify({
        aluno_id: alunoId,
        responsavel_id: responsavelId,
        tipo_relacionamento: tipoRelacionamento,
        responsavel_legal: responsavelLegal,
        responsavel_financeiro: responsavelFinanceiro,
        principal,
        ativo
      })
    });

    await carregarDadosModulo();
    showFeedback('Vínculo entre aluno e responsável salvo no banco!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderResponsaveis() {
  const container = document.getElementById('listaResponsaveisContainer');

  if (!state.responsaveis.length) {
    container.innerHTML = `<div class="empty-state">Nenhum responsável cadastrado no banco.</div>`;
    return;
  }

  container.innerHTML = state.responsaveis
    .map((resp) => {
      const vinculos = state.aluno_responsavel
        .filter((ar) => ar.responsavel_id === resp.id)
        .map((ar) => {
          const aluno = state.alunos.find((a) => a.id === ar.aluno_id);
          const flags = [
            ar.tipo_relacionamento,
            ar.principal ? 'Principal' : null,
            ar.responsavel_legal ? 'Legal' : null,
            ar.responsavel_financeiro ? 'Financeiro' : null,
            !ar.ativo ? 'Vínculo inativo' : null
          ]
            .filter(Boolean)
            .join(' • ');
          return `<span class="meta-pill">${escapeHtml(
            aluno?.nome_completo || 'Aluno'
          )} (${escapeHtml(flags)})</span>`;
        })
        .join('');

      return `
        <article class="item-card ${resp.ativo ? '' : 'is-inactive'}">
          <div class="item-card-top">
            <div>
              <h4 class="item-title">${escapeHtml(resp.nome)}</h4>
              <p class="item-subtitle">
                CPF: ${formatCpf(resp.cpf)} • Tel.: ${escapeHtml(
                  maskTelefone(resp.telefone)
                )} • ${escapeHtml(resp.email)}
              </p>
            </div>
            <span class="badge ${resp.ativo ? 'badge-ativo' : 'badge-inativo'}">${
              resp.ativo ? 'ATIVO' : 'INATIVO'
            }</span>
          </div>

          <div class="item-meta">
            ${vinculos || `<span class="meta-pill">Sem alunos vinculados</span>`}
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-resp" data-id="${escapeHtml(
              resp.id
            )}">
              Editar Responsável
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaResponsaveisContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action="editar-resp"]');
  if (!btn) return;
  const resp = state.responsaveis.find((r) => r.id === btn.dataset.id);
  if (!resp) return;

  document.getElementById('responsavelId').value = resp.id;
  document.getElementById('formResponsavelTitulo').textContent = `Editar Responsável: ${resp.nome}`;
  document.getElementById('respNome').value = resp.nome;
  document.getElementById('respCpf').value = maskCpf(resp.cpf);
  document.getElementById('respTelefone').value = maskTelefone(resp.telefone);
  document.getElementById('respEmail').value = resp.email;
  document.getElementById('respAtivo').value = String(Boolean(resp.ativo));
  applyInputMasks();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// =====================================================================
// SUBPÁGINA 4: FAMÍLIAS E IRMÃOS
// =====================================================================

const formFamilia = document.getElementById('formFamilia');

function resetFormFamilia() {
  formFamilia.reset();
  document.getElementById('familiaId').value = '';
  document.getElementById('formFamiliaTitulo').textContent = 'Nova Família';
}

document.getElementById('btnLimparFamilia').addEventListener('click', resetFormFamilia);

formFamilia.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = cleanText(document.getElementById('familiaId').value);
  const nome = cleanText(document.getElementById('familiaNome').value);

  if (!nome) {
    showFeedback('Informe o nome da família.', 'error');
    return;
  }

  try {
    if (id) {
      await apiRequest(`/familias/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ nome })
      });
    } else {
      await apiRequest('/familias', {
        method: 'POST',
        body: JSON.stringify({ nome })
      });
    }

    resetFormFamilia();
    await carregarDadosModulo();
    showFeedback(id ? 'Família atualizada no banco!' : 'Família cadastrada no banco com sucesso!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('formVincularFamiliaAluno').addEventListener('submit', async (event) => {
  event.preventDefault();
  const familiaId = cleanText(document.getElementById('famAlunoFamiliaSelect').value);
  const alunoId = cleanText(document.getElementById('famAlunoAlunoSelect').value);
  const ativo = document.getElementById('famAlunoAtivo').value === 'true';

  if (!familiaId || !alunoId) {
    showFeedback('Selecione a família e o aluno.', 'error');
    return;
  }

  try {
    await apiRequest('/familia-aluno', {
      method: 'POST',
      body: JSON.stringify({
        familia_id: familiaId,
        aluno_id: alunoId,
        ativo
      })
    });

    await carregarDadosModulo();
    showFeedback('Vínculo da família com o aluno salvo no banco!');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

function renderFamilias() {
  const container = document.getElementById('listaFamiliasContainer');

  if (!state.familias.length) {
    container.innerHTML = `<div class="empty-state">Nenhuma família cadastrada no banco.</div>`;
    return;
  }

  container.innerHTML = state.familias
    .map((fam) => {
      const membrosAtivos = state.familia_aluno
        .filter((fa) => fa.familia_id === fam.id && fa.ativo)
        .map((fa) => state.alunos.find((a) => a.id === fa.aluno_id))
        .filter(Boolean);

      const alunosAtivosNaFamilia = membrosAtivos.filter((a) => a.status === 'ATIVO').length;
      const elegivelDesconto = alunosAtivosNaFamilia >= 2;

      const pills = membrosAtivos.length
        ? membrosAtivos
            .map(
              (a) =>
                `<span class="meta-pill">${escapeHtml(a.nome_completo)} (${escapeHtml(
                  a.status
                )})</span>`
            )
            .join('')
        : `<span class="meta-pill">Nenhum aluno ativo na família</span>`;

      return `
        <article class="item-card">
          <div class="item-card-top">
            <div>
              <h3 class="item-title">${escapeHtml(fam.nome)}</h3>
              <p class="item-subtitle">${membrosAtivos.length} integrante(s) vinculado(s)</p>
            </div>
            ${
              elegivelDesconto
                ? `<span class="badge badge-gold">2+ ativos • Desconto irmão</span>`
                : `<span class="badge badge-inativo">Sem desconto irmão</span>`
            }
          </div>

          <div class="item-meta">${pills}</div>

          <div class="item-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="editar-familia" data-id="${escapeHtml(
              fam.id
            )}">
              Renomear
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

document.getElementById('listaFamiliasContainer').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-action="editar-familia"]');
  if (!btn) return;
  const fam = state.familias.find((f) => f.id === btn.dataset.id);
  if (!fam) return;

  document.getElementById('familiaId').value = fam.id;
  document.getElementById('formFamiliaTitulo').textContent = `Renomear Família: ${fam.nome}`;
  document.getElementById('familiaNome').value = fam.nome;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// =====================================================================
// SUBPÁGINA 5: FICHA INDIVIDUAL DO ALUNO
// =====================================================================

const fichaAlunoSelect = document.getElementById('fichaAlunoSelect');
fichaAlunoSelect.addEventListener('change', async () => {
  selectedFichaAlunoId = fichaAlunoSelect.value;
  await loadFichaComplementar(selectedFichaAlunoId);
});

function renderFichaIndividual() {
  const container = document.getElementById('fichaDetalheContainer');
  const aluno = state.alunos.find((a) => a.id === selectedFichaAlunoId);

  if (!aluno) {
    container.innerHTML = `<div class="empty-state">Selecione ou cadastre um aluno para ver a ficha.</div>`;
    return;
  }

  const vinculosResp = state.aluno_responsavel
    .filter((ar) => ar.aluno_id === aluno.id)
    .map((ar) => {
      const resp = state.responsaveis.find((r) => r.id === ar.responsavel_id);
      if (!resp) return '';
      const papeis = [
        ar.principal ? 'Principal' : null,
        ar.responsavel_legal ? 'Legal' : null,
        ar.responsavel_financeiro ? 'Financeiro' : null,
        !ar.ativo ? 'Inativo' : null
      ]
        .filter(Boolean)
        .join(', ');

      return `
        <li>
          <strong>${escapeHtml(resp.nome)}</strong> (${escapeHtml(ar.tipo_relacionamento)})<br />
          Tel.: ${escapeHtml(maskTelefone(resp.telefone))} • E-mail: ${escapeHtml(resp.email)}${
            papeis ? `<br /><small>Papéis: ${escapeHtml(papeis)}</small>` : ''
          }
        </li>
      `;
    })
    .filter(Boolean)
    .join('');

  const familiasDoAluno = state.familia_aluno
    .filter((fa) => fa.aluno_id === aluno.id && fa.ativo)
    .map((fa) => state.familias.find((f) => f.id === fa.familia_id)?.nome)
    .filter(Boolean);

  const irmaos = getIrmaosDoAluno(aluno.id);
  const irmaosHtml = irmaos.length
    ? irmaos
        .map(
          (ir) =>
            `<li><strong>${escapeHtml(ir.nome_completo)}</strong> — Status: ${escapeHtml(
              ir.status
            )}</li>`
        )
        .join('')
    : `<li>Nenhum irmão vinculado por família ou responsável.</li>`;

  const idade = calcAge(aluno.data_nascimento);
  const comp = state.ficha_complementar;

  const matriculasHtml =
    comp && Array.isArray(comp.matriculas) && comp.matriculas.length
      ? comp.matriculas
          .map(
            (m) =>
              `<li><strong>${escapeHtml(m.turma_nome || 'Turma')}</strong> (${escapeHtml(
                m.categoria_nome || ''
              )}) — Matrícula: ${escapeHtml(m.status)} • Situação: ${escapeHtml(
                m.situacao_temporaria || 'NORMAL'
              )}</li>`
          )
          .join('')
      : `<li>Nenhuma matrícula carregada no momento.</li>`;

  const financeiroHtml = comp
    ? `
      <li><strong>Desconto irmãos oficial (SQL):</strong> R$ ${Number(
        comp.desconto_irmaos_valor ?? 0
      ).toFixed(2)}</li>
      <li><strong>Mensalidades em aberto / atrasadas:</strong> ${Number(
        comp.mensalidades_pendentes ?? 0
      )}</li>
      <li><strong>Alerta de abandono ativo:</strong> ${
        comp.alerta_abandono_ativo ? 'Sim' : 'Não'
      }</li>
    `
    : `<li>Dados complementares de matrícula, frequência e financeiro serão exibidos quando a API responder.</li>`;

  container.innerHTML = `
    <article class="card">
      <div class="ficha-hero">
        <img
          src="${escapeHtml(aluno.foto_url)}"
          alt="Foto de ${escapeHtml(aluno.nome_completo)}"
          class="ficha-avatar"
        />
        <div>
          <span class="badge ${
            aluno.status === 'ATIVO' ? 'badge-ativo' : 'badge-inativo'
          }">${escapeHtml(aluno.status)}</span>
          <h2 class="item-title" style="margin-top:4px;">${escapeHtml(aluno.nome_completo)}</h2>
          <p class="item-subtitle">
            CPF: ${formatCpf(aluno.cpf)} • Nasc.: ${formatDateBr(aluno.data_nascimento)}${
              idade !== null ? ` (${idade} anos)` : ''
            }
          </p>
        </div>
      </div>

      <hr class="section-divider" />

      <ul class="ficha-list">
        <li><strong>Endereço:</strong> ${escapeHtml(aluno.endereco)}</li>
        <li><strong>Contato de emergência:</strong> ${escapeHtml(
          aluno.contato_emergencia
        )} (${escapeHtml(maskTelefone(aluno.telefone_emergencia))})</li>
        <li><strong>Informações de saúde:</strong> ${escapeHtml(aluno.informacoes_saude)}</li>
        <li><strong>Pé dominante:</strong> ${escapeHtml(aluno.pe_dominante || 'Não informado')}</li>
        <li><strong>Habilidade:</strong> ${
          aluno.habilidade_estrelas
            ? `${'★'.repeat(Number(aluno.habilidade_estrelas))} (${Number(
                aluno.habilidade_estrelas
              )}/5)`
            : 'Não avaliado'
        }</li>
        <li><strong>Família(s):</strong> ${
          familiasDoAluno.length ? escapeHtml(familiasDoAluno.join(', ')) : 'Não vinculada'
        }</li>
        <li><strong>Desconto de irmãos:</strong> ${
          temDescontoIrmao(aluno) ? 'Elegível' : 'Não elegível no momento'
        }</li>
      </ul>

      <div class="item-actions" style="margin-top:14px;">
        <button type="button" class="btn btn-primary btn-sm" id="btnFichaEditarAluno" data-id="${escapeHtml(
          aluno.id
        )}">
          Editar Cadastro
        </button>
      </div>
    </article>

    <article class="card">
      <div class="card-header">
        <div>
          <span class="card-tag">RESPONSÁVEIS</span>
          <h3>Responsáveis Vinculados</h3>
        </div>
      </div>
      <ul class="ficha-list">
        ${vinculosResp || `<li>Nenhum responsável vinculado a este aluno.</li>`}
      </ul>
    </article>

    <article class="card">
      <div class="card-header">
        <div>
          <span class="card-tag">IRMÃOS</span>
          <h3>Irmãos Identificados</h3>
        </div>
      </div>
      <ul class="ficha-list">${irmaosHtml}</ul>
    </article>

    <article class="card">
      <div class="card-header">
        <div>
          <span class="card-tag">ESPORTIVO E FINANCEIRO</span>
          <h3>Matrículas e Situação</h3>
        </div>
      </div>
      <ul class="ficha-list">
        ${matriculasHtml}
        ${financeiroHtml}
      </ul>
    </article>
  `;

  document.getElementById('btnFichaEditarAluno')?.addEventListener('click', (e) => {
    loadAlunoIntoForm(e.currentTarget.dataset.id);
    openSubpage('cadastro-aluno');
  });
}

// Botão atualizar / recarregar dados do servidor
document.getElementById('btnResetDemo').addEventListener('click', async () => {
  await carregarDadosModulo();
  showFeedback('Dados atualizados direto do servidor/banco.');
});

function renderAll() {
  renderKpis();
  populateSelects();
  renderListaAlunos();
  renderResponsaveis();
  renderFamilias();
  renderFichaIndividual();
  applyInputMasks();
}

renderAll();
carregarDadosModulo();