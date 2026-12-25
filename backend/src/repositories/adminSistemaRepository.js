import { pool, withAuditContext } from '../config/db.js';

export async function verificarPermissaoUsuario(usuarioId, codigoPermissao) {
  if (!usuarioId) return false;
  const { rows } = await pool.query(
    `SELECT public.usuario_tem_permissao($1::uuid, $2::text) AS permitida`,
    [usuarioId, codigoPermissao]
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

export async function buscarUsuarioPorId(id) {
  const { rows } = await pool.query(
    `
    SELECT
      u.id,
      u.nome,
      u.perfil,
      u.ativo,
      u.created_at,
      u.updated_at,
      l.usuario AS login_usuario
    FROM public.usuario u
    LEFT JOIN public.login l ON l.usuario_id = u.id
    WHERE u.id = $1::uuid
    `,
    [id]
  );
  return rows[0] || null;
}

export async function criarUsuarioComLogin(usuarioAdminId, dados) {
  return withAuditContext(usuarioAdminId, async (client) => {
    const { rows: usrRows } = await client.query(
      `
      INSERT INTO public.usuario (nome, perfil, ativo)
      VALUES ($1, $2::public.usuario_perfil, $3)
      RETURNING id, nome, perfil, ativo, created_at, updated_at
      `,
      [dados.nome, dados.perfil, dados.ativo]
    );
    const usuario = usrRows[0];

    const { rows: loginRows } = await client.query(
      `
      INSERT INTO public.login (usuario_id, usuario, senha_hash)
      VALUES ($1::uuid, $2, $3)
      RETURNING usuario AS login_usuario
      `,
      [usuario.id, dados.usuario, dados.senha_hash]
    );

    return {
      ...usuario,
      login_usuario: loginRows[0].login_usuario,
    };
  });
}

export async function atualizarUsuario(usuarioAdminId, id, dados) {
  return withAuditContext(usuarioAdminId, async (client) => {
    const { rows } = await client.query(
      `
      UPDATE public.usuario
         SET nome = COALESCE($2, nome),
             perfil = COALESCE($3::public.usuario_perfil, perfil),
             ativo = COALESCE($4, ativo)
       WHERE id = $1::uuid
       RETURNING id, nome, perfil, ativo, created_at, updated_at
      `,
      [id, dados.nome ?? null, dados.perfil ?? null, dados.ativo ?? null]
    );
    const usuario = rows[0] || null;
    if (!usuario) return null;

    if (dados.usuario && dados.senha_hash) {
      await client.query(
        `
        INSERT INTO public.login (usuario_id, usuario, senha_hash)
        VALUES ($1::uuid, $2, $3)
        ON CONFLICT (usuario_id) DO UPDATE
           SET usuario = EXCLUDED.usuario,
               senha_hash = EXCLUDED.senha_hash
        `,
        [id, dados.usuario, dados.senha_hash]
      );
    } else {
      if (dados.usuario) {
        await client.query(
          `UPDATE public.login SET usuario = $2 WHERE usuario_id = $1::uuid`,
          [id, dados.usuario]
        );
      }
      if (dados.senha_hash) {
        await client.query(
          `UPDATE public.login SET senha_hash = $2 WHERE usuario_id = $1::uuid`,
          [id, dados.senha_hash]
        );
      }
    }

    return buscarUsuarioPorId(id);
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
  return withAuditContext(usuarioAdminId, async (client) => {
    await client.query(
      `DELETE FROM public.perfil_permissao WHERE perfil = $1::public.usuario_perfil`,
      [perfil]
    );
    for (const permId of permissaoIds) {
      await client.query(
        `
        INSERT INTO public.perfil_permissao (perfil, permissao_id)
        VALUES ($1::public.usuario_perfil, $2::uuid)
        ON CONFLICT DO NOTHING
        `,
        [perfil, permId]
      );
    }
    return { perfil, total: permissaoIds.length };
  });
}

export async function salvarUsuarioPermissoes(usuarioAdminId, usuarioId, permissaoIds) {
  return withAuditContext(usuarioAdminId, async (client) => {
    await client.query(
      `DELETE FROM public.usuario_permissao WHERE usuario_id = $1::uuid`,
      [usuarioId]
    );
    for (const permId of permissaoIds) {
      await client.query(
        `
        INSERT INTO public.usuario_permissao (usuario_id, permissao_id)
        VALUES ($1::uuid, $2::uuid)
        ON CONFLICT DO NOTHING
        `,
        [usuarioId, permId]
      );
    }
    return { usuario_id: usuarioId, total: permissaoIds.length };
  });
}

export async function salvarPermissaoCustomUsuario(usuarioAdminId, usuarioId, permissaoId, permitido) {
  return withAuditContext(usuarioAdminId, async (client) => {
    if (permitido === null || permitido === undefined) {
      await client.query(
        `
        DELETE FROM public.usuario_permissao_custom
         WHERE usuario_id = $1::uuid AND permissao_id = $2::uuid
        `,
        [usuarioId, permissaoId]
      );
      return { usuario_id: usuarioId, permissao_id: permissaoId, removido: true };
    }

    const { rows } = await client.query(
      `
      INSERT INTO public.usuario_permissao_custom (usuario_id, permissao_id, permitido)
      VALUES ($1::uuid, $2::uuid, $3)
      ON CONFLICT (usuario_id, permissao_id) DO UPDATE
         SET permitido = EXCLUDED.permitido
      RETURNING *
      `,
      [usuarioId, permissaoId, Boolean(permitido)]
    );
    return rows[0];
  });
}

export async function aplicarPresetOperador(usuarioAdminId, usuarioId, preset) {
  return withAuditContext(usuarioAdminId, async (client) => {
    const fn =
      preset === 'ALESSANDRA'
        ? 'public.configurar_permissoes_alessandra($1::uuid)'
        : 'public.configurar_permissoes_vinicius($1::uuid)';
    await client.query(`SELECT ${fn}`, [usuarioId]);
    return { ok: true, usuario_id: usuarioId, preset };
  });
}

export async function listarHistoricoLogin(filtros = {}) {
  const params = [];
  const where = [];

  if (filtros.usuarioId) {
    params.push(filtros.usuarioId);
    where.push(`hl.usuario_id = $${params.length}::uuid`);
  }
  if (typeof filtros.sucesso === 'boolean') {
    params.push(filtros.sucesso);
    where.push(`hl.sucesso = $${params.length}`);
  }
  params.push(filtros.limite || 200);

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
  return withAuditContext(usuarioAdminId, async (client) => {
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
      [dados.chave, String(dados.valor), dados.descricao ?? null, usuarioAdminId]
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
  return withAuditContext(usuarioAdminId, async (client) => {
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
          dados.ativo,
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
        dados.ativo,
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
    params.push(filtros.registroId);
    where.push(`al.registro_id = $${params.length}::uuid`);
  }
  params.push(filtros.limite || 200);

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