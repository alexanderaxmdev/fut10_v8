/* =====================================================================
   FUT 10 — Lógica da Tela de Login (frontend/paginas/login/login.js)

   Coerente com SQL_FUT10.sql:
   - public.login.usuario     varchar(60), btrim >= 3, único por lower(usuario)
   - public.login.senha_hash  só hash (validado no backend, nunca no cliente)
   - public.usuario.perfil    ADMIN | PROFESSOR | OPERADOR
   - public.usuario.ativo     precisa ser true para autenticar
   - permissões efetivas      códigos de public.permissao (via usuario_tem_permissao)
   ===================================================================== */

(() => {
  "use strict";

  const STORAGE_KEYS = {
    USUARIO_LEMBRADO: "fut10_login_usuario",
    SESSAO: "fut10_sessao",
  };

  const ENDPOINT_LOGIN = "/api/auth/login";
  const TIMEOUT_MS = 15000;

  // Limites alinhados ao banco
  const USUARIO_MIN = 3;
  const USUARIO_MAX = 60;

  // Perfis válidos = enum public.usuario_perfil
  const PERFIS_VALIDOS = ["ADMIN", "PROFESSOR", "OPERADOR"];

  const ROTA_DASHBOARD = "../dashboard/dashboard.html";
  const ROTA_CHAMADA = "../frequencia-chamada/fazer-chamada/fazer-chamada.html";

  // Permissões (public.permissao.codigo) que indicam uso do painel administrativo/financeiro
  const PERMISSOES_PAINEL = [
    "MENSALIDADE_VER",
    "MENSALIDADE_RECEBER",
    "CANTINA_VENDER",
    "CAIXA_ABRIR_FECHAR",
    "ALUNO_CADASTRAR",
    "USUARIOS_GERENCIAR",
  ];

  const form = document.getElementById("form-login");
  const inputUsuario = document.getElementById("usuario");
  const inputSenha = document.getElementById("senha");
  const checkboxLembrar = document.getElementById("lembrar-usuario");
  const btnToggleSenha = document.getElementById("toggle-senha");
  const btnEntrar = document.getElementById("btn-entrar");
  const feedbackEl = document.getElementById("login-feedback");

  if (!form || !inputUsuario || !inputSenha || !btnEntrar || !feedbackEl) {
    return;
  }

  /* ---------------------------- Feedback / estado --------------------------- */

  function exibirFeedback(mensagem, tipo = "erro") {
    feedbackEl.textContent = mensagem;
    feedbackEl.classList.toggle("login-feedback--sucesso", tipo === "sucesso");
    feedbackEl.hidden = false;
  }

  function limparFeedback() {
    feedbackEl.textContent = "";
    feedbackEl.classList.remove("login-feedback--sucesso");
    feedbackEl.hidden = true;
    inputUsuario.removeAttribute("aria-invalid");
    inputSenha.removeAttribute("aria-invalid");
  }

  function definirCarregando(carregando) {
    btnEntrar.disabled = carregando;
    inputUsuario.disabled = carregando;
    inputSenha.disabled = carregando;
    if (checkboxLembrar) checkboxLembrar.disabled = carregando;
    if (btnToggleSenha) btnToggleSenha.disabled = carregando;

    const textoBtn = btnEntrar.querySelector(".btn-text");
    if (textoBtn) {
      textoBtn.textContent = carregando ? "Entrando..." : "Entrar";
    }
  }

  /* ----------------------------- Usuário lembrado --------------------------- */

  function restaurarUsuarioSalvo() {
    try {
      const salvo = localStorage.getItem(STORAGE_KEYS.USUARIO_LEMBRADO);
      if (salvo && salvo.trim().length >= USUARIO_MIN) {
        inputUsuario.value = salvo.trim();
        if (checkboxLembrar) checkboxLembrar.checked = true;
        inputSenha.focus();
      } else {
        inputUsuario.focus();
      }
    } catch {
      inputUsuario.focus();
    }
  }

  function persistirPreferenciaUsuario(usuarioLimpo) {
    try {
      if (checkboxLembrar && checkboxLembrar.checked) {
        localStorage.setItem(STORAGE_KEYS.USUARIO_LEMBRADO, usuarioLimpo);
      } else {
        localStorage.removeItem(STORAGE_KEYS.USUARIO_LEMBRADO);
      }
    } catch {
      // Ignora falhas de storage em modo privado/restrito
    }
  }

  /* -------------------------------- Validação ------------------------------- */

  function validarCampos(usuarioLimpo, senhaBruta) {
    if (!usuarioLimpo || usuarioLimpo.length < USUARIO_MIN) {
      inputUsuario.setAttribute("aria-invalid", "true");
      inputUsuario.focus();
      return `Informe um usuário válido com pelo menos ${USUARIO_MIN} caracteres.`;
    }

    if (usuarioLimpo.length > USUARIO_MAX) {
      inputUsuario.setAttribute("aria-invalid", "true");
      inputUsuario.focus();
      return `O nome de usuário deve ter no máximo ${USUARIO_MAX} caracteres.`;
    }

    // O banco só guarda o hash; tamanho/complexidade da senha é regra de cadastro,
    // não de login. Aqui só exigimos que não esteja vazia.
    if (!senhaBruta || senhaBruta.trim().length === 0) {
      inputSenha.setAttribute("aria-invalid", "true");
      inputSenha.focus();
      return "Informe sua senha.";
    }

    return null;
  }

  /* ----------------------------- Rotas / redirect --------------------------- */

  function resolverDestino(perfil, permissoes) {
    if (perfil === "PROFESSOR") return ROTA_CHAMADA;
    if (perfil === "ADMIN") return ROTA_DASHBOARD;

    // OPERADOR: as permissões são individuais (usuario_permissao_custom).
    // Ex.: quem só tem chamada vai direto para a chamada; quem tem acesso
    // financeiro/cadastro vai para o painel.
    const temPainel = permissoes.some((p) => PERMISSOES_PAINEL.includes(p));
    if (!temPainel && permissoes.includes("CHAMADA_FAZER")) return ROTA_CHAMADA;
    return ROTA_DASHBOARD;
  }

  function destinoSeguro(url) {
    // Só aceita redirecionamento para o mesmo site (evita open redirect)
    try {
      const alvo = new URL(url, window.location.href);
      return alvo.origin === window.location.origin ? alvo.href : null;
    } catch {
      return null;
    }
  }

  /* ------------------------------ Mostrar senha ----------------------------- */

  if (btnToggleSenha) {
    btnToggleSenha.addEventListener("click", () => {
      const estaVisivel = inputSenha.type === "text";
      inputSenha.type = estaVisivel ? "password" : "text";
      btnToggleSenha.textContent = estaVisivel ? "Mostrar" : "Ocultar";
      btnToggleSenha.setAttribute(
        "aria-label",
        estaVisivel ? "Mostrar senha" : "Ocultar senha"
      );
      inputSenha.focus();
    });
  }

  [inputUsuario, inputSenha].forEach((campo) => {
    campo.addEventListener("input", () => {
      if (campo.hasAttribute("aria-invalid")) {
        limparFeedback();
      }
    });
  });

  /* ---------------------------------- Envio --------------------------------- */

  function mensagemPorStatus(status, dados) {
    const doServidor = dados.mensagem || dados.message;
    if (doServidor) return doServidor;

    switch (status) {
      case 401:
        return "Usuário ou senha inválidos.";
      case 403:
        return "Este usuário está inativo. Procure a administração.";
      case 429:
        return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
      default:
        return "Não foi possível autenticar. Tente novamente.";
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    limparFeedback();

    const usuarioLimpo = inputUsuario.value.trim();
    const senhaBruta = inputSenha.value;

    const erroValidacao = validarCampos(usuarioLimpo, senhaBruta);
    if (erroValidacao) {
      exibirFeedback(erroValidacao, "erro");
      return;
    }

    definirCarregando(true);

    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);

    try {
      const resposta = await fetch(ENDPOINT_LOGIN, {
        method: "POST",
        credentials: "same-origin",
        signal: controlador.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        // Nunca calcula hash no cliente nem guarda senha pura; o backend valida
        // contra public.login.senha_hash e registra em public.historico_login.
        body: JSON.stringify({ usuario: usuarioLimpo, senha: senhaBruta }),
      });

      let dados = {};
      try {
        dados = await resposta.json();
      } catch {
        dados = {};
      }

      if (!resposta.ok) {
        // Reabilita ANTES de focar (elemento desabilitado não recebe foco)
        definirCarregando(false);
        if (resposta.status === 401) {
          inputSenha.value = "";
          inputSenha.setAttribute("aria-invalid", "true");
          inputSenha.focus();
        }
        exibirFeedback(mensagemPorStatus(resposta.status, dados), "erro");
        return;
      }

      const usuarioResp = dados.usuario || {};
      const perfil = String(usuarioResp.perfil || "").toUpperCase();

      // Sem perfil válido (enum usuario_perfil) não há como decidir acesso: trata como erro
      if (!usuarioResp.id || !PERFIS_VALIDOS.includes(perfil)) {
        definirCarregando(false);
        exibirFeedback(
          "Resposta inesperada do servidor. Contate o suporte.",
          "erro"
        );
        return;
      }

      const permissoes = Array.isArray(dados.permissoes) ? dados.permissoes : [];

      // Só grava o "lembrar usuário" depois de autenticar com sucesso
      persistirPreferenciaUsuario(usuarioLimpo);

      // Guardamos só dados de interface. A autorização real é do backend.
      // Preferível: backend emitir cookie HttpOnly; Secure; SameSite=Lax.
      const sessao = {
        usuarioId: usuarioResp.id,
        usuario: usuarioResp.usuario || usuarioLimpo,
        nome: usuarioResp.nome || usuarioLimpo,
        perfil,
        permissoes,
        token: dados.token || null, // só se o backend não usar cookie
        autenticadoEm: new Date().toISOString(),
      };

      try {
        sessionStorage.setItem(STORAGE_KEYS.SESSAO, JSON.stringify(sessao));
      } catch {
        // sessionStorage indisponível
      }

      inputSenha.value = "";
      exibirFeedback("Acesso autorizado! Redirecionando...", "sucesso");

      const destino =
        (dados.redirectUrl && destinoSeguro(dados.redirectUrl)) ||
        resolverDestino(perfil, permissoes);
      window.location.assign(destino);
    } catch (erro) {
      definirCarregando(false);
      exibirFeedback(
        erro && erro.name === "AbortError"
          ? "O servidor demorou para responder. Tente novamente."
          : "Erro de comunicação com o servidor. Tente novamente em instantes.",
        "erro"
      );
    } finally {
      clearTimeout(timer);
    }
  });

  restaurarUsuarioSalvo();
})();
