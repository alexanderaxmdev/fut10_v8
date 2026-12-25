const API_BASE = '/api/admin';

const el = {
  usuarioLogado: document.getElementById('usuario-logado'),
  btnAtualizar: document.getElementById('btn-atualizar'),
  alerta: document.getElementById('alerta'),
  tbodyUsuarios: document.getElementById('tbody-usuarios'),
  btnNovoUsuario: document.getElementById('btn-novo-usuario'),
  modalUsuario: document.getElementById('modal-usuario'),
  modalUsuarioTitulo: document.getElementById('modal-usuario-titulo'),
  formUsuario: document.getElementById('form-usuario'),
  usrId: document.getElementById('usr-id'),
  usrNome: document.getElementById('usr-nome'),
  usrLogin: document.getElementById('usr-login'),
  usrPerfil: document.getElementById('usr-perfil'),
  usrSenha: document.getElementById('usr-senha'),
  usrSenhaHint: document.getElementById('usr-senha-hint'),
  usrAtivo: document.getElementById('usr-ativo'),
  selectPerfilPerm: document.getElementById('select-perfil-perm'),
  selectUsuarioPerm: document.getElementById('select-usuario-perm'),
  btnSalvarPerfilPerm: document.getElementById('btn-salvar-perfil-perm'),
  btnSalvarUsuarioPerm: document.getElementById('btn-salvar-usuario-perm'),
  btnPresetAlessandra: document.getElementById('btn-preset-alessandra'),
  btnPresetVinicius: document.getElementById('btn-preset-vinicius'),
  tbodyPermissoes: document.getElementById('tbody-permissoes'),
  filtroLoginSucesso: document.getElementById('filtro-login-sucesso'),
  btnFiltrarLogin: document.getElementById('btn-filtrar-login'),
  tbodyAcessos: document.getElementById('tbody-acessos'),
  formConfig: document.getElementById('form-config'),
  cfgChave: document.getElementById('cfg-chave'),
  cfgValor: document.getElementById('cfg-valor'),
  cfgDescricao: document.getElementById('cfg-descricao'),
  tbodyConfiguracoes: document.getElementById('tbody-configuracoes'),
  formComponente: document.getElementById('form-componente'),
  cmpId: document.getElementById('cmp-id'),
  cmpBloco: document.getElementById('cmp-bloco'),
  cmpCodigo: document.getElementById('cmp-codigo'),
  cmpTitulo: document.getElementById('cmp-titulo'),
  cmpWidget: document.getElementById('cmp-widget'),
  cmpOrdem: document.getElementById('cmp-ordem'),
  cmpAtivo: document.getElementById('cmp-ativo'),
  tbodyDashboard: document.getElementById('tbody-dashboard'),
  filtroAuditTabela: document.getElementById('filtro-audit-tabela'),
  filtroAuditAcao: document.getElementById('filtro-audit-acao'),
  btnFiltrarAudit: document.getElementById('btn-filtrar-audit'),
  tbodyAuditoria: document.getElementById('tbody-auditoria'),
  modalAudit: document.getElementById('modal-audit'),
  auditJson: document.getElementById('audit-json'),
};

let usuariosCache = [];
let matrizPermissoes = {
  permissoes: [],
  perfil_permissao: [],
  usuario_permissao: [],
  usuario_permissao_custom: [],
};
let componentesCache = [];
let auditoriaCache = [];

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

  if (!resp.ok) {
    throw new Error(data.mensagem || data.error || 'Erro na requisição.');
  }
  return data;
}

/* Usuários */
function renderizarUsuarios() {
  if (!usuariosCache.length) {
    el.tbodyUsuarios.innerHTML = '<tr><td colspan="5" class="meta">Nenhum usuário encontrado.</td></tr>';
    return;
  }
  el.tbodyUsuarios.innerHTML = usuariosCache
    .map(
      (u) => `
      <tr>
        <td>${u.nome}</td>
        <td>${u.login_usuario || '—'}</td>
        <td>${u.perfil}</td>
        <td><span class="${u.ativo ? 'tag-ok' : 'tag-off'}">${u.ativo ? 'ATIVO' : 'INATIVO'}</span></td>
        <td><button type="button" class="btn btn-secundario" data-editar-usuario="${u.id}">Editar</button></td>
      </tr>
    `
    )
    .join('');

  const atualSel = el.selectUsuarioPerm.value;
  el.selectUsuarioPerm.innerHTML = usuariosCache
    .map((u) => `<option value="${u.id}">${u.nome} (${u.perfil})</option>`)
    .join('');
  if (atualSel && usuariosCache.some((u) => u.id === atualSel)) {
    el.selectUsuarioPerm.value = atualSel;
  }
}

async function carregarUsuarios() {
  usuariosCache = await apiFetch('/usuarios');
  renderizarUsuarios();
}

/* Permissões */
function renderizarMatrizPermissoes() {
  const perfilSel = el.selectPerfilPerm.value;
  const usuarioSel = el.selectUsuarioPerm.value;

  const perfilSet = new Set(
    matrizPermissoes.perfil_permissao
      .filter((x) => x.perfil === perfilSel)
      .map((x) => x.permissao_id)
  );
  const userSet = new Set(
    matrizPermissoes.usuario_permissao
      .filter((x) => x.usuario_id === usuarioSel)
      .map((x) => x.permissao_id)
  );
  const customMap = new Map(
    matrizPermissoes.usuario_permissao_custom
      .filter((x) => x.usuario_id === usuarioSel)
      .map((x) => [x.permissao_id, x.permitido])
  );

  if (!matrizPermissoes.permissoes.length) {
    el.tbodyPermissoes.innerHTML = '<tr><td colspan="5" class="meta">Nenhuma permissão cadastrada.</td></tr>';
    return;
  }

  el.tbodyPermissoes.innerHTML = matrizPermissoes.permissoes
    .map((p) => {
      const customVal = customMap.has(p.id) ? String(customMap.get(p.id)) : '';
      return `
        <tr>
          <td><code>${p.codigo}</code></td>
          <td>${p.descricao || '—'}</td>
          <td><input type="checkbox" data-perm-perfil="${p.id}" ${perfilSet.has(p.id) ? 'checked' : ''} /></td>
          <td><input type="checkbox" data-perm-usuario="${p.id}" ${userSet.has(p.id) ? 'checked' : ''} /></td>
          <td>
            <select data-perm-custom="${p.id}">
              <option value="" ${customVal === '' ? 'selected' : ''}>Padrão</option>
              <option value="true" ${customVal === 'true' ? 'selected' : ''}>Permitir</option>
              <option value="false" ${customVal === 'false' ? 'selected' : ''}>Bloquear</option>
            </select>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function carregarPermissoes() {
  matrizPermissoes = await apiFetch('/permissoes');
  renderizarMatrizPermissoes();
}

/* Histórico de Acessos */
async function carregarAcessos() {
  const params = new URLSearchParams();
  if (el.filtroLoginSucesso.value) params.set('sucesso', el.filtroLoginSucesso.value);
  const linhas = await apiFetch(`/historico-login${params.toString() ? `?${params}` : ''}`);

  if (!linhas.length) {
    el.tbodyAcessos.innerHTML = '<tr><td colspan="5" class="meta">Nenhum acesso registrado.</td></tr>';
    return;
  }
  el.tbodyAcessos.innerHTML = linhas
    .map(
      (h) => `
      <tr>
        <td>${formatarDataHora(h.created_at)}</td>
        <td>${h.usuario_nome || '—'}</td>
        <td>${h.login_usuario || '—'}</td>
        <td>${h.ip_address || '—'}</td>
        <td><span class="${h.sucesso ? 'tag-ok' : 'tag-off'}">${h.sucesso ? 'SUCESSO' : 'FALHA'}</span></td>
      </tr>
    `
    )
    .join('');
}

/* Configurações */
async function carregarConfiguracoes() {
  const linhas = await apiFetch('/configuracoes');
  if (!linhas.length) {
    el.tbodyConfiguracoes.innerHTML = '<tr><td colspan="5" class="meta">Nenhuma configuração encontrada.</td></tr>';
    return;
  }
  el.tbodyConfiguracoes.innerHTML = linhas
    .map(
      (c) => `
      <tr>
        <td><code>${c.chave}</code></td>
        <td>${c.valor}</td>
        <td>${c.descricao || '—'}</td>
        <td>${c.atualizado_por_nome || '—'}</td>
        <td><button type="button" class="btn btn-secundario" data-editar-cfg="${c.chave}">Editar</button></td>
      </tr>
    `
    )
    .join('');

  el.tbodyConfiguracoes.dataset.rows = JSON.stringify(linhas);
}

/* Dashboard Componentes */
async function carregarDashboardComponentes() {
  componentesCache = await apiFetch('/dashboard-componentes');
  if (!componentesCache.length) {
    el.tbodyDashboard.innerHTML = '<tr><td colspan="8" class="meta">Nenhum componente cadastrado.</td></tr>';
    return;
  }
  el.tbodyDashboard.innerHTML = componentesCache
    .map(
      (c) => `
      <tr>
        <td>${c.id}</td>
        <td>${c.ordem}</td>
        <td>${c.bloco}</td>
        <td><code>${c.codigo_componente}</code></td>
        <td>${c.titulo}</td>
        <td>${c.tipo_widget}</td>
        <td><span class="${c.ativo ? 'tag-ok' : 'tag-off'}">${c.ativo ? 'ATIVO' : 'OFF'}</span></td>
        <td><button type="button" class="btn btn-secundario" data-editar-cmp="${c.id}">Editar</button></td>
      </tr>
    `
    )
    .join('');
}

/* Auditoria */
async function carregarAuditoria() {
  const params = new URLSearchParams();
  if (el.filtroAuditTabela.value.trim()) params.set('tabela', el.filtroAuditTabela.value.trim());
  if (el.filtroAuditAcao.value) params.set('acao', el.filtroAuditAcao.value);
  auditoriaCache = await apiFetch(`/audit-log${params.toString() ? `?${params}` : ''}`);

  if (!auditoriaCache.length) {
    el.tbodyAuditoria.innerHTML = '<tr><td colspan="6" class="meta">Nenhum registro de auditoria.</td></tr>';
    return;
  }
  el.tbodyAuditoria.innerHTML = auditoriaCache
    .map(
      (a, idx) => `
      <tr>
        <td>${formatarDataHora(a.created_at)}</td>
        <td><code>${a.tabela_afetada}</code></td>
        <td>${a.acao}</td>
        <td>${a.usuario_nome || '—'}</td>
        <td><code>${String(a.registro_id).slice(0, 8)}…</code></td>
        <td><button type="button" class="btn btn-secundario" data-ver-audit="${idx}">JSON</button></td>
      </tr>
    `
    )
    .join('');
}

async function atualizarTudo() {
  limparAlerta();
  try {
    await Promise.all([
      carregarUsuarios(),
      carregarPermissoes(),
      carregarAcessos(),
      carregarConfiguracoes(),
      carregarDashboardComponentes(),
      carregarAuditoria(),
    ]);
  } catch (err) {
    mostrarAlerta(err.message);
  }
}

/* Abas */
document.querySelectorAll('.aba').forEach((btn) => {
  btn.addEventListener('click', () => {
    const alvo = btn.dataset.aba;
    document.querySelectorAll('.aba').forEach((b) => b.classList.toggle('ativa', b === btn));
    document.querySelectorAll('.painel').forEach((p) => p.classList.add('oculto'));
    document.getElementById(`painel-${alvo}`).classList.remove('oculto');
  });
});

/* Fechar modais */
document.querySelectorAll('[data-fechar]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const modal = document.getElementById(btn.dataset.fechar);
    if (modal) modal.close();
  });
});

/* Modal Usuário */
el.btnNovoUsuario.addEventListener('click', () => {
  el.modalUsuarioTitulo.textContent = 'Novo Usuário';
  el.usrId.value = '';
  el.usrNome.value = '';
  el.usrLogin.value = '';
  el.usrPerfil.value = 'OPERADOR';
  el.usrSenha.value = '';
  el.usrSenha.required = true;
  el.usrSenhaHint.textContent = '(obrigatória ao criar)';
  el.usrAtivo.checked = true;
  el.modalUsuario.showModal();
});

el.tbodyUsuarios.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-editar-usuario]');
  if (!btn) return;
  const u = usuariosCache.find((x) => x.id === btn.dataset.editarUsuario);
  if (!u) return;
  el.modalUsuarioTitulo.textContent = 'Editar Usuário';
  el.usrId.value = u.id;
  el.usrNome.value = u.nome;
  el.usrLogin.value = u.login_usuario || '';
  el.usrPerfil.value = u.perfil;
  el.usrSenha.value = '';
  el.usrSenha.required = false;
  el.usrSenhaHint.textContent = '(deixe em branco para manter)';
  el.usrAtivo.checked = Boolean(u.ativo);
  el.modalUsuario.showModal();
});

el.formUsuario.addEventListener('submit', async (e) => {
  e.preventDefault();
  limparAlerta();
  const id = el.usrId.value;
  const payload = {
    nome: el.usrNome.value.trim(),
    usuario: el.usrLogin.value.trim(),
    perfil: el.usrPerfil.value,
    ativo: el.usrAtivo.checked,
  };
  if (el.usrSenha.value) payload.senha = el.usrSenha.value;

  try {
    if (id) {
      await apiFetch(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      mostrarAlerta('Usuário atualizado.', 'ok');
    } else {
      await apiFetch('/usuarios', { method: 'POST', body: JSON.stringify(payload) });
      mostrarAlerta('Usuário criado.', 'ok');
    }
    el.modalUsuario.close();
    await carregarUsuarios();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

/* Permissões */
el.selectPerfilPerm.addEventListener('change', renderizarMatrizPermissoes);
el.selectUsuarioPerm.addEventListener('change', renderizarMatrizPermissoes);

el.btnSalvarPerfilPerm.addEventListener('click', async () => {
  limparAlerta();
  const ids = [...document.querySelectorAll('[data-perm-perfil]:checked')].map((i) => i.dataset.permPerfil);
  try {
    await apiFetch('/permissoes/perfil', {
      method: 'PUT',
      body: JSON.stringify({ perfil: el.selectPerfilPerm.value, permissao_ids: ids }),
    });
    mostrarAlerta('Permissões do perfil salvas.', 'ok');
    await carregarPermissoes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.btnSalvarUsuarioPerm.addEventListener('click', async () => {
  limparAlerta();
  const usuarioId = el.selectUsuarioPerm.value;
  const ids = [...document.querySelectorAll('[data-perm-usuario]:checked')].map((i) => i.dataset.permUsuario);
  try {
    await apiFetch(`/usuarios/${usuarioId}/permissoes`, {
      method: 'PUT',
      body: JSON.stringify({ permissao_ids: ids }),
    });
    mostrarAlerta('Permissões do usuário salvas.', 'ok');
    await carregarPermissoes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.tbodyPermissoes.addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-perm-custom]');
  if (!sel) return;
  limparAlerta();
  const usuarioId = el.selectUsuarioPerm.value;
  const permissaoId = sel.dataset.permCustom;
  const permitido = sel.value === '' ? null : sel.value === 'true';
  try {
    await apiFetch(`/usuarios/${usuarioId}/permissoes-custom`, {
      method: 'PUT',
      body: JSON.stringify({ permissao_id: permissaoId, permitido }),
    });
    mostrarAlerta('Override customizado atualizado.', 'ok');
    await carregarPermissoes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

async function aplicarPreset(preset) {
  limparAlerta();
  const usuarioId = el.selectUsuarioPerm.value;
  try {
    await apiFetch(`/usuarios/${usuarioId}/preset`, {
      method: 'POST',
      body: JSON.stringify({ preset }),
    });
    mostrarAlerta(`Preset ${preset} aplicado.`, 'ok');
    await carregarPermissoes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
}

el.btnPresetAlessandra.addEventListener('click', () => aplicarPreset('ALESSANDRA'));
el.btnPresetVinicius.addEventListener('click', () => aplicarPreset('VINICIUS'));

/* Configurações */
el.formConfig.addEventListener('submit', async (e) => {
  e.preventDefault();
  limparAlerta();
  try {
    await apiFetch('/configuracoes', {
      method: 'PUT',
      body: JSON.stringify({
        chave: el.cfgChave.value.trim(),
        valor: el.cfgValor.value.trim(),
        descricao: el.cfgDescricao.value.trim() || null,
      }),
    });
    el.formConfig.reset();
    mostrarAlerta('Configuração salva.', 'ok');
    await carregarConfiguracoes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.tbodyConfiguracoes.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-editar-cfg]');
  if (!btn) return;
  const rows = JSON.parse(el.tbodyConfiguracoes.dataset.rows || '[]');
  const c = rows.find((x) => x.chave === btn.dataset.editarCfg);
  if (!c) return;
  el.cfgChave.value = c.chave;
  el.cfgValor.value = c.valor;
  el.cfgDescricao.value = c.descricao || '';
});

/* Dashboard Componentes */
el.formComponente.addEventListener('submit', async (e) => {
  e.preventDefault();
  limparAlerta();
  const payload = {
    bloco: el.cmpBloco.value.trim(),
    codigo_componente: el.cmpCodigo.value.trim(),
    titulo: el.cmpTitulo.value.trim(),
    tipo_widget: el.cmpWidget.value.trim(),
    ordem: Number(el.cmpOrdem.value),
    ativo: el.cmpAtivo.checked,
  };
  if (el.cmpId.value) payload.id = Number(el.cmpId.value);

  try {
    await apiFetch('/dashboard-componentes', { method: 'PUT', body: JSON.stringify(payload) });
    el.formComponente.reset();
    el.cmpId.value = '';
    el.cmpAtivo.checked = true;
    mostrarAlerta('Componente salvo.', 'ok');
    await carregarDashboardComponentes();
  } catch (err) {
    mostrarAlerta(err.message);
  }
});

el.tbodyDashboard.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-editar-cmp]');
  if (!btn) return;
  const c = componentesCache.find((x) => String(x.id) === String(btn.dataset.editarCmp));
  if (!c) return;
  el.cmpId.value = c.id;
  el.cmpBloco.value = c.bloco;
  el.cmpCodigo.value = c.codigo_componente;
  el.cmpTitulo.value = c.titulo;
  el.cmpWidget.value = c.tipo_widget;
  el.cmpOrdem.value = c.ordem;
  el.cmpAtivo.checked = Boolean(c.ativo);
});

/* Filtros Acessos e Auditoria */
el.btnFiltrarLogin.addEventListener('click', () => carregarAcessos().catch((e) => mostrarAlerta(e.message)));
el.btnFiltrarAudit.addEventListener('click', () => carregarAuditoria().catch((e) => mostrarAlerta(e.message)));

el.tbodyAuditoria.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-ver-audit]');
  if (!btn) return;
  const item = auditoriaCache[Number(btn.dataset.verAudit)];
  if (!item) return;
  el.auditJson.textContent = JSON.stringify(item, null, 2);
  el.modalAudit.showModal();
});

el.btnAtualizar.addEventListener('click', atualizarTudo);

const usuario = obterUsuarioSalvo();
if (usuario?.nome) {
  el.usuarioLogado.textContent = `${usuario.nome} (${usuario.perfil || ''})`;
}

atualizarTudo();