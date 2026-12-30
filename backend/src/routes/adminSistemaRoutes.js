import { Router } from 'express';
import {
  getUsuarios,
  getUsuario,
  postUsuario,
  patchUsuario,
  getPermissoes,
  putPerfilPermissoes,
  putUsuarioPermissoes,
  putPermissaoCustom,
  postPresetOperador,
  getHistoricoLogin,
  getConfiguracoes,
  putConfiguracao,
  getDashboardComponentes,
  putDashboardComponente,
  getAuditLog,
} from '../controllers/adminSistemaController.js';

const router = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function exigirAdmin(req, res, next) {
  const perfil = String(req.usuario?.perfil || '').trim().toUpperCase();
  if (perfil !== 'ADMIN') {
    return res.status(403).json({
      error: 'Acesso restrito a administradores.',
      mensagem: 'Acesso restrito a administradores.',
    });
  }
  return next();
}

function validarUuidParam(nomeParam = 'id') {
  return (req, res, next) => {
    const valor = String(req.params?.[nomeParam] || '').trim();
    if (!UUID_REGEX.test(valor)) {
      return res.status(400).json({
        error: `Parâmetro ${nomeParam} inválido (esperado UUID).`,
        mensagem: `Parâmetro ${nomeParam} inválido (esperado UUID).`,
      });
    }
    req.params[nomeParam] = valor;
    return next();
  };
}

function exigirObjetoJson(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({
      error: 'Corpo da requisição deve ser um objeto JSON.',
      mensagem: 'Corpo da requisição deve ser um objeto JSON.',
    });
  }
  return next();
}

// Todas as rotas de Administração e Sistema exigem perfil ADMIN
router.use(exigirAdmin);

// Usuários e login
router.get('/usuarios', getUsuarios);
router.get('/usuarios/:id', validarUuidParam('id'), getUsuario);
router.post('/usuarios', exigirObjetoJson, postUsuario);
router.patch('/usuarios/:id', validarUuidParam('id'), exigirObjetoJson, patchUsuario);

// Permissões (perfil, usuário, customizadas e presets de operador)
router.get('/permissoes', getPermissoes);
router.put('/permissoes/perfil', exigirObjetoJson, putPerfilPermissoes);
router.put('/usuarios/:id/permissoes', validarUuidParam('id'), exigirObjetoJson, putUsuarioPermissoes);
router.put(
  '/usuarios/:id/permissoes-custom',
  validarUuidParam('id'),
  exigirObjetoJson,
  putPermissaoCustom
);
router.post('/usuarios/:id/preset', validarUuidParam('id'), exigirObjetoJson, postPresetOperador);

// Acessos, configurações, dashboard e auditoria
router.get('/historico-login', getHistoricoLogin);
router.get('/configuracoes', getConfiguracoes);
router.put('/configuracoes', exigirObjetoJson, putConfiguracao);
router.get('/dashboard-componentes', getDashboardComponentes);
router.put('/dashboard-componentes', exigirObjetoJson, putDashboardComponente);
router.get('/audit-log', getAuditLog);

export default router;