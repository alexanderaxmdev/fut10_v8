import { z } from 'zod';
import { autenticarUsuario } from '../services/authService.js';

const schemaLogin = z
  .object({
    usuario: z
      .string({ required_error: 'Informe o usuário.' })
      .trim()
      .min(3, 'Informe um usuário válido com pelo menos 3 caracteres.')
      .max(60, 'O usuário deve ter no máximo 60 caracteres.')
      .transform((v) => v.toLowerCase()),
    senha: z
      .string({ required_error: 'Informe a senha.' })
      .min(1, 'Informe a senha.')
      .max(128, 'A senha deve ter no máximo 128 caracteres.'),
  })
  .strict();

function normalizarIp(valor) {
  const limpo = String(valor || '')
    .trim()
    .replace(/^::ffff:/, '');
  if (!limpo) return null;
  // Aceita apenas IPv4 ou IPv6 simples para não quebrar coluna inet do PostgreSQL
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
  const ipv6 = /^[0-9a-f:]+$/i;
  if (ipv4.test(limpo) || ipv6.test(limpo)) {
    return limpo;
  }
  return null;
}

function extrairIp(req) {
  const direto = normalizarIp(req.socket?.remoteAddress || req.ip || '');
  return direto;
}

export async function loginController(req, res, next) {
  try {
    const validacao = schemaLogin.safeParse(req.body);

    if (!validacao.success) {
      const primeiraMensagem =
        validacao.error.issues[0]?.message || 'Dados de acesso inválidos.';
      return res.status(400).json({
        error: primeiraMensagem,
        mensagem: primeiraMensagem,
      });
    }

    const { usuario, senha } = validacao.data;
    const ipAddress = extrairIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);

    const resultado = await autenticarUsuario({
      usuario,
      senha,
      ipAddress,
      userAgent,
    });

    return res.status(200).json(resultado);
  } catch (erro) {
    const status = Number(erro?.statusCode || erro?.status);
    if (status >= 400 && status < 500) {
      const mensagem = erro?.publicMessage || erro?.mensagem || erro?.message || 'Falha na autenticação.';
      return res.status(status).json({
        error: mensagem,
        mensagem,
      });
    }
    return next(erro);
  }
}