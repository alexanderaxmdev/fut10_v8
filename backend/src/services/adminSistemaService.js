import bcrypt from 'bcryptjs';
import { z } from 'zod';
import {
  verificarPermissaoUsuario,
  listarUsuarios,
  buscarUsuarioPorId,
  criarUsuarioComLogin,
  atualizarUsuario,
  listarPermissoesMatriz,
  salvarPerfilPermissoes,
  salvarUsuarioPermissoes,
  salvarPermissaoCustomUsuario,
  aplicarPresetOperador,
  listarHistoricoLogin,
  listarConfiguracoes,
  salvarConfiguracao,
  listarDashboardComponentes,
  salvarDashboardComponente,
  listarAuditLog,
} from '../repositories/adminSistemaRepository.js';

const uuidSchema = z.string().uuid('ID inválido.');
const perfilSchema = z.enum(['ADMIN', 'PROFESSOR', 'OPERADOR']);

const criarUsuarioSchema = z.object({
  nome: z.string().trim().min(2, 'Nome é obrigatório.').max(150),
  perfil: perfilSchema,
  ativo: z.boolean().optional().default(true),
  usuario: z
    .string()
    .trim()
    .min(3, 'Usuário de login deve ter ao menos 3 caracteres.')
    .max(60)
    .transform((v) => v.toLowerCase()),
  senha: z.string().min(6, 'Senha deve ter ao menos 6 caracteres.').max(128),
});

const atualizarUsuarioSchema = z
  .object({
    nome: z.string().trim().min(2).max(150).optional(),
    perfil: perfilSchema.optional(),
    ativo: z.boolean().optional(),
    usuario: z
      .string()
      .trim()
      .min(3)
      .max(60)
      .transform((v) => v.toLowerCase())
      .optional(),
    senha: z.string().min(6).max(128).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

const perfilPermissoesSchema = z.object({
  perfil: perfilSchema,
  permissao_ids: z.array(uuidSchema),
});

const usuarioPermissoesSchema = z.object({
  permissao_ids: z.array(uuidSchema),
});

const permissaoCustomSchema = z.object({
  permissao_id: uuidSchema,
  permitido: z.boolean().nullable(),
});

const presetSchema = z.object({
  preset: z.enum(['ALESSANDRA', 'VINICIUS']),
});

const configuracaoSchema = z.object({
  chave: z.string().trim().min(1).max(100),
  valor: z.union([z.string(), z.number(), z.boolean()]).transform((v) => String(v)),
  descricao: z.string().trim().max(500).nullable().optional(),
});

const dashboardComponenteSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  bloco: z.string().trim().min(1).max(50),
  codigo_componente: z.string().trim().min(1).max(100),
  titulo: z.string().trim().min(1).max(150),
  tipo_widget: z.string().trim().min(1).max(50),
  ordem: z.coerce.number().int().min(0),
  ativo: z.boolean().optional().default(true),
  configuracoes_json: z.record(z.any()).optional().default({}),
});

function criarErroHttp(statusCode, mensagem) {
  const err = new Error(mensagem);
  err.statusCode = statusCode;
  err.publicMessage = mensagem;
  err.expose = true;
  return err;
}

function validarUsuarioSolicitante(usuarioId) {
  const parsed = uuidSchema.safeParse(usuarioId);
  if (!parsed.success) {
    throw criarErroHttp(401, 'Sessão inválida ou expirada.');
  }
  return parsed.data;
}

async function exigirPermissaoAdmin(usuarioId, codigo = 'USUARIOS_GERENCIAR') {
  const atorId = validarUsuarioSolicitante(usuarioId);
  const permitida = await verificarPermissaoUsuario(atorId, codigo);
  if (!permitida) {
    throw criarErroHttp(403, `Sem permissão (${codigo}).`);
  }
  return atorId;
}

export async function obterUsuarios(usuarioId) {
  await exigirPermissaoAdmin(usuarioId);
  return listarUsuarios();
}

export async function obterUsuario(usuarioId, id) {
  await exigirPermissaoAdmin(usuarioId);
  const userId = uuidSchema.parse(id);
  return buscarUsuarioPorId(userId);
}

export async function cadastrarUsuario(usuarioId, body) {
  await exigirPermissaoAdmin(usuarioId);
  const parsed = criarUsuarioSchema.parse(body);
  const senha_hash = await bcrypt.hash(parsed.senha, 10);

  return criarUsuarioComLogin(usuarioId, {
    nome: parsed.nome,
    perfil: parsed.perfil,
    ativo: parsed.ativo,
    usuario: parsed.usuario,
    senha_hash,
  });
}

export async function editarUsuario(usuarioId, id, body) {
  await exigirPermissaoAdmin(usuarioId);
  const userId = uuidSchema.parse(id);
  const parsed = atualizarUsuarioSchema.parse(body);

  const senha_hash = parsed.senha ? await bcrypt.hash(parsed.senha, 10) : undefined;

  return atualizarUsuario(usuarioId, userId, {
    nome: parsed.nome,
    perfil: parsed.perfil,
    ativo: parsed.ativo,
    usuario: parsed.usuario,
    senha_hash,
  });
}

export async function obterPermissoes(usuarioId) {
  await exigirPermissaoAdmin(usuarioId);
  return listarPermissoesMatriz();
}

export async function atualizarPerfilPermissoes(usuarioId, body) {
  await exigirPermissaoAdmin(usuarioId);
  const parsed = perfilPermissoesSchema.parse(body);
  return salvarPerfilPermissoes(usuarioId, parsed.perfil, parsed.permissao_ids);
}

export async function atualizarUsuarioPermissoes(usuarioId, id, body) {
  await exigirPermissaoAdmin(usuarioId);
  const userId = uuidSchema.parse(id);
  const parsed = usuarioPermissoesSchema.parse(body);
  return salvarUsuarioPermissoes(usuarioId, userId, parsed.permissao_ids);
}

export async function atualizarPermissaoCustom(usuarioId, id, body) {
  await exigirPermissaoAdmin(usuarioId);
  const userId = uuidSchema.parse(id);
  const parsed = permissaoCustomSchema.parse(body);
  return salvarPermissaoCustomUsuario(usuarioId, userId, parsed.permissao_id, parsed.permitido);
}

export async function executarPresetOperador(usuarioId, id, body) {
  await exigirPermissaoAdmin(usuarioId);
  const userId = uuidSchema.parse(id);
  const parsed = presetSchema.parse(body);
  return aplicarPresetOperador(usuarioId, userId, parsed.preset);
}

export async function obterHistoricoLogin(usuarioId, query = {}) {
  await exigirPermissaoAdmin(usuarioId);

  let sucesso;
  if (typeof query.sucesso === 'boolean') {
    sucesso = query.sucesso;
  } else if (query.sucesso === 'true') {
    sucesso = true;
  } else if (query.sucesso === 'false') {
    sucesso = false;
  } else if (query.sucesso !== undefined && query.sucesso !== '') {
    throw criarErroHttp(400, 'Filtro sucesso inválido (use true ou false).');
  }

  const usuarioFiltro = query.usuario_id ? uuidSchema.parse(query.usuario_id) : undefined;
  const limite = Math.min(Math.max(Number(query.limite) || 200, 1), 1000);

  return listarHistoricoLogin({
    usuarioId: usuarioFiltro,
    sucesso,
    limite,
  });
}

export async function obterConfiguracoes(usuarioId) {
  await exigirPermissaoAdmin(usuarioId);
  return listarConfiguracoes();
}

export async function atualizarConfiguracao(usuarioId, body) {
  const atorId = await exigirPermissaoAdmin(usuarioId, 'USUARIOS_GERENCIAR').catch(async () => {
    await exigirPermissaoAdmin(usuarioId, 'PRECO_ALTERAR');
    return usuarioId;
  });
  const parsed = configuracaoSchema.parse(body);
  return salvarConfiguracao(atorId, parsed);
}

export async function obterDashboardComponentes(usuarioId) {
  await exigirPermissaoAdmin(usuarioId);
  return listarDashboardComponentes();
}

export async function atualizarDashboardComponente(usuarioId, body) {
  await exigirPermissaoAdmin(usuarioId);
  const parsed = dashboardComponenteSchema.parse(body);
  return salvarDashboardComponente(usuarioId, parsed);
}

export async function obterAuditLog(usuarioId, query = {}) {
  await exigirPermissaoAdmin(usuarioId);

  let acao;
  if (query.acao !== undefined && query.acao !== '') {
    const candidato = String(query.acao).trim().toUpperCase();
    if (!['INSERT', 'UPDATE', 'DELETE'].includes(candidato)) {
      throw criarErroHttp(400, 'Filtro acao inválido (use INSERT, UPDATE ou DELETE).');
    }
    acao = candidato;
  }

  const registroId = query.registro_id ? uuidSchema.parse(query.registro_id) : undefined;
  const limite = Math.min(Math.max(Number(query.limite) || 200, 1), 1000);

  return listarAuditLog({
    tabela: query.tabela ? String(query.tabela).trim() : undefined,
    acao,
    registroId,
    limite,
  });
}