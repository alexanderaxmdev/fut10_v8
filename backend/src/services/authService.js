import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { obterSegredoJwt } from '../config/jwt.js';
import {
  buscarCredenciaisPorUsuario,
  buscarPermissoesDoUsuario,
  registrarHistoricoLogin,
} from '../repositories/authRepository.js';

const HASH_DUMMY =
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function criarErroAuth(statusCode, mensagem) {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  erro.status = statusCode;
  erro.publicMessage = mensagem;
  erro.mensagem = mensagem;
  erro.expose = true;
  return erro;
}

async function registrarHistoricoSeguro(payload) {
  try {
    await registrarHistoricoLogin(payload);
  } catch (err) {
    console.error('Falha ao registrar histórico de login:', err?.message || err);
  }
}

export async function autenticarUsuario({ usuario, senha, ipAddress, userAgent }) {
  const loginNormalizado = String(usuario || '').trim().toLowerCase();
  const senhaInformada = typeof senha === 'string' ? senha : '';

  if (!loginNormalizado || !senhaInformada) {
    throw criarErroAuth(400, 'Informe usuário e senha.');
  }

  const registro = await buscarCredenciaisPorUsuario(loginNormalizado);

  if (!registro) {
    await bcrypt.compare(senhaInformada, HASH_DUMMY);
    throw criarErroAuth(401, 'Usuário ou senha inválidos.');
  }

  if (!registro.ativo) {
    await registrarHistoricoSeguro({
      usuarioId: registro.usuario_id,
      ipAddress: ipAddress || null,
      userAgent: userAgent || '',
      sucesso: false,
    });

    throw criarErroAuth(403, 'Este usuário está inativo. Contate a administração.');
  }

  const senhaValida = await bcrypt.compare(senhaInformada, registro.senha_hash);

  await registrarHistoricoSeguro({
    usuarioId: registro.usuario_id,
    ipAddress: ipAddress || null,
    userAgent: userAgent || '',
    sucesso: senhaValida,
  });

  if (!senhaValida) {
    throw criarErroAuth(401, 'Usuário ou senha inválidos.');
  }

  const permissoes = await buscarPermissoesDoUsuario(registro.usuario_id);

  const usuarioDados = {
    id: registro.usuario_id,
    usuario: registro.usuario,
    nome: registro.nome,
    perfil: registro.perfil,
  };

  const segredo = obterSegredoJwt();
  const token = jwt.sign(
    {
      sub: String(usuarioDados.id),
      usuarioId: usuarioDados.id,
      usuario: usuarioDados.usuario,
      perfil: usuarioDados.perfil,
    },
    segredo,
    { algorithm: 'HS256', expiresIn: '12h' }
  );

  return {
    usuario: usuarioDados,
    permissoes,
    token,
  };
}