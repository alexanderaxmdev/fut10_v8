const API_BASE = '/api/cantina';
const ALUNOS_API = '/api/alunos-familias';
const STORAGE_SESSAO = 'fut10_sessao';
const ROTA_LOGIN = '../login/login.html';

let produtosCache = [];
let alunosCache = [];
let carrinho = [];

function getSessao() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_SESSAO) || 'null');
  } catch {
    return null;
  }
}

function getToken() {
  const sessao = getSessao();
  return sessao?.token || null;
}

function limparElemento(el) {
  if (el) el.replaceChildren();
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3600);
}

function moeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function redirecionarLogin(msg) {
  try {
    sessionStorage.removeItem(STORAGE_SESSAO);
  } catch {
    // Ignora restrição de storage
  }
  if (msg) toast(msg);
  setTimeout(() => {
    window.location.replace(ROTA_LOGIN);
  }, 900);
}

async function apiFetch(url, options = {}) {
  const sessao = getSessao();
  const token = getToken();

  // Só bloqueia na entrada se não houver sessão nenhuma nem token
  if (!sessao && !token) {
    redirecionarLogin('Sessão não encontrada. Faça login novamente.');
    throw new Error('Sem sessão');
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const resp = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  if (resp.status === 401) {
    redirecionarLogin('Sessão expirada (401). Redirecionando para o login...');
    throw new Error('401 Unauthorized');
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = data.erro || data.error || data.message || `Erro ${resp.status}`;
    toast(msg);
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

/* Troca de abas */
function configurarAbas() {
  const botoes = document.querySelectorAll('.tab-btn');
  const paineis = document.querySelectorAll('.panel');
  botoes.forEach((btn) => {
    btn.addEventListener('click', () => {
      const alvo = btn.dataset.tab;
      botoes.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      paineis.forEach((p) => p.classList.toggle('active', p.id === `panel-${alvo}`));
    });
  });
}

/* Regras dinâmicas do formulário de venda */
function configurarCamposVenda() {
  const forma = document.getElementById('venda-forma');
  const wrapParcelas = document.getElementById('wrap-parcelas');
  const wrapMotivo = document.getElementById('wrap-motivo-fiado');
  const wrapExceder = document.getElementById('wrap-exceder-limite');

  forma.addEventListener('change', () => {
    const v = forma.value;
    wrapParcelas.hidden = v !== 'CREDITO';
    wrapMotivo.hidden = v !== 'FIADO';
    wrapExceder.hidden = v !== 'FIADO';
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
    limparElemento(sel);
    produtosCache.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.nome} — ${moeda(p.preco_atual)} (Est: ${p.estoque_atual})`;
      sel.appendChild(opt);
    });
  });

  limparElemento(selVendaAluno);
  const avulsa = document.createElement('option');
  avulsa.value = '';
  avulsa.textContent = 'Venda avulsa (sem aluno)';
  selVendaAluno.appendChild(avulsa);

  limparElemento(selCredAluno);
  alunosCache.forEach((a) => {
    const nome = a.nome_completo || a.nome || 'Aluno';
    const opt1 = document.createElement('option');
    opt1.value = a.id;
    opt1.textContent = nome;
    selVendaAluno.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = a.id;
    opt2.textContent = nome;
    selCredAluno.appendChild(opt2);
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
    btnRem.className = 'btn btn-ghost';
    btnRem.textContent = 'Remover';
    btnRem.addEventListener('click', () => {
      carrinho.splice(idx, 1);
      renderCarrinho();
    });
    tdAcao.appendChild(btnRem);
    tr.appendChild(tdAcao);

    tbody.appendChild(tr);
  });

  document.getElementById('venda-total-display').textContent = moeda(total);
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
    btnEdit.className = 'btn btn-ghost';
    btnEdit.textContent = 'Editar';
    btnEdit.addEventListener('click', () => {
      document.getElementById('prod-id').value = p.id;
      document.getElementById('prod-nome').value = p.nome;
      document.getElementById('prod-tipo').value = p.tipo || 'LANCHE';
      document.getElementById('prod-preco').value = p.preco_atual;
      document.getElementById('prod-estoque-min').value = p.estoque_minimo;
      toast(`Editando: ${p.nome}`);
    });
    tdAcao.appendChild(btnEdit);
    tr.appendChild(tdAcao);
    tbody.appendChild(tr);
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
      apiFetch(ALUNOS_API).catch(() => []),
    ]);
    produtosCache = normalizarLista(produtosResp, ['produtos', 'data', 'items']);
    alunosCache = normalizarLista(alunosResp, ['alunos', 'data', 'items']);
    preencherSelects();
    renderProdutos();

    const [movsResp, vendasResp, fiadosResp, creditosResp] = await Promise.all([
      apiFetch(`${API_BASE}/estoque/movimentos`).catch(() => []),
      apiFetch(`${API_BASE}/vendas`).catch(() => []),
      apiFetch(`${API_BASE}/fiados-atrasados`).catch(() => []),
      apiFetch(`${API_BASE}/creditos`).catch(() => []),
    ]);

    const movs = normalizarLista(movsResp, ['movimentos', 'data', 'items']);
    const vendas = normalizarLista(vendasResp, ['vendas', 'data', 'items']);
    const fiados = normalizarLista(fiadosResp, ['fiados', 'data', 'items']);
    const creditos = normalizarLista(creditosResp, ['creditos', 'data', 'items']);

    atualizarKpiVendasHoje(vendas);
    renderMovimentos(movs);
    renderVendas(vendas);
    renderFiadosAtrasados(fiados);
    renderCreditos(creditos);
  } catch {
    // erro já tratado em apiFetch / toast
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
    tbody.appendChild(tr);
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
    tbody.appendChild(tr);
  });
}

function renderFiadosAtrasados(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  document.getElementById('kpi-fiados-atrasados').textContent = String(arr.length);
  const tbody = document.getElementById('tbody-fiados-atrasados');
  limparElemento(tbody);
  arr.forEach((f) => {
    const tr = document.createElement('tr');
    tr.appendChild(criarCelula(f.aluno_nome || f.aluno_id));
    tr.appendChild(criarCelula(moeda(f.valor_total)));
    tr.appendChild(criarCelula(`${f.dias_uteis_em_aberto} dias`));
    tr.appendChild(criarCelula(f.fiado_data_limite || '—'));
    tbody.appendChild(tr);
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
    tbody.appendChild(tr);
  });
}

/* Eventos */
document.getElementById('btn-add-item').addEventListener('click', () => {
  const prodId = document.getElementById('item-produto').value;
  const qtd = Number(document.getElementById('item-qtd').value || 0);
  const prod = produtosCache.find((p) => p.id === prodId);
  if (!prod || qtd <= 0) {
    toast('Selecione um produto e uma quantidade válida.');
    return;
  }
  if (qtd > prod.estoque_atual) {
    toast(`Estoque insuficiente! Disponível: ${prod.estoque_atual}.`);
    return;
  }
  carrinho.push({
    produto_id: prod.id,
    nome: prod.nome,
    quantidade: qtd,
    preco_unitario: Number(prod.preco_atual),
  });
  renderCarrinho();
});

document.getElementById('btn-finalizar-venda').addEventListener('click', async () => {
  if (!carrinho.length) {
    toast('Adicione pelo menos um item à venda.');
    return;
  }
  const forma = document.getElementById('venda-forma').value;
  const alunoId = document.getElementById('venda-aluno').value || null;
  if (forma === 'FIADO' && !alunoId) {
    toast('Para venda fiado, selecione um aluno matriculado.');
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
        itens: carrinho,
      }),
    });
    carrinho = [];
    renderCarrinho();
    toast('Venda registrada com sucesso!');
    await carregarTudo();
  } catch {
    // toast já exibido
  }
});

document.getElementById('form-produto').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('prod-id').value;
  const payload = {
    nome: document.getElementById('prod-nome').value.trim(),
    tipo: document.getElementById('prod-tipo').value,
    preco_atual: Number(document.getElementById('prod-preco').value),
    estoque_minimo: Number(document.getElementById('prod-estoque-min').value),
  };
  try {
    await apiFetch(id ? `${API_BASE}/produtos/${id}` : `${API_BASE}/produtos`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    document.getElementById('form-produto').reset();
    document.getElementById('prod-id').value = '';
    toast('Produto salvo!');
    await carregarTudo();
  } catch {
    // toast já exibido
  }
});

document.getElementById('btn-limpar-produto').addEventListener('click', () => {
  document.getElementById('form-produto').reset();
  document.getElementById('prod-id').value = '';
});

document.getElementById('form-movimento').addEventListener('submit', async (e) => {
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
        observacao: document.getElementById('mov-obs').value.trim() || null,
      }),
    });
    document.getElementById('form-movimento').reset();
    toast('Movimento de estoque registrado!');
    await carregarTudo();
  } catch {
    // toast já exibido
  }
});

document.getElementById('form-credito').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiFetch(`${API_BASE}/creditos`, {
      method: 'PUT',
      body: JSON.stringify({
        aluno_id: document.getElementById('cred-aluno').value,
        limite: Number(document.getElementById('cred-limite').value),
        bloqueado: document.getElementById('cred-bloqueado').checked,
        motivo_bloqueio: document.getElementById('cred-motivo').value.trim() || null,
      }),
    });
    toast('Crédito atualizado!');
    await carregarTudo();
  } catch {
    // toast já exibido
  }
});

document.getElementById('btn-recarregar-fiados').addEventListener('click', carregarTudo);

configurarAbas();
configurarCamposVenda();
carregarTudo();