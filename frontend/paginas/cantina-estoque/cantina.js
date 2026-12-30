/* =====================================================================
   FUT10 • CANTINA E ESTOQUE (ES MODULE — API / BACKEND / POSTGRESQL)
   ===================================================================== */

const API_BASE = '/api/cantina';
const ALUNOS_BOOTSTRAP_API = '/api/alunos-familias/bootstrap';
const STORAGE_SESSAO = 'fut10_sessao';
const ROTA_LOGIN = '../login/login.html';

const SUBPAGE_TITLES = {
  vendas: 'Nova Venda',
  produtos: 'Produtos',
  estoque: 'Estoque',
  fiado: 'Vendas & Fiado',
  credito: 'Crédito'
};

let produtosCache = [];
let alunosCache = [];
let carrinho = [];
let feedbackTimer = null;

const feedbackBanner = document.getElementById('feedbackBanner');
const subpageTitleEl = document.getElementById('subpageTitle');
const subnavButtons = Array.from(document.querySelectorAll('.subnav-btn'));
const subpageSections = Array.from(document.querySelectorAll('.subpage'));

function getSessao() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_SESSAO) || 'null');
  } catch {
    return null;
  }
}

function getToken() {
  return window.__FUT10_TOKEN__ || getSessao()?.token || sessionStorage.getItem('fut10_token') || null;
}

function limparElemento(el) {
  if (el) el.replaceChildren();
}

function showFeedback(msg, type = 'success') {
  if (!feedbackBanner) return;
  feedbackBanner.textContent = msg;
  feedbackBanner.className = `feedback-banner is-${type}`;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    feedbackBanner.className = 'feedback-banner is-hidden';
  }, 5000);
}

function moeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function redirecionarLogin(msg) {
  try {
    sessionStorage.removeItem(STORAGE_SESSAO);
  } catch {
    // Ignora restrição de storage
  }
  if (msg) showFeedback(msg, 'error');
  setTimeout(() => {
    window.location.replace(ROTA_LOGIN);
  }, 900);
}

async function apiFetch(url, options = {}) {
  const sessao = getSessao();
  const token = getToken();

  if (!sessao && !token) {
    redirecionarLogin('Sessão não encontrada. Faça login novamente.');
    throw new Error('Sem sessão');
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const resp = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers
  });

  if (resp.status === 401) {
    redirecionarLogin('Sessão expirada (401). Redirecionando para o login...');
    throw new Error('401 Unauthorized');
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = data.erro || data.error || data.message || `Erro ${resp.status}`;
    throw new Error(msg);
  }
  return data;
}

function criarCelula(texto, classe = '') {
  const td = document.createElement('td');
  td.textContent = texto ?? '—';
  if (classe) td.className = classe;
  return td;
}

function criarBadge(texto, tipo) {
  const td = document.createElement('td');
  const span = document.createElement('span');
  span.className = `badge ${tipo}`;
  span.textContent = texto;
  td.appendChild(span);
  return td;
}

function openSubpage(alvo) {
  if (!SUBPAGE_TITLES[alvo]) return;
  if (subpageTitleEl) subpageTitleEl.textContent = SUBPAGE_TITLES[alvo];

  subnavButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.subpage === alvo);
  });
  subpageSections.forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `subpage-${alvo}`);
  });

  if (feedbackBanner) feedbackBanner.className = 'feedback-banner is-hidden';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function configurarAbas() {
  subnavButtons.forEach((btn) => {
    btn.addEventListener('click', () => openSubpage(btn.dataset.subpage));
  });
}

function configurarCamposVenda() {
  const forma = document.getElementById('venda-forma');
  const wrapParcelas = document.getElementById('wrap-parcelas');
  const wrapMotivo = document.getElementById('wrap-motivo-fiado');
  const wrapExceder = document.getElementById('wrap-exceder-limite');

  forma?.addEventListener('change', () => {
    const v = forma.value;
    if (wrapParcelas) wrapParcelas.hidden = v !== 'CREDITO';
    if (wrapMotivo) wrapMotivo.hidden = v !== 'FIADO';
    if (wrapExceder) wrapExceder.hidden = v !== 'FIADO';
  });
}

function normalizarLista(resposta, chaves = ['data', 'items', 'alunos', 'produtos']) {
  if (Array.isArray(resposta)) return resposta;
  if (resposta && typeof resposta === 'object') {
    for (const chave of chaves) {
      if (Array.isArray(resposta[chave])) return resposta[chave];
    }
  }
  return [];
}

function preencherSelects() {
  const selItemProd = document.getElementById('item-produto');
  const selMovProd = document.getElementById('mov-produto');
  const selVendaAluno = document.getElementById('venda-aluno');
  const selCredAluno = document.getElementById('cred-aluno');

  [selItemProd, selMovProd].forEach((sel) => {
    if (!sel) return;
    limparElemento(sel);
    produtosCache.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.nome} — ${moeda(p.preco_atual)} (Est: ${p.estoque_atual})`;
      sel.appendChild(opt);
    });
  });

  if (selVendaAluno) {
    limparElemento(selVendaAluno);
    const avulsa = document.createElement('option');
    avulsa.value = '';
    avulsa.textContent = 'Venda avulsa (sem aluno)';
    selVendaAluno.appendChild(avulsa);
  }

  if (selCredAluno) limparElemento(selCredAluno);

  alunosCache.forEach((a) => {
    const nome = a.nome_completo || a.nome || 'Aluno';
    if (selVendaAluno) {
      const opt1 = document.createElement('option');
      opt1.value = a.id;
      opt1.textContent = nome;
      selVendaAluno.appendChild(opt1);
    }
    if (selCredAluno) {
      const opt2 = document.createElement('option');
      opt2.value = a.id;
      opt2.textContent = nome;
      selCredAluno.appendChild(opt2);
    }
  });
}

function renderCarrinho() {
  const tbody = document.getElementById('tbody-carrinho');
  limparElemento(tbody);
  let total = 0;

  carrinho.forEach((item, idx) => {
    const sub = item.quantidade * item.preco_unitario;
    total += sub;

    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(item.nome));
    tr.appendChild(criarCelula(String(item.quantidade)));
    tr.appendChild(criarCelula(moeda(item.preco_unitario)));
    tr.appendChild(criarCelula(moeda(sub)));

    const tdAcao = document.createElement('td');
    const btnRem = document.createElement('button');
    btnRem.type = 'button';
    btnRem.className = 'btn btn-secondary btn-sm';
    btnRem.textContent = 'Remover';
    btnRem.addEventListener('click', () => {
      carrinho.splice(idx, 1);
      renderCarrinho();
    });
    tdAcao.appendChild(btnRem);
    tr.appendChild(tdAcao);

    tbody?.appendChild(tr);
  });

  const totalEl = document.getElementById('venda-total-display');
  if (totalEl) totalEl.textContent = moeda(total);
}

function renderProdutos() {
  const tbody = document.getElementById('tbody-produtos');
  limparElemento(tbody);

  produtosCache.forEach((p) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(p.nome));
    tr.appendChild(criarCelula(p.tipo || 'OUTRO'));
    tr.appendChild(criarCelula(moeda(p.preco_atual)));
    tr.appendChild(criarCelula(String(p.estoque_atual)));

    const statusOk = Number(p.estoque_atual) > Number(p.estoque_minimo);
    tr.appendChild(criarBadge(statusOk ? 'OK' : 'BAIXO', statusOk ? 'ok' : 'err'));

    const tdAcao = document.createElement('td');
    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'btn btn-secondary btn-sm';
    btnEdit.textContent = 'Editar';
    btnEdit.addEventListener('click', () => {
      document.getElementById('prod-id').value = p.id;
      document.getElementById('prod-nome').value = p.nome;
      document.getElementById('prod-tipo').value = p.tipo || 'LANCHE';
      document.getElementById('prod-preco').value = p.preco_atual;
      document.getElementById('prod-estoque-min').value = p.estoque_minimo;
      openSubpage('produtos');
      showFeedback(`Editando: ${p.nome}`);
    });
    tdAcao.appendChild(btnEdit);
    tr.appendChild(tdAcao);
    tbody?.appendChild(tr);
  });
}

function atualizarKpiVendasHoje(vendas) {
  const el = document.getElementById('kpi-vendas-hoje');
  if (!el) return;
  const hoje = new Date().toLocaleDateString('pt-BR');
  const totalHoje = (vendas || [])
    .filter((v) => v.status !== 'CANCELADA')
    .filter((v) => v.created_at && new Date(v.created_at).toLocaleDateString('pt-BR') === hoje)
    .reduce((acc, v) => acc + Number(v.valor_total || 0), 0);
  el.textContent = moeda(totalHoje);
}

async function carregarTudo() {
  try {
    const [produtosResp, alunosResp] = await Promise.all([
      apiFetch(`${API_BASE}/produtos`).catch(() => []),
      apiFetch(ALUNOS_BOOTSTRAP_API).catch(() => [])
    ]);
    produtosCache = normalizarLista(produtosResp, ['produtos', 'data', 'items']);
    alunosCache = normalizarLista(alunosResp, ['alunos', 'data', 'items']);
    preencherSelects();
    renderProdutos();

    const [movsResp, vendasResp, fiadosResp, creditosResp] = await Promise.all([
      apiFetch(`${API_BASE}/estoque/movimentos`).catch(() => []),
      apiFetch(`${API_BASE}/vendas`).catch(() => []),
      apiFetch(`${API_BASE}/fiados-atrasados`).catch(() => []),
      apiFetch(`${API_BASE}/creditos`).catch(() => [])
    ]);

    atualizarKpiVendasHoje(normalizarLista(vendasResp, ['vendas', 'data', 'items']));
    renderMovimentos(normalizarLista(movsResp, ['movimentos', 'data', 'items']));
    renderVendas(normalizarLista(vendasResp, ['vendas', 'data', 'items']));
    renderFiadosAtrasados(normalizarLista(fiadosResp, ['fiados', 'data', 'items']));
    renderCreditos(normalizarLista(creditosResp, ['creditos', 'data', 'items']));
  } catch (err) {
    if (err?.message !== 'Sem sessão' && err?.message !== '401 Unauthorized') {
      showFeedback(`Falha ao carregar cantina: ${err.message}`, 'error');
    }
  }
}

function renderMovimentos(lista) {
  const tbody = document.getElementById('tbody-movimentos');
  limparElemento(tbody);
  (lista || []).forEach((m) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(m.created_at ? new Date(m.created_at).toLocaleDateString('pt-BR') : '—'));
    tr.appendChild(criarCelula(m.produto_nome || m.produto_id));
    tr.appendChild(criarCelula(m.tipo));
    tr.appendChild(criarCelula(String(m.quantidade)));
    tr.appendChild(criarCelula(m.observacao || '—'));
    tbody?.appendChild(tr);
  });
}

function renderVendas(lista) {
  const tbody = document.getElementById('tbody-vendas');
  limparElemento(tbody);
  (lista || []).forEach((v) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(v.created_at ? new Date(v.created_at).toLocaleDateString('pt-BR') : '—'));
    tr.appendChild(criarCelula(v.aluno_nome || 'Avulsa'));
    tr.appendChild(criarCelula(moeda(v.valor_total)));
    const tipoBadge = v.status === 'PAGA' ? 'ok' : v.status === 'FIADO' ? 'warn' : 'err';
    tr.appendChild(criarBadge(v.status, tipoBadge));
    tr.appendChild(criarCelula('—'));
    tbody?.appendChild(tr);
  });
}

function renderFiadosAtrasados(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  const kpiEl = document.getElementById('kpi-fiados-atrasados');
  if (kpiEl) kpiEl.textContent = String(arr.length);
  const tbody = document.getElementById('tbody-fiados-atrasados');
  limparElemento(tbody);
  arr.forEach((f) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(f.aluno_nome || f.aluno_id));
    tr.appendChild(criarCelula(moeda(f.valor_total)));
    tr.appendChild(criarCelula(`${f.dias_uteis_em_aberto} dias`));
    tr.appendChild(criarCelula(f.fiado_data_limite || '—'));
    tbody?.appendChild(tr);
  });
}

function renderCreditos(lista) {
  const tbody = document.getElementById('tbody-creditos');
  limparElemento(tbody);
  (lista || []).forEach((c) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(c.aluno_nome || c.aluno_id));
    tr.appendChild(criarCelula(moeda(c.limite)));
    tr.appendChild(criarBadge(c.bloqueado ? 'BLOQUEADO' : 'LIBERADO', c.bloqueado ? 'err' : 'ok'));
    tr.appendChild(criarCelula(c.motivo_bloqueio || '—'));
    tbody?.appendChild(tr);
  });
}

document.getElementById('btn-add-item')?.addEventListener('click', () => {
  const prodId = document.getElementById('item-produto').value;
  const qtd = Number(document.getElementById('item-qtd').value || 0);
  const prod = produtosCache.find((p) => p.id === prodId);
  if (!prod || qtd <= 0) {
    showFeedback('Selecione um produto e uma quantidade válida.', 'error');
    return;
  }
  if (qtd > prod.estoque_atual) {
    showFeedback(`Estoque insuficiente! Disponível: ${prod.estoque_atual}.`, 'error');
    return;
  }
  carrinho.push({
    produto_id: prod.id,
    nome: prod.nome,
    quantidade: qtd,
    preco_unitario: Number(prod.preco_atual)
  });
  renderCarrinho();
});

document.getElementById('btn-finalizar-venda')?.addEventListener('click', async () => {
  if (!carrinho.length) {
    showFeedback('Adicione pelo menos um item à venda.', 'error');
    return;
  }
  const forma = document.getElementById('venda-forma').value;
  const alunoId = document.getElementById('venda-aluno').value || null;
  if (forma === 'FIADO' && !alunoId) {
    showFeedback('Para venda fiado, selecione um aluno matriculado.', 'error');
    return;
  }
  try {
    await apiFetch(`${API_BASE}/vendas`, {
      method: 'POST',
      body: JSON.stringify({
        aluno_id: alunoId,
        forma_pagamento: forma,
        total_parcelas: forma === 'CREDITO' ? Number(document.getElementById('venda-parcelas').value) : 1,
        fiado_autorizado: forma === 'FIADO',
        exceder_limite_autorizado: document.getElementById('venda-exceder-limite').checked,
        motivo_fiado: document.getElementById('venda-motivo-fiado').value || null,
        itens: carrinho
      })
    });
    carrinho = [];
    renderCarrinho();
    showFeedback('Venda registrada com sucesso!');
    await carregarTudo();
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('form-produto')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('prod-id').value;
  const payload = {
    nome: document.getElementById('prod-nome').value.trim(),
    tipo: document.getElementById('prod-tipo').value,
    preco_atual: Number(document.getElementById('prod-preco').value),
    estoque_minimo: Number(document.getElementById('prod-estoque-min').value)
  };
  try {
    await apiFetch(id ? `${API_BASE}/produtos/${id}` : `${API_BASE}/produtos`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload)
    });
    document.getElementById('form-produto').reset();
    document.getElementById('prod-id').value = '';
    showFeedback('Produto salvo!');
    await carregarTudo();
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('btn-limpar-produto')?.addEventListener('click', () => {
  document.getElementById('form-produto').reset();
  document.getElementById('prod-id').value = '';
});

document.getElementById('form-movimento')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const tipo = document.getElementById('mov-tipo').value;
  let qtd = Number(document.getElementById('mov-qtd').value);
  if (tipo === 'PERDA' && qtd > 0) qtd = -qtd;
  try {
    await apiFetch(`${API_BASE}/estoque/movimentos`, {
      method: 'POST',
      body: JSON.stringify({
        produto_id: document.getElementById('mov-produto').value,
        tipo,
        quantidade: qtd,
        observacao: document.getElementById('mov-obs').value.trim() || null
      })
    });
    document.getElementById('form-movimento').reset();
    showFeedback('Movimento de estoque registrado!');
    await carregarTudo();
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('form-credito')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiFetch(`${API_BASE}/creditos`, {
      method: 'PUT',
      body: JSON.stringify({
        aluno_id: document.getElementById('cred-aluno').value,
        limite: Number(document.getElementById('cred-limite').value),
        bloqueado: document.getElementById('cred-bloqueado').checked,
        motivo_bloqueio: document.getElementById('cred-motivo').value.trim() || null
      })
    });
    showFeedback('Crédito atualizado!');
    await carregarTudo();
  } catch (err) {
    showFeedback(err.message, 'error');
  }
});

document.getElementById('btn-recarregar-fiados')?.addEventListener('click', carregarTudo);
document.getElementById('btn-atualizar-cantina')?.addEventListener('click', async () => {
  await carregarTudo();
  showFeedback('Dados atualizados direto do servidor/banco.');
});

configurarAbas();
configurarCamposVenda();
carregarTudo();