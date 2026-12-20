const API_BASE = "/api/frequencia";

const TURMA_SUB13_ID = "0fe02211-7f73-4449-8b80-504ea7081ad2";
const ALUNO_LUCAS_ID = "f32d6fe8-17f1-4b17-b647-8e274362d780";
const MATRICULA_LUCAS_ID = "3e4cbb0d-19da-441c-a2d0-db9b09605b06";
const ADMIN_USUARIO_ID = "e0cee688-db15-400d-978c-61c15cb578c7";

const state = {
  turmas: [
    { id: TURMA_SUB13_ID, nome: "Sub-13 Tarde" }
  ],
  alunos: [
    {
      id: ALUNO_LUCAS_ID,
      matricula_id: MATRICULA_LUCAS_ID,
      nome: "Lucas Silva",
      matriculaStatus: "ATIVA"
    }
  ],
  chamada: [],
  justificativas: [],
  historico: [],
  alertas: []
};

const els = {
  perfilSelect: document.getElementById("perfilSelect"),
  usuarioIdInput: document.getElementById("usuarioIdInput"),
  feedbackBanner: document.getElementById("feedbackBanner"),
  badgePendentes: document.getElementById("badgePendentes"),
  regraDataHint: document.getElementById("regraDataHint"),
  resumoChamada: document.getElementById("resumoChamada"),
  chamadaTurma: document.getElementById("chamadaTurma"),
  chamadaData: document.getElementById("chamadaData"),
  chamadaBusca: document.getElementById("chamadaBusca"),
  chamadaTbody: document.getElementById("chamadaTbody"),
  aprovacaoTurma: document.getElementById("aprovacaoTurma"),
  aprovacaoFiltro: document.getElementById("aprovacaoFiltro"),
  aprovacaoTbody: document.getElementById("aprovacaoTbody"),
  histAluno: document.getElementById("histAluno"),
  histInicio: document.getElementById("histInicio"),
  histFim: document.getElementById("histFim"),
  historicoTbody: document.getElementById("historicoTbody"),
  somenteAlertasAtivos: document.getElementById("somenteAlertasAtivos"),
  alertasTbody: document.getElementById("alertasTbody")
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function showBanner(msg, type = "ok") {
  els.feedbackBanner.textContent = msg;
  els.feedbackBanner.className = `banner ${type}`;
}

function authHeaders() {
  const uid = els.usuarioIdInput.value.trim() || ADMIN_USUARIO_ID;
  const perfil = els.perfilSelect.value;
  return {
    "Content-Type": "application/json",
    "x-usuario-id": uid,
    "x-usuario-perfil": perfil
  };
}

function podeAprovarFalta() {
  return els.perfilSelect.value === "ADMIN";
}

function podeCorrigirData(dataChamada) {
  const perfil = els.perfilSelect.value;
  if (perfil === "ADMIN") return true;
  if (perfil === "PROFESSOR") return dataChamada === todayISO();
  return false;
}

function atualizarRegraDataHint() {
  const data = els.chamadaData.value || todayISO();
  const permitido = podeCorrigirData(data);
  els.regraDataHint.textContent = permitido
    ? "Correção permitida para este perfil e data (backend deve executar set_config('app.usuario_id', ...))."
    : "Atenção: correção de chamada já marcada em data diferente de hoje exige CHAMADA_CORRIGIR_QUALQUER_DATA (ADMIN).";
  els.regraDataHint.style.color = permitido ? "var(--muted)" : "var(--danger)";
}

async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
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
  const turmaOpts = state.turmas.map((t) => `<option value="${t.id}">${t.nome}</option>`).join("");
  els.chamadaTurma.innerHTML = turmaOpts;
  els.aprovacaoTurma.innerHTML = `<option value="">Todas as turmas</option>${turmaOpts}`;

  els.histAluno.innerHTML = state.alunos
    .map((a) => `<option value="${a.id}">${a.nome}</option>`)
    .join("");
}

function initTabs() {
  const tabs = document.querySelectorAll(".subtab");
  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      tabs.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll(".subpanel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === `tab-${target}`);
      });
    });
  });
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
    status: "NAO_MARCADA",
    justificativa: "",
    documento_url: "",
    aprovada_por: null,
    aprovada_em: null
  }));
}

function renderResumoChamada() {
  const counts = { PRESENTE: 0, AUSENTE: 0, JUSTIFICADA: 0, NAO_MARCADA: 0 };
  state.chamada.forEach((r) => {
    counts[r.status] = (counts[r.status] || 0) + 1;
  });
  els.resumoChamada.innerHTML = Object.entries(counts)
    .map(([k, v]) => `<span class="pill"><strong>${k}:</strong> ${v}</span>`)
    .join("");
}

function renderChamada() {
  const filtro = (els.chamadaBusca.value || "").trim().toLowerCase();
  const data = els.chamadaData.value || todayISO();
  const bloqueiaEdicao = !podeCorrigirData(data);

  const linhas = state.chamada.filter((r) =>
    !filtro || r.aluno_nome.toLowerCase().includes(filtro)
  );

  els.chamadaTbody.innerHTML = linhas
    .map((r, idx) => {
      const disabledStatus = bloqueiaEdicao && r.status !== "NAO_MARCADA" ? "disabled" : "";
      const aprovTxt = r.aprovada_em
        ? `Aprovada em ${new Date(r.aprovada_em).toLocaleDateString("pt-BR")}`
        : r.status === "JUSTIFICADA"
          ? "Pendente"
          : "—";

      return `
        <tr data-aluno-id="${r.aluno_id}">
          <td><strong>${r.aluno_nome}</strong></td>
          <td><span class="status-tag st-OK">${r.matricula_status}</span></td>
          <td>
            <select class="inp-status" data-idx="${idx}" ${disabledStatus}>
              <option value="NAO_MARCADA" ${r.status === "NAO_MARCADA" ? "selected" : ""}>NAO_MARCADA</option>
              <option value="PRESENTE" ${r.status === "PRESENTE" ? "selected" : ""}>PRESENTE</option>
              <option value="AUSENTE" ${r.status === "AUSENTE" ? "selected" : ""}>AUSENTE</option>
              <option value="JUSTIFICADA" ${r.status === "JUSTIFICADA" ? "selected" : ""}>JUSTIFICADA</option>
            </select>
          </td>
          <td>
            <input class="inp-just" data-idx="${idx}" type="text"
              value="${r.justificativa || ""}"
              placeholder="${r.status === "JUSTIFICADA" ? "Obrigatória" : "Opcional"}" />
          </td>
          <td>
            <input class="inp-doc" data-idx="${idx}" type="url"
              value="${r.documento_url || ""}" placeholder="https://..." />
          </td>
          <td>${aprovTxt}</td>
        </tr>
      `;
    })
    .join("");

  els.chamadaTbody.querySelectorAll(".inp-status").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      state.chamada[idx].status = e.target.value;
      renderResumoChamada();
    });
  });

  els.chamadaTbody.querySelectorAll(".inp-just").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const idx = Number(e.target.dataset.idx);
      state.chamada[idx].justificativa = e.target.value;
    });
  });

  els.chamadaTbody.querySelectorAll(".inp-doc").forEach((inp) => {
    inp.addEventListener("input", (e) => {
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

  const dataApi = await apiFetch(`/chamada?turma_id=${encodeURIComponent(turmaId)}&data=${encodeURIComponent(data)}`);
  if (Array.isArray(dataApi?.itens) && dataApi.itens.length) {
    state.chamada = dataApi.itens.map((item) => ({
      ...item,
      matricula_id: item.matricula_id || MATRICULA_LUCAS_ID,
      matricula_status: item.matricula_status || "ATIVA"
    }));
  } else {
    montarChamadaInicial();
  }
  renderChamada();
}

async function salvarChamada() {
  const turmaId = els.chamadaTurma.value;
  const data = els.chamadaData.value || todayISO();
  const usuarioId = els.usuarioIdInput.value.trim() || ADMIN_USUARIO_ID;

  for (const item of state.chamada) {
    if (item.status === "JUSTIFICADA" && !item.justificativa.trim()) {
      showBanner(`Informe a justificativa para ${item.aluno_nome} (status JUSTIFICADA).`, "err");
      return;
    }
  }

  try {
    const itensPayload = state.chamada.map((item) => ({
      ...item,
      matricula_id: item.matricula_id || MATRICULA_LUCAS_ID
    }));

    const resp = await apiFetch("/chamada", {
      method: "PUT",
      body: JSON.stringify({
        turma_id: turmaId,
        data_chamada: data,
        usuario_id: usuarioId,
        itens: itensPayload
      })
    });

    if (!resp) {
      state.justificativas = state.chamada
        .filter((i) => i.status === "JUSTIFICADA")
        .map((i) => ({
          id: i.id || crypto.randomUUID(),
          data_chamada: data,
          turma_nome: state.turmas.find((t) => t.id === turmaId)?.nome || turmaId,
          aluno_nome: i.aluno_nome,
          justificativa: i.justificativa,
          documento_url: i.documento_url,
          aprovada_por: i.aprovada_por,
          aprovada_em: i.aprovada_em
        }));
      renderAprovacoes();
      showBanner("Chamada validada localmente (backend offline).", "warn");
      return;
    }

    showBanner("Chamada salva com sucesso.", "ok");
    await Promise.all([carregarChamada(), carregarAprovacoes()]);
  } catch (err) {
    showBanner(err.message, "err");
  }
}

async function carregarAprovacoes() {
  const turmaId = els.aprovacaoTurma.value;
  const filtro = els.aprovacaoFiltro.value;
  const qs = new URLSearchParams({ turma_id: turmaId, filtro }).toString();
  const dataApi = await apiFetch(`/justificativas?${qs}`);
  if (Array.isArray(dataApi?.itens)) {
    state.justificativas = dataApi.itens;
  }
  renderAprovacoes();
}

function renderAprovacoes() {
  const pendentes = state.justificativas.filter((j) => !j.aprovada_por).length;
  els.badgePendentes.textContent = String(pendentes);

  const filtro = els.aprovacaoFiltro.value;
  const lista = state.justificativas.filter((j) => {
    if (filtro === "PENDENTES") return !j.aprovada_por;
    if (filtro === "APROVADAS") return Boolean(j.aprovada_por);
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
        ? `<span class="status-tag st-OK">Aprovada</span>`
        : `<span class="status-tag st-PENDENTE">Pendente</span>`;
      const doc = j.documento_url
        ? `<a href="${j.documento_url}" target="_blank" rel="noopener">Abrir</a>`
        : "—";
      const acao = j.aprovada_por
        ? new Date(j.aprovada_em).toLocaleDateString("pt-BR")
        : `<button class="btn btn-primary btn-sm btn-aprovar" data-id="${j.id}" ${permitido ? "" : "disabled title='Exige FALTA_APROVAR (ADMIN)'"}>Aprovar</button>`;

      return `
        <tr>
          <td>${j.data_chamada}</td>
          <td>${j.turma_nome}</td>
          <td><strong>${j.aluno_nome}</strong></td>
          <td>${j.justificativa}</td>
          <td>${doc}</td>
          <td>${tag}</td>
          <td>${acao}</td>
        </tr>
      `;
    })
    .join("");

  els.aprovacaoTbody.querySelectorAll(".btn-aprovar").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!podeAprovarFalta()) {
        showBanner("Apenas usuário com permissão FALTA_APROVAR (ADMIN) pode aprovar.", "err");
        return;
      }
      try {
        const aprovadorId = els.usuarioIdInput.value.trim() || ADMIN_USUARIO_ID;
        const resp = await apiFetch(`/justificativas/${encodeURIComponent(btn.dataset.id)}/aprovar`, {
          method: "POST",
          body: JSON.stringify({ aprovada_por: aprovadorId })
        });
        if (!resp) {
          const item = state.justificativas.find((x) => x.id === btn.dataset.id);
          if (item) {
            item.aprovada_por = aprovadorId;
            item.aprovada_em = new Date().toISOString();
          }
          renderAprovacoes();
          showBanner("Justificativa aprovada localmente (backend offline).", "warn");
          return;
        }
        showBanner("Justificativa aprovada.", "ok");
        await carregarAprovacoes();
      } catch (err) {
        showBanner(err.message, "err");
      }
    });
  });
}

async function carregarHistorico() {
  const alunoId = els.histAluno.value;
  const inicio = els.histInicio.value;
  const fim = els.histFim.value;
  const qs = new URLSearchParams({ aluno_id: alunoId, inicio, fim }).toString();
  const dataApi = await apiFetch(`/historico?${qs}`);
  if (Array.isArray(dataApi?.itens)) {
    state.historico = dataApi.itens;
  }

  if (!state.historico.length) {
    els.historicoTbody.innerHTML = `<tr><td colspan="5">Sem registros no período.</td></tr>`;
    return;
  }

  els.historicoTbody.innerHTML = state.historico
    .map(
      (h) => `
        <tr>
          <td>${h.data_chamada}</td>
          <td>${h.turma_nome}</td>
          <td><span class="status-tag st-${h.status}">${h.status}</span></td>
          <td>${h.justificativa || "—"}</td>
          <td>${h.aprovada_em ? new Date(h.aprovada_em).toLocaleDateString("pt-BR") : "—"}</td>
        </tr>
      `
    )
    .join("");
}

async function carregarAlertas(verificarAgora = false) {
  if (verificarAgora) {
    const resp = await apiFetch("/alertas/verificar", { method: "POST" });
    if (resp) {
      showBanner(`Verificação concluída: ${resp.total ?? 0} alerta(s) atualizado(s).`, "ok");
    } else {
      showBanner("Verificação de alertas disparada (backend offline).", "warn");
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
          <td><strong>${a.aluno_nome}</strong></td>
          <td>${a.faltas_consecutivas}</td>
          <td>${a.data_ultima_falta}</td>
          <td><span class="status-tag ${a.ativo ? "st-ALERTA" : "st-OK"}">${a.ativo ? "ATIVO" : "RESOLVIDO"}</span></td>
          <td>${a.resolvido_em ? new Date(a.resolvido_em).toLocaleDateString("pt-BR") : "—"}</td>
        </tr>
      `
    )
    .join("");
}

function bindEvents() {
  els.chamadaData.value = todayISO();
  els.chamadaData.addEventListener("change", () => {
    atualizarRegraDataHint();
    carregarChamada();
  });
  els.chamadaTurma.addEventListener("change", carregarChamada);
  els.chamadaBusca.addEventListener("input", renderChamada);
  els.perfilSelect.addEventListener("change", () => {
    atualizarRegraDataHint();
    renderChamada();
    renderAprovacoes();
  });

  document.getElementById("btnCarregarChamada").addEventListener("click", carregarChamada);
  document.getElementById("btnSalvarChamada").addEventListener("click", salvarChamada);
  document.getElementById("btnAtualizarAprovacoes").addEventListener("click", carregarAprovacoes);
  els.aprovacaoTurma.addEventListener("change", carregarAprovacoes);
  els.aprovacaoFiltro.addEventListener("change", renderAprovacoes);

  document.getElementById("btnFiltrarHistorico").addEventListener("click", carregarHistorico);
  document.getElementById("btnVerificarAlertas").addEventListener("click", () => carregarAlertas(true));
  els.somenteAlertasAtivos.addEventListener("change", () => carregarAlertas(false));
}

if (!els.usuarioIdInput.value.trim()) {
  els.usuarioIdInput.value = ADMIN_USUARIO_ID;
}

initTabs();
popularSelects();
bindEvents();
carregarChamada();
renderAprovacoes();
carregarHistorico();
carregarAlertas(false);