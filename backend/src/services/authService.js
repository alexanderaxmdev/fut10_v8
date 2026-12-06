import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  buscarCredenciaisPorUsuario,
  buscarPermissoesDoUsuario,
  registrarHistoricoLogin,
} from '../repositories/authRepository.js';

export async function autenticarUsuario({ usuario, senha, ipAddress, userAgent }) {
  const registro = await buscarCredenciaisPorUsuario(usuario);

  if (!registro) {
    throw {
      status: 401,
      mensagem: 'Utilizador ou palavra-passe inválidos.',
    };
  }

  if (!registro.ativo) {
    await registrarHistoricoLogin({
      usuarioId: registro.usuario_id,
      ipAddress,
      userAgent,
      sucesso: false,
    });

    throw {
      status: 403,
      mensagem: 'Este utilizador está inativo. Contacte a administração.',
    };
  }

  const senhaValida = await bcrypt.compare(senha, registro.senha_hash);

  await registrarHistoricoLogin({
    usuarioId: registro.usuario_id,
    ipAddress,
    userAgent,
    sucesso: senhaValida,
  });

  if (!senhaValida) {
    throw {
      status: 401,
      mensagem: 'Utilizador ou palavra-passe inválidos.',
    };
  }

  const permissoes = await buscarPermissoesDoUsuario(registro.usuario_id);

  const usuarioDados = {
    id: registro.usuario_id,
    usuario: registro.usuario,
    nome: registro.nome,
    perfil: registro.perfil,
  };

  const segredo = process.env.JWT_SECRET || 'fut10_chave_secreta_temporaria';
  const token = jwt.sign(
    {
      usuarioId: usuarioDados.id,
      usuario: usuarioDados.usuario,
      perfil: usuarioDados.perfil,
    },
    segredo,
    { expiresIn: '12h' }
  );

  return {
    usuario: usuarioDados,
    permissoes,
    token,
  };
}