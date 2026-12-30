import { pool, withAuditContext } from '../config/db.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(valor, nome = 'id') {
  const s = String(valor || '').trim();
  if (!UUID_REGEX.test(s)) {
    const err = new Error(`${nome} inválido.`);
    err.statusCode = 400;
    err.publicMessage = `${nome} inválido.`;
    err.expose = true;
    throw err;
  }
  return s;
}

export async function verificarPermissaoUsuario(usuarioId, codigoPermissao) {
  if (!usuarioId || !UUID_REGEX.test(String(usuarioId).trim())) return false;
  const { rows } = await pool.query(
    `SELECT public.usuario_tem_permissao($1::uuid, $2::text) AS permitida`,
    [String(usuarioId).trim(), String(codigoPermissao || '').trim()]
  );
  return Boolean(rows[0]?.permitida);
}

export async function listarUsuarios() {
  const { rows } = await pool.query(`
    SELECT
      u.id,
      u.nome,
      u.perfil,
      u.ativo,
      u.created_at,
      u.updated_at,
      l.usuario AS login_usuario,
      l.updated_at AS senha_atualizada_em
    FROM public.usuario u
    LEFT JOIN public.login l ON l.usuario_id = u.id
    ORDER BY u.nome ASC
  `);
  return rows;
}

async function buscarUsuarioPorIdComExecutor(executor, id) {
  const userId = assertUuid(id, 'id');
  const { rows } = await executor.query(
    `
    SELECT
      u.id,
      u.nome,
      u.perfil,
      u.ativo,
      u.created_at,
      u.updated_at,
      l.usuario AS login_usuario,
      l.updated_at AS senha_atualizada_em
    FROM public.usuario u
    LEFT JOIN public.login l ON l.usuario_id = u.id
    WHERE u.id = $1::uuid
    `,
    [userId]
  );
  return rows[0] || null;
}

export async function buscarUsuarioPorId(id) {
  return buscarUsuarioPorIdComExecutor(pool, id);
}

export async function criarUsuarioComLogin(usuarioAdminId, dados) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  return withAuditContext(atorId, async (client) => {
    const { rows: usrRows } = await client.query(
      `
      INSERT INTO public.usuario (nome, perfil, ativo)
      VALUES ($1, $2::public.usuario_perfil, $3)
      RETURNING id, nome, perfil, ativo, created_at, updated_at
      `,
      [dados.nome, dados.perfil, Boolean(dados.ativo)]
    );
    const usuario = usrRows[0];

    const { rows: loginRows } = await client.query(
      `
      INSERT INTO public.login (usuario_id, usuario, senha_hash)
      VALUES ($1::uuid, $2, $3)
      RETURNING usuario AS login_usuario, updated_at AS senha_atualizada_em
      `,
      [usuario.id, dados.usuario, dados.senha_hash]
    );

    return {
      ...usuario,
      login_usuario: loginRows[0].login_usuario,
      senha_atualizada_em: loginRows[0].senha_atualizada_em,
    };
  });
}

export async function atualizarUsuario(usuarioAdminId, id, dados) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  const userId = assertUuid(id, 'id');

  return withAuditContext(atorId, async (client) => {
    const { rows } = await client.query(
      `
      UPDATE public.usuario
         SET nome = COALESCE($2, nome),
             perfil = COALESCE($3::public.usuario_perfil, perfil),
             ativo = COALESCE($4, ativo)
       WHERE id = $1::uuid
       RETURNING id
      `,
      [userId, dados.nome ?? null, dados.perfil ?? null, dados.ativo ?? null]
    );
    if (!rows[0]) return null;

    if (dados.usuario && dados.senha_hash) {
      await client.query(
        `
        INSERT INTO public.login (usuario_id, usuario, senha_hash)
        VALUES ($1::uuid, $2, $3)
        ON CONFLICT (usuario_id) DO UPDATE
           SET usuario = EXCLUDED.usuario,
               senha_hash = EXCLUDED.senha_hash
        `,
        [userId, dados.usuario, dados.senha_hash]
      );
    } else {
      if (dados.usuario) {
        await client.query(
          `UPDATE public.login SET usuario = $2 WHERE usuario_id = $1::uuid`,
          [userId, dados.usuario]
        );
      }
      if (dados.senha_hash) {
        await client.query(
          `UPDATE public.login SET senha_hash = $2 WHERE usuario_id = $1::uuid`,
          [userId, dados.senha_hash]
        );
      }
    }

    return buscarUsuarioPorIdComExecutor(client, userId);
  });
}

export async function listarPermissoesMatriz() {
  const [permsRes, perfilRes, userPermRes, customRes] = await Promise.all([
    pool.query(`SELECT id, codigo, descricao FROM public.permissao ORDER BY codigo ASC`),
    pool.query(`
      SELECT pp.perfil, pp.permissao_id, p.codigo
      FROM public.perfil_permissao pp
      JOIN public.permissao p ON p.id = pp.permissao_id
      ORDER BY pp.perfil, p.codigo
    `),
    pool.query(`
      SELECT up.usuario_id, up.permissao_id, p.codigo, up.created_at
      FROM public.usuario_permissao up
      JOIN public.permissao p ON p.id = up.permissao_id
    `),
    pool.query(`
      SELECT upc.usuario_id, upc.permissao_id, p.codigo, upc.permitido
      FROM public.usuario_permissao_custom upc
      JOIN public.permissao p ON p.id = upc.permissao_id
    `),
  ]);

  return {
    permissoes: permsRes.rows,
    perfil_permissao: perfilRes.rows,
    usuario_permissao: userPermRes.rows,
    usuario_permissao_custom: customRes.rows,
  };
}

export async function salvarPerfilPermissoes(usuarioAdminId, perfil, permissaoIds) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  const ids = (permissaoIds || []).map((x) => assertUuid(x, 'permissao_id'));

  return withAuditContext(atorId, async (client) => {
    await client.query(
      `DELETE FROM public.perfil_permissao WHERE perfil = $1::public.usuario_perfil`,
      [perfil]
    );
    if (ids.length > 0) {
      await client.query(
        `
        INSERT INTO public.perfil_permissao (perfil, permissao_id)
        SELECT $1::public.usuario_perfil, unnest($2::uuid[])
        ON CONFLICT DO NOTHING
        `,
        [perfil, ids]
      );
    }
    return { perfil, total: ids.length };
  });
}

export async function salvarUsuarioPermissoes(usuarioAdminId, usuarioId, permissaoIds) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  const userId = assertUuid(usuarioId, 'usuario_id');
  const ids = (permissaoIds || []).map((x) => assertUuid(x, 'permissao_id'));

  return withAuditContext(atorId, async (client) => {
    await client.query(
      `DELETE FROM public.usuario_permissao WHERE usuario_id = $1::uuid`,
      [userId]
    );
    if (ids.length > 0) {
      await client.query(
        `
        INSERT INTO public.usuario_permissao (usuario_id, permissao_id)
        SELECT $1::uuid, unnest($2::uuid[])
        ON CONFLICT DO NOTHING
        `,
        [userId, ids]
      );
    }
    return { usuario_id: userId, total: ids.length };
  });
}

export async function salvarPermissaoCustomUsuario(usuarioAdminId, usuarioId, permissaoId, permitido) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  const userId = assertUuid(usuarioId, 'usuario_id');
  const permId = assertUuid(permissaoId, 'permissao_id');

  return withAuditContext(atorId, async (client) => {
    if (permitido === null || permitido === undefined) {
      await client.query(
        `
        DELETE FROM public.usuario_permissao_custom
         WHERE usuario_id = $1::uuid AND permissao_id = $2::uuid
        `,
        [userId, permId]
      );
      return { usuario_id: userId, permissao_id: permId, removido: true };
    }

    const { rows } = await client.query(
      `
      INSERT INTO public.usuario_permissao_custom (usuario_id, permissao_id, permitido)
      VALUES ($1::uuid, $2::uuid, $3)
      ON CONFLICT (usuario_id, permissao_id) DO UPDATE
         SET permitido = EXCLUDED.permitido
      RETURNING *
      `,
      [userId, permId, Boolean(permitido)]
    );
    return rows[0];
  });
}

export async function aplicarPresetOperador(usuarioAdminId, usuarioId, preset) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  const userId = assertUuid(usuarioId, 'usuario_id');

  return withAuditContext(atorId, async (client) => {
    if (preset === 'ALESSANDRA') {
      await client.query(`SELECT public.configurar_permissoes_alessandra($1::uuid)`, [userId]);
    } else if (preset === 'VINICIUS') {
      await client.query(`SELECT public.configurar_permissoes_vinicius($1::uuid)`, [userId]);
    } else {
      const err = new Error('Preset de operador inválido.');
      err.statusCode = 400;
      err.publicMessage = 'Preset de operador inválido.';
      err.expose = true;
      throw err;
    }
    return { ok: true, usuario_id: userId, preset };
  });
}

export async function listarHistoricoLogin(filtros = {}) {
  const params = [];
  const where = [];

  if (filtros.usuarioId) {
    params.push(assertUuid(filtros.usuarioId, 'usuario_id'));
    where.push(`hl.usuario_id = $${params.length}::uuid`);
  }
  if (typeof filtros.sucesso === 'boolean') {
    params.push(filtros.sucesso);
    where.push(`hl.sucesso = $${params.length}`);
  }
  const limite = Math.min(Math.max(Number.parseInt(filtros.limite, 10) || 200, 1), 1000);
  params.push(limite);

  const { rows } = await pool.query(
    `
    SELECT
      hl.id,
      hl.usuario_id,
      u.nome AS usuario_nome,
      l.usuario AS login_usuario,
      hl.ip_address::text AS ip_address,
      hl.user_agent,
      hl.sucesso,
      hl.created_at
    FROM public.historico_login hl
    LEFT JOIN public.usuario u ON u.id = hl.usuario_id
    LEFT JOIN public.login l ON l.usuario_id = hl.usuario_id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY hl.created_at DESC
    LIMIT $${params.length}
    `,
    params
  );
  return rows;
}

export async function listarConfiguracoes() {
  const { rows } = await pool.query(`
    SELECT
      c.chave,
      c.valor,
      c.descricao,
      c.atualizado_por,
      u.nome AS atualizado_por_nome,
      c.updated_at
    FROM public.configuracao c
    LEFT JOIN public.usuario u ON u.id = c.atualizado_por
    ORDER BY c.chave ASC
  `);
  return rows;
}

export async function salvarConfiguracao(usuarioAdminId, dados) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  return withAuditContext(atorId, async (client) => {
    const { rows } = await client.query(
      `
      INSERT INTO public.configuracao (chave, valor, descricao, atualizado_por)
      VALUES ($1, $2, $3, $4::uuid)
      ON CONFLICT (chave) DO UPDATE
         SET valor = EXCLUDED.valor,
             descricao = COALESCE(EXCLUDED.descricao, configuracao.descricao),
             atualizado_por = EXCLUDED.atualizado_por
      RETURNING *
      `,
      [dados.chave, String(dados.valor), dados.descricao ?? null, atorId]
    );
    return rows[0];
  });
}

export async function listarDashboardComponentes() {
  const { rows } = await pool.query(`
    SELECT
      id,
      bloco,
      codigo_componente,
      titulo,
      tipo_widget,
      ordem,
      ativo,
      configuracoes_json,
      created_at,
      updated_at
    FROM public.dashboard_componentes
    ORDER BY ordem ASC, id ASC
  `);
  return rows;
}

export async function salvarDashboardComponente(usuarioAdminId, dados) {
  const atorId = assertUuid(usuarioAdminId, 'usuarioAdminId');
  return withAuditContext(atorId, async (client) => {
    if (dados.id) {
      const { rows } = await client.query(
        `
        UPDATE public.dashboard_componentes
           SET bloco = $2,
               codigo_componente = $3,
               titulo = $4,
               tipo_widget = $5,
               ordem = $6,
               ativo = $7,
               configuracoes_json = $8::jsonb,
               updated_at = CURRENT_TIMESTAMP
         WHERE id = $1::int4
         RETURNING *
        `,
        [
          dados.id,
          dados.bloco,
          dados.codigo_componente,
          dados.titulo,
          dados.tipo_widget,
          dados.ordem,
          Boolean(dados.ativo),
          JSON.stringify(dados.configuracoes_json || {}),
        ]
      );
      return rows[0] || null;
    }

    const { rows } = await client.query(
      `
      INSERT INTO public.dashboard_componentes (
        bloco, codigo_componente, titulo, tipo_widget, ordem, ativo, configuracoes_json
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      RETURNING *
      `,
      [
        dados.bloco,
        dados.codigo_componente,
        dados.titulo,
        dados.tipo_widget,
        dados.ordem,
        Boolean(dados.ativo),
        JSON.stringify(dados.configuracoes_json || {}),
      ]
    );
    return rows[0];
  });
}

export async function listarAuditLog(filtros = {}) {
  const params = [];
  const where = [];

  if (filtros.tabela) {
    params.push(filtros.tabela);
    where.push(`al.tabela_afetada = $${params.length}`);
  }
  if (filtros.acao) {
    params.push(filtros.acao);
    where.push(`al.acao = $${params.length}::public.tipo_auditoria`);
  }
  if (filtros.registroId) {
    params.push(assertUuid(filtros.registroId, 'registro_id'));
    where.push(`al.registro_id = $${params.length}::uuid`);
  }
  const limite = Math.min(Math.max(Number.parseInt(filtros.limite, 10) || 200, 1), 1000);
  params.push(limite);

  const { rows } = await pool.query(
    `
    SELECT
      al.id,
      al.tabela_afetada,
      al.registro_id,
      al.acao,
      al.dados_anteriores,
      al.dados_novos,
      al.usuario_id,
      u.nome AS usuario_nome,
      al.created_at
    FROM public.audit_log al
    LEFT JOIN public.usuario u ON u.id = al.usuario_id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY al.created_at DESC
    LIMIT $${params.length}
    `,
    params
  );
  return rows;
}