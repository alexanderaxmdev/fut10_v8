const API = "/api/financeiro";
const STORAGE_SESSAO = "fut10_sessao";
const ROTA_LOGIN = "../login/login.html";

const toastEl = document.getElementById("toast");
const fmtBRL = (v) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = "block";
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => (toastEl.style.display = "none"), 3500);
}

function getToken() {
  try {
    const rawSessao = sessionStorage.getItem(STORAGE_SESSAO);
    if (rawSessao) {
      const sessao = JSON.parse(rawSessao);
      if (sessao?.token) return sessao.token;
    }
  } catch {
    // Ignora JSON inválido
  }
  return localStorage.getItem("fut10_token") || "";
}

async function api(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    sessionStorage.removeItem(STORAGE_SESSAO);
    toast(data.error || data.message || "Sessão expirada (401). A redirecionar para o login...");
    setTimeout(() => window.location.replace(ROTA_LOGIN), 800);
    throw new Error(data.error || data.message || "Não autorizado (401)");
  }

  if (!res.ok) {
    const detalhe = data.error || data.message || `Erro HTTP ${res.status}`;
    throw new Error(`${detalhe} (${res.status})`);
  }
  return data;
}

/* Troca de abas */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.setAttribute("aria-selected", "false"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.setAttribute("aria-selected", "true");
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add("active");
  });
});

/* Alterna campo FIXO / PERCENTUAL em desconto_aluno */
const descontoTipo = document.getElementById("desconto-tipo");
descontoTipo.addEventListener("change", () => {
  const isPct = descontoTipo.value === "PERCENTUAL";
  document.getElementById("campo-valor-fixo").style.display = isPct ? "none" : "flex";
  document.getElementById("campo-percentual").style.display = isPct ? "flex" : "none";
});

function badgeStatus(status) {
  if (status === "PAGA" || status === "CONFIRMADO") return `<span class="badge ok">${status}</span>`;
  if (status === "ATRASADA" || status === "ESTORNADO" || status === "CANCELADA")
    return `<span class="badge err">${status}</span>`;
  return `<span class="badge warn">${status}</span>`;
}

async function carregarResumo() {
  const data = await api("/resumo");
  document.getElementById("kpi-recebido").textContent = fmtBRL(data.recebidoMes);
  document.getElementById("kpi-aberto").textContent = fmtBRL(data.aberto);
  document.getElementById("kpi-atrasado").textContent = fmtBRL(data.atrasado);
  document.getElementById("kpi-estorno").textContent = fmtBRL(data.estornosMes);

  const tbodyInad = document.querySelector("#tbl-inadimplencia tbody");
  tbodyInad.innerHTML = (data.inadimplentes || [])
    .map(
      (m) => `
      <tr>
        <td>${m.aluno_nome}</td>
        <td>${m.competencia?.slice(0, 7)}</td>
        <td>${m.data_vencimento?.slice(0, 10)}</td>
        <td>${fmtBRL(m.valor_devido)}</td>
        <td>${badgeStatus(m.status)}</td>
        <td><button class="btn btn-ghost" data-pagar-mensalidade="${m.id}">Receber</button></td>
      </tr>`
    )
    .join("");
}

async function carregarMensalidades() {
  const comp = document.getElementById("filtro-competencia").value;
  const status = document.getElementById("filtro-status").value;
  const busca = document.getElementById("filtro-aluno").value;
  const qs = new URLSearchParams({
    ...(comp && { competencia: comp }),
    ...(status && { status }),
    ...(busca && { busca }),
  });
  const rows = await api(`/mensalidades?${qs}`);

  document.querySelector("#tbl-mensalidades tbody").innerHTML = rows
    .map(
      (m) => `
      <tr>
        <td>${m.aluno_nome}</td>
        <td>${m.competencia?.slice(0, 7)}</td>
        <td>${fmtBRL(m.valor_base)}</td>
        <td>${fmtBRL(m.desconto)}</td>
        <td>${fmtBRL(m.valor_devido)}</td>
        <td>${m.valor_manual ? "Sim" : "Não"}</td>
        <td>${m.data_vencimento?.slice(0, 10)}</td>
        <td>${badgeStatus(m.status)}</td>
        <td><button class="btn btn-ghost" data-fill-manual="${m.id}">Ajustar</button></td>
      </tr>`
    )
    .join("");
}

async function carregarSecundarias() {
  const [pags, ests, descs, planos] = await Promise.all([
    api("/pagamentos"),
    api("/estornos"),
    api("/descontos"),
    api("/planos"),
  ]);

  document.querySelector("#tbl-pagamentos tbody").innerHTML = pags
    .map(
      (p) => `
      <tr>
        <td>${p.data_pagamento?.slice(0, 16).replace("T", " ")}</td>
        <td>${p.responsavel_nome || "-"}</td>
        <td>${p.forma_pagamento}</td>
        <td>${fmtBRL(p.valor)}</td>
        <td>${fmtBRL(p.valor_alocado_total)}</td>
        <td>${badgeStatus(p.status)}</td>
      </tr>`
    )
    .join("");

  document.querySelector("#tbl-estornos tbody").innerHTML = ests
    .map(
      (e) => `
      <tr>
        <td>${e.created_at?.slice(0, 16).replace("T", " ")}</td>
        <td>${e.pagamento_id.slice(0, 8)}…</td>
        <td>${fmtBRL(e.valor)}</td>
        <td>${e.motivo}</td>
        <td>${e.usuario_nome || "-"}</td>
      </tr>`
    )
    .join("");

  document.querySelector("#tbl-descontos tbody").innerHTML = descs
    .map(
      (d) => `
      <tr>
        <td>${d.aluno_nome}</td>
        <td>${d.tipo}</td>
        <td>${d.tipo === "PERCENTUAL" ? `${d.percentual}%` : fmtBRL(d.valor_fixo)}</td>
        <td>${d.data_inicio} → ${d.data_fim || "indeterminado"}</td>
        <td>${d.ativo ? "Sim" : "Não"}</td>
        <td>${d.motivo || "-"}</td>
      </tr>`
    )
    .join("");

  document.querySelector("#tbl-planos tbody").innerHTML = planos
    .map(
      (pl) => `
      <tr>
        <td>${pl.nome}</td>
        <td>${pl.sessoes_semana}x</td>
        <td>${fmtBRL(pl.valor_dia_10)}</td>
        <td>${fmtBRL(pl.valor_dia_20)}</td>
        <td>${fmtBRL(pl.valor_dia_21)}</td>
        <td>${pl.ativo ? "Sim" : "Não"}</td>
      </tr>`
    )
    .join("");
}

/* Ações rápidas do SQL */
document.getElementById("btn-gerar-competencia").addEventListener("click", async () => {
  try {
    const comp =
      document.getElementById("filtro-competencia").value || new Date().toISOString().slice(0, 7);
    await api("/mensalidades/gerar", {
      method: "POST",
      body: JSON.stringify({ competencia: `${comp}-01` }),
    });
    toast("Mensalidades geradas.");
    await Promise.all([carregarResumo(), carregarMensalidades()]);
  } catch (err) {
    toast(err.message);
  }
});

document.getElementById("btn-recalcular-status").addEventListener("click", async () => {
  try {
    await api("/mensalidades/recalcular-status", { method: "POST" });
    toast("Status recalculados.");
    await Promise.all([carregarResumo(), carregarMensalidades()]);
  } catch (err) {
    toast(err.message);
  }
});

/* Submissões */
function bindForm(id, endpoint, method, transform) {
  document.getElementById(id).addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const raw = Object.fromEntries(new FormData(e.target).entries());
      const payload = transform ? transform(raw) : raw;
      await api(endpoint, { method, body: JSON.stringify(payload) });
      e.target.reset();
      toast("Salvo com sucesso.");
      await Promise.all([carregarResumo(), carregarMensalidades(), carregarSecundarias()]);
    } catch (err) {
      toast(err.message);
    }
  });
}

bindForm("form-ajuste-manual", "/mensalidades/valor-manual", "POST", (r) => ({
  mensalidade_id: r.mensalidade_id.trim(),
  valor: Number(r.valor),
  motivo: r.motivo.trim(),
}));

bindForm("form-pagamento", "/pagamentos", "POST", (r) => ({
  caixa_id: r.caixa_id.trim(),
  responsavel_id: r.responsavel_id.trim() || null,
  valor: Number(r.valor),
  forma_pagamento: r.forma_pagamento,
  data_pagamento: r.data_pagamento || undefined,
  observacao: r.observacao.trim() || null,
}));

bindForm("form-alocacao", "/pagamentos/alocar", "POST", (r) => ({
  pagamento_id: r.pagamento_id.trim(),
  mensalidade_id: r.mensalidade_id.trim(),
  valor_alocado: Number(r.valor_alocado),
}));

bindForm("form-estorno", "/estornos", "POST", (r) => ({
  pagamento_id: r.pagamento_id.trim(),
  valor: Number(r.valor),
  motivo: r.motivo.trim(),
}));

bindForm("form-desconto", "/descontos", "POST", (r) => ({
  aluno_id: r.aluno_id.trim(),
  tipo: r.tipo,
  valor_fixo: r.tipo === "FIXO" ? Number(r.valor_fixo) : null,
  percentual: r.tipo === "PERCENTUAL" ? Number(r.percentual) : null,
  data_inicio: r.data_inicio,
  data_fim: r.data_fim || null,
  motivo: r.motivo.trim() || null,
}));

bindForm("form-plano", "/planos", "POST", (r) => ({
  nome: r.nome.trim(),
  sessoes_semana: Number(r.sessoes_semana),
  valor_dia_10: Number(r.valor_dia_10),
  valor_dia_20: Number(r.valor_dia_20),
  valor_dia_21: Number(r.valor_dia_21),
  ativo: r.ativo === "true",
}));

document.addEventListener("click", (e) => {
  const manualId = e.target.dataset?.fillManual;
  if (manualId) {
    document.querySelector('[data-tab="mensalidades"]').click();
    document.querySelector('#form-ajuste-manual [name="mensalidade_id"]').value = manualId;
  }
  const mId = e.target.dataset?.pagarMensalidade;
  if (mId) {
    document.querySelector('[data-tab="receber"]').click();
    document.querySelector('#form-alocacao [name="mensalidade_id"]').value = mId;
  }
});

["filtro-competencia", "filtro-status", "filtro-aluno"].forEach((id) =>
  document
    .getElementById(id)
    .addEventListener("input", () => carregarMensalidades().catch((err) => toast(err.message)))
);

(async function init() {
  try {
    await Promise.all([carregarResumo(), carregarMensalidades(), carregarSecundarias()]);
  } catch (err) {
    toast(`API ainda não conectada: ${err.message}`);
  }
})();
