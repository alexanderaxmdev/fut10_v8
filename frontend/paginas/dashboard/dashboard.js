/* =====================================================================
   FUT 10 — Dashboard (frontend/paginas/dashboard/dashboard.js)

   Coerente com SQL_FUT10.sql:
   - public.dashboard_componentes: bloco, codigo_componente, titulo,
     tipo_widget, ordem, ativo (pode ser NULL), configuracoes_json (jsonb)
     → a tabela guarda só os METADADOS do card; o "valor" é calculado
       pelo backend e enviado junto (campo "valor").
   - Permissão do card em configuracoes_json.permissao (códigos de public.permissao).
   - Sessão gravada pelo login.js: { usuarioId, usuario, nome, perfil, permissoes, token }
   ===================================================================== */

(() => {
  "use strict";

  const STORAGE_SESSAO = "fut10_sessao";
  const ENDPOINT_DASHBOARD = "/api/dashboard";
  const ROTA_LOGIN = "../login/login.html";
  const TIMEOUT_MS = 15000;

  // Rótulos amigáveis para o enum public.usuario_perfil
  const ROTULOS_PERFIL = {
    ADMIN: "ADMIN",
    PROFESSOR: "PROFESSOR",
    OPERADOR: "OPERADOR",
  };

  // Cards exibidos enquanto o backend não responde.
  // Os códigos devem ser iguais a dashboard_componentes.codigo_componente.
  const COMPONENTES_INICIAIS = [
    { codigo_componente: "alunos_ativos", bloco: "Alunos", titulo: "Alunos ativos", valor: "—", ordem: 1, configuracoes_json: { formato: "inteiro" } },
    { codigo_componente: "vendas_cantina_hoje", bloco: "Cantina", titulo: "Vendas hoje", valor: "—", ordem: 2, configuracoes_json: { permissao: "CANTINA_VENDER", formato: "moeda" } },
    { codigo_componente: "mensalidades_abertas", bloco: "Financeiro", titulo: "Mensalidades abertas", valor: "—", ordem: 3, configuracoes_json: { permissao: "MENSALIDADE_VER", formato: "inteiro" } },
    { codigo_componente: "situacao_caixa", bloco: "Caixa", titulo: "Situação do caixa", valor: "—", ordem: 4, configuracoes_json: { permissao: "CAIXA_ABRIR_FECHAR", formato: "texto" } },
  ];

  const nomeEl = document.getElementById("usuario-nome");
  const perfilEl = document.getElementById("usuario-perfil");
  const gridEl = document.getElementById("grid-componentes");
  const avisoEl = document.getElementById("dash-aviso");
  const btnSair = document.getElementById("btn-sair");
  const btnAtualizar = document.getElementById("btn-atualizar");

  const btnMenuMais = document.getElementById("btn-menu-mais");
  const btnFecharMais = document.getElementById("btn-fechar-mais");
  const sheetMais = document.getElementById("menu-mais-sheet");
  const backdropMais = document.getElementById("menu-mais-backdrop");

  /* -------------------------------- Sessão --------------------------------- */

  function lerSessao() {
    try {
      const bruta = sessionStorage.getItem(STORAGE_SESSAO);
      return bruta ? JSON.parse(bruta) : null;
    } catch {
      return null;
    }
  }

  function irParaLogin() {
    try {
      sessionStorage.removeItem(STORAGE_SESSAO);
    } catch {
      // Ignora restrição de storage
    }
    window.location.replace(ROTA_LOGIN);
  }

  /* ---------------------- Modo demonstração (só local) ---------------------- */
  const HOST_LOCAL = ["localhost", "127.0.0.1", ""].includes(window.location.hostname);
  const PARAM_DEMO = new URLSearchParams(window.location.search).get("demo");
  const MODO_DEMO = HOST_LOCAL && PARAM_DEMO !== null;

  const TODAS_PERMISSOES = [
    "ALUNO_CADASTRAR", "ALUNO_EDITAR", "MATRICULA_GERENCIAR", "CHAMADA_FAZER",
    "CHAMADA_CORRIGIR_MESMO_DIA", "CHAMADA_CORRIGIR_QUALQUER_DATA", "FALTA_APROVAR",
    "MENSALIDADE_VER", "MENSALIDADE_RECEBER", "DESCONTO_CONCEDER", "ESTORNO_AUTORIZAR",
    "CANTINA_VENDER", "FIADO_LIBERAR", "FIADO_LIMITE_ALTERAR", "PRECO_ALTERAR",
    "CAIXA_ABRIR_FECHAR", "CAIXA_REABRIR", "CALENDARIO_GERENCIAR", "RELATORIOS_VER",
    "USUARIOS_GERENCIAR",
  ];

  const SESSOES_DEMO = {
    operador: {
      nome: "Alessandra (demo)", usuario: "alessandra", perfil: "OPERADOR",
      permissoes: [
        "ALUNO_CADASTRAR", "ALUNO_EDITAR", "MATRICULA_GERENCIAR", "MENSALIDADE_VER",
        "MENSALIDADE_RECEBER", "DESCONTO_CONCEDER", "ESTORNO_AUTORIZAR", "CANTINA_VENDER",
        "FIADO_LIBERAR", "FIADO_LIMITE_ALTERAR", "PRECO_ALTERAR", "CAIXA_ABRIR_FECHAR",
        "CAIXA_REABRIR", "CALENDARIO_GERENCIAR", "RELATORIOS_VER",
      ],
    },
    admin: { nome: "Administrador (demo)", usuario: "admin", perfil: "ADMIN", permissoes: TODAS_PERMISSOES },
    vinicius: {
      nome: "Vinícius (demo)", usuario: "vinicius", perfil: "OPERADOR",
      permissoes: ["CHAMADA_FAZER", "CHAMADA_CORRIGIR_MESMO_DIA"],
    },
    professor: {
      nome: "Professor (demo)", usuario: "professor", perfil: "PROFESSOR",
      permissoes: ["CHAMADA_FAZER", "CHAMADA_CORRIGIR_MESMO_DIA"],
    },
  };

  const VALORES_DEMO = {
    alunos_ativos: { valor: 87, formato: "inteiro" },
    vendas_cantina_hoje: { valor: 342.5, formato: "moeda" },
    mensalidades_abertas: { valor: 14, formato: "inteiro" },
    situacao_caixa: { valor: "ABERTO", formato: "texto" },
  };

  let sessao = lerSessao();

  if (MODO_DEMO && !sessao) {
    sessao = {
      usuarioId: "demo",
      ...(SESSOES_DEMO[String(PARAM_DEMO).toLowerCase()] || SESSOES_DEMO.operador),
    };
  }

  if (!sessao || !sessao.usuarioId || !Array.isArray(sessao.permissoes)) {
    irParaLogin();
    return;
  }

  /* ------------------------------ Permissões ------------------------------- */

  function temPermissao(codigoPermissao) {
    if (!codigoPermissao) return true;
    return sessao.permissoes.includes(codigoPermissao);
  }

  function aplicarPermissoes() {
    document.querySelectorAll("[data-permissao]").forEach((el) => {
      const codigo = el.getAttribute("data-permissao");
      el.classList.toggle("is-hidden-by-role", !temPermissao(codigo));
    });

    document.querySelectorAll(".bloco-secao").forEach((secao) => {
      const itens = secao.querySelectorAll("[data-permissao]");
      if (itens.length === 0) return;
      const algumVisivel = Array.from(itens).some(
        (el) => !el.classList.contains("is-hidden-by-role")
      );
      secao.classList.toggle("is-hidden-by-role", !algumVisivel);
    });
  }

  /* -------------------------------- Avisos --------------------------------- */

  function mostrarAviso(texto) {
    if (!avisoEl) return;
    avisoEl.textContent = texto;
    avisoEl.hidden = false;
  }

  function esconderAviso() {
    if (!avisoEl) return;
    avisoEl.textContent = "";
    avisoEl.hidden = true;
  }

  /* ----------------------------- Menu "Mais" ------------------------------- */

  function obterItensFocaveisSheet() {
    if (!sheetMais) return [];
    return Array.from(
      sheetMais.querySelectorAll('a[href]:not(.is-hidden-by-role), button:not([disabled])')
    );
  }

  function abrirMenuMais() {
    if (!sheetMais || !backdropMais || !btnMenuMais) return;
    sheetMais.hidden = false;
    backdropMais.hidden = false;
    document.body.classList.add("menu-mais-aberto");
    btnMenuMais.setAttribute("aria-expanded", "true");
    btnMenuMais.classList.add("nav-item--ativo");
    btnFecharMais?.focus();
  }

  function fecharMenuMais() {
    if (!sheetMais || !backdropMais || !btnMenuMais) return;
    const estavaAberto = !sheetMais.hidden;
    sheetMais.hidden = true;
    backdropMais.hidden = true;
    document.body.classList.remove("menu-mais-aberto");
    btnMenuMais.setAttribute("aria-expanded", "false");
    btnMenuMais.classList.remove("nav-item--ativo");
    if (estavaAberto) btnMenuMais.focus();
  }

  function alternarMenuMais() {
    if (!sheetMais) return;
    if (sheetMais.hidden) abrirMenuMais();
    else fecharMenuMais();
  }

  /* ------------------------------ Indicadores ------------------------------ */

  const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const formatadorInteiro = new Intl.NumberFormat("pt-BR");

  function formatarValor(valor, formato) {
    if (valor === null || valor === undefined || valor === "") return "—";
    const numero = Number(valor);
    if (formato === "moeda" && Number.isFinite(numero)) {
      return formatadorMoeda.format(numero);
    }
    if (formato === "inteiro" && Number.isFinite(numero)) {
      return formatadorInteiro.format(numero);
    }
    return String(valor);
  }

  function renderizarCards(lista) {
    if (!gridEl) return;
    gridEl.replaceChildren();

    const visiveis = (lista || [])
      .filter((item) => {
        if (item.ativo === false) return false;
        const config = item.configuracoes_json || {};
        return temPermissao(config.permissao ?? item.permissao ?? null);
      })
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

    if (visiveis.length === 0) {
      const vazio = document.createElement("article");
      vazio.className = "kpi-card";
      const msg = document.createElement("span");
      msg.className = "kpi-titulo";
      msg.textContent = "Sem indicadores disponíveis para este perfil.";
      vazio.appendChild(msg);
      gridEl.appendChild(vazio);
      return;
    }

    visiveis.forEach((item) => {
      const config = item.configuracoes_json || {};

      const card = document.createElement("article");
      card.className = "kpi-card";

      const bloco = document.createElement("span");
      bloco.className = "kpi-bloco";
      bloco.textContent = item.bloco || "Painel";

      const titulo = document.createElement("h3");
      titulo.className = "kpi-titulo";
      titulo.textContent = item.titulo || item.codigo_componente;

      const valor = document.createElement("span");
      valor.className = "kpi-valor";
      valor.textContent = formatarValor(item.valor, config.formato);

      card.append(bloco, titulo, valor);
      gridEl.appendChild(card);
    });
  }

  async function carregarComponentes() {
    esconderAviso();
    renderizarCards(COMPONENTES_INICIAIS);

    if (MODO_DEMO) {
      renderizarCards(
        COMPONENTES_INICIAIS.map((c) => {
          const demo = VALORES_DEMO[c.codigo_componente] || {};
          return {
            ...c,
            valor: demo.valor ?? "—",
            configuracoes_json: { ...(c.configuracoes_json || {}), formato: demo.formato },
          };
        })
      );
      mostrarAviso("Modo demonstração: valores fictícios, sem conexão com o servidor.");
      return;
    }

    if (btnAtualizar) btnAtualizar.disabled = true;

    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);

    try {
      const headers = { Accept: "application/json" };
      if (sessao.token) headers.Authorization = `Bearer ${sessao.token}`;

      const resp = await fetch(ENDPOINT_DASHBOARD, {
        headers,
        credentials: "same-origin",
        signal: controlador.signal,
      });

      if (resp.status === 401 || resp.status === 403) {
        irParaLogin();
        return;
      }

      if (!resp.ok) {
        mostrarAviso("Não foi possível carregar os indicadores agora. Tente atualizar.");
        return;
      }

      const dados = await resp.json();
      if (Array.isArray(dados?.componentes)) {
        renderizarCards(dados.componentes);
      } else {
        mostrarAviso("Resposta inesperada do servidor ao carregar os indicadores.");
      }
    } catch {
      mostrarAviso("Sem conexão com o servidor. Os indicadores serão exibidos quando ele responder.");
    } finally {
      clearTimeout(timer);
      if (btnAtualizar) btnAtualizar.disabled = false;
    }
  }

  /* -------------------------------- Início --------------------------------- */

  if (nomeEl) nomeEl.textContent = sessao.nome || sessao.usuario || "Usuário";
  if (perfilEl) {
    const perfil = String(sessao.perfil || "").toUpperCase();
    perfilEl.textContent = ROTULOS_PERFIL[perfil] || perfil || "—";
  }

  aplicarPermissoes();
  carregarComponentes();

  btnMenuMais?.addEventListener("click", alternarMenuMais);
  btnFecharMais?.addEventListener("click", fecharMenuMais);
  backdropMais?.addEventListener("click", fecharMenuMais);

  document.addEventListener("keydown", (event) => {
    if (!sheetMais || sheetMais.hidden) return;

    if (event.key === "Escape") {
      fecharMenuMais();
      return;
    }

    if (event.key === "Tab") {
      const focaveis = obterItensFocaveisSheet();
      if (focaveis.length === 0) return;
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];

      if (event.shiftKey && document.activeElement === primeiro) {
        event.preventDefault();
        ultimo.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primeiro.focus();
      }
    }
  });

  btnAtualizar?.addEventListener("click", carregarComponentes);
  btnSair?.addEventListener("click", irParaLogin);
})();
