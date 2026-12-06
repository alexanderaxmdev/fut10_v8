import { z } from 'zod';
import { autenticarUsuario } from '../services/authService.js';

const schemaLogin = z.object({
  usuario: z
    .string({ required_error: 'Informe o utilizador.' })
    .trim()
    .min(3, 'Informe um utilizador válido com pelo menos 3 caracteres.')
    .max(60, 'O utilizador deve ter no máximo 60 caracteres.'),
  senha: z
    .string({ required_error: 'Informe a palavra-passe.' })
    .min(1, 'Informe a palavra-passe.'),
});

function extrairIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  const ip = req.socket?.remoteAddress || req.ip || '';
  return ip.replace(/^::ffff:/, '');
}

export async function loginController(req, res, next) {
  try {
    const validacao = schemaLogin.safeParse(req.body);

    if (!validacao.success) {
      const primeiraMensagem =
        validacao.error.issues[0]?.message || 'Dados de acesso inválidos.';
      return res.status(400).json({ mensagem: primeiraMensagem });
    }

    const { usuario, senha } = validacao.data;
    const ipAddress = extrairIp(req);
    const userAgent = req.headers['user-agent'] || '';

    const resultado = await autenticarUsuario({
      usuario,
      senha,
      ipAddress,
      userAgent,
    });

    return res.status(200).json(resultado);
  } catch (erro) {
    if (erro && erro.status) {
      return res.status(erro.status).json({ mensagem: erro.mensagem });
    }
    return next(erro);
  }
}