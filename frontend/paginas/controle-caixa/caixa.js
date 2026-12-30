const API_BASE = '/api/caixa';
const STORAGE_SESSAO = 'fut10_sessao';
const ROTA_LOGIN = '../login/login.html';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const el = {
  badgeStatus: document.getElementById('badge-status'),
  textoRef: document.getElementById('texto-ref'),
  usuarioNome: document.getElementById('usuario-nome'),
  usuarioPerfil: document.getElementById('usuario-perfil'),
  btnAtualizar: document.getElementById('btn-atualizar'),
  btnSair: document.getElementById('btn-sair'),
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

function lerSessao() {
  try {
    const raw = sessionStorage.getItem(STORAGE_SESSAO);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function obterToken() {
  const sessao = lerSessao();
  return (
    sessao?.token ||
    sessionStorage.getItem('fut10_token') ||
    localStorage.getItem('fut10_token') ||
    localStorage.getItem('token') ||
    ''
  );
}

function obterUsuarioSalvo() {
  const sessao = lerSessao();
  if (sessao?.nome || sessao?.usuario || sessao?.perfil) {
    return {
      nome: sessao.nome || sessao.usuario || 'Usuário',
      perfil: sessao.perfil || 'USER',
    };
  }
  const raw = localStorage.getItem('fut10_usuario') || localStorage.getItem('usuario');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function sairDoSistema() {
  sessionStorage.removeItem(STORAGE_SESSAO);
  sessionStorage.removeItem('fut10_token');
  localStorage.removeItem('fut10_token');
  localStorage.removeItem('token');
  localStorage.removeItem('fut10_usuario');
  localStorage.removeItem('usuario');
  window.location.href = ROTA_LOGIN;
}

function hojeBrasilIso() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const ano = partes.find((p) => p.type === 'year')?.value;
  const mes = partes.find((p) => p.type === 'month')?.value;
  const dia = partes.find((p) => p.type === 'day')?.value;
  return `${ano}-${mes}-${dia}`;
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
  el.alerta.className = tipo === 'ok' ? 'feedback-banner is-ok' : 'feedback-banner';
}

function limparAlerta() {
  el.alerta.className = 'feedback-banner is-hidden';
  el.alerta.textContent = '';
}

async function apiFetch(caminho, opcoes = {}) {
  const token = obterToken();
  const headers = {
    ...(opcoes.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opcoes.headers || {}),
  };

  const resp = await fetch(`${API_BASE}${caminho}`, {
    credentials: 'same-origin',
    ...opcoes,
    headers,
  });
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

function criarBadge(status) {
  const s = String(status || 'SEM_CAIXA').toUpperCase();
  const span = document.createElement('span');
  span.className = 'badge';
  if (s === 'ABERTO') span.classList.add('badge-aberto');
  else if (s === 'REABERTO') span.classList.add('badge-reaberto');
  else if (s === 'FECHADO') span.classList.add('badge-fechado');
  else span.classList.add('badge-neutro');
  span.textContent = s;
  return span;
}

function aplicarBadgeStatus(status) {
  const badge = criarBadge(status);
  el.badgeStatus.className = badge.className;
  el.badgeStatus.textContent = badge.textContent;
}

function renderizarResumoLista(target, caixa) {
  target.replaceChildren();
  if (!caixa) return;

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
    [
      'Diferença',
      caixa.diferenca !== null && caixa.diferenca !== undefined
        ? formatarMoeda(caixa.diferenca)
        : '—',
    ],
    ['Abertura', `${caixa.usuario_abertura_nome || '—'} (${formatarDataHora(caixa.aberto_em)})`],
    [
      'Fechamento',
      caixa.fechado_em
        ? `${caixa.usuario_fechamento_nome || '—'} (${formatarDataHora(caixa.fechado_em)})`
        : '—',
    ],
  ];

  const fragment = document.createDocumentFragment();
  for (const [rotulo, valor] of itens) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = rotulo;
    dd.textContent = String(valor ?? '—');
    div.append(dt, dd);
    fragment.appendChild(div);
  }
  target.appendChild(fragment);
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
    el.resumoVazio.classList.remove('is-hidden');
    el.resumoLista.classList.add('is-hidden');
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

  el.resumoVazio.classList.add('is-hidden');
  el.resumoLista.classList.remove('is-hidden');
  renderizarResumoLista(el.resumoLista, caixa);

  const podeFechar = caixa.status === 'ABERTO' || caixa.status === 'REABERTO';
  const podeReabrir = caixa.status === 'FECHADO';
  el.btnAbrirModal.disabled = podeFechar;
  el.btnFecharModal.disabled = !podeFechar;
  el.btnReabrirModal.disabled = !podeReabrir;
}

function criarLinhaVazia(colspan, texto) {
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = colspan;
  td.className = 'meta';
  td.textContent = texto;
  tr.appendChild(td);
  return tr;
}

async function carregarAtual() {
  const caixa = await apiFetch('/atual');
  renderizarCaixaAtual(caixa);
}

async function carregarHistorico() {
  const linhas = await apiFetch('/historico');
  el.tbodyHistorico.replaceChildren();

  if (!Array.isArray(linhas) || linhas.length === 0) {
    el.tbodyHistorico.appendChild(criarLinhaVazia(6, 'Nenhum caixa registrado.'));
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const c of linhas) {
    const tr = document.createElement('tr');

    const tdData = document.createElement('td');
    tdData.textContent = formatarData(c.data_referencia);

    const tdStatus = document.createElement('td');
    tdStatus.appendChild(criarBadge(c.status));

    const tdInicial = document.createElement('td');
    tdInicial.textContent = formatarMoeda(c.saldo_inicial);

    const tdFinal = document.createElement('td');
    tdFinal.textContent = formatarMoeda(c.saldo_final);

    const tdOps = document.createElement('td');
    tdOps.textContent = `${c.usuario_abertura_nome || '—'} / ${c.usuario_fechamento_nome || '—'}`;

    const tdAcao = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary';
    btn.dataset.verCaixa = String(c.id || '');
    btn.textContent = 'Ver';
    tdAcao.appendChild(btn);

    tr.append(tdData, tdStatus, tdInicial, tdFinal, tdOps, tdAcao);
    fragment.appendChild(tr);
  }
  el.tbodyHistorico.appendChild(fragment);
}

async function carregarReaberturas() {
  const linhas = await apiFetch('/reaberturas');
  el.tbodyReaberturas.replaceChildren();

  if (!Array.isArray(linhas) || linhas.length === 0) {
    el.tbodyReaberturas.appendChild(criarLinhaVazia(4, 'Nenhuma reabertura registrada.'));
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const r of linhas) {
    const tr = document.createElement('tr');

    const tdData = document.createElement('td');
    tdData.textContent = formatarDataHora(r.created_at);

    const tdRef = document.createElement('td');
    tdRef.textContent = formatarData(r.data_referencia);

    const tdUsuario = document.createElement('td');
    tdUsuario.textContent = r.usuario_nome || '—';

    const tdMotivo = document.createElement('td');
    tdMotivo.textContent = r.motivo || '—';

    tr.append(tdData, tdRef, tdUsuario, tdMotivo);
    fragment.appendChild(tr);
  }
  el.tbodyReaberturas.appendChild(fragment);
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

/* Abas / Subnavegação */
document.querySelectorAll('.subnav-btn').forEach((botao) => {
  botao.addEventListener('click', () => {
    const alvo = botao.dataset.aba;
    document.querySelectorAll('.subnav-btn').forEach((b) => {
      const ativa = b === botao;
      b.classList.toggle('is-active', ativa);
      b.setAttribute('aria-selected', String(ativa));
    });
    document.getElementById('painel-atual').classList.toggle('is-hidden', alvo !== 'atual');
    document.getElementById('painel-historico').classList.toggle('is-hidden', alvo !== 'historico');
    document.getElementById('painel-reaberturas').classList.toggle('is-hidden', alvo !== 'reaberturas');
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
  el.abrirData.value = hojeBrasilIso();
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
  const id = String(btn.dataset.verCaixa || '').trim();
  if (!UUID_REGEX.test(id)) {
    mostrarAlerta('ID de caixa inválido.');
    return;
  }
  limparAlerta();
  try {
    const detalhe = await apiFetch(`/${id}`);
    renderizarResumoLista(el.detalheConteudo, detalhe);
    el.modalDetalhe.showModal();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.btnAtualizar.addEventListener('click', atualizarTudo);
el.btnSair.addEventListener('click', sairDoSistema);

const usuario = obterUsuarioSalvo();
if (usuario?.nome) {
  el.usuarioNome.textContent = usuario.nome;
  el.usuarioPerfil.textContent = usuario.perfil || 'USER';
}

atualizarTudo();