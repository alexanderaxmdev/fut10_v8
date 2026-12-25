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

// Usuários e login
router.get('/usuarios', getUsuarios);
router.get('/usuarios/:id', getUsuario);
router.post('/usuarios', postUsuario);
router.patch('/usuarios/:id', patchUsuario);

// Permissões (perfil, usuário, customizadas e presets de operador)
router.get('/permissoes', getPermissoes);
router.put('/permissoes/perfil', putPerfilPermissoes);
router.put('/usuarios/:id/permissoes', putUsuarioPermissoes);
router.put('/usuarios/:id/permissoes-custom', putPermissaoCustom);
router.post('/usuarios/:id/preset', postPresetOperador);

// Acessos, configurações, dashboard e auditoria
router.get('/historico-login', getHistoricoLogin);
router.get('/configuracoes', getConfiguracoes);
router.put('/configuracoes', putConfiguracao);
router.get('/dashboard-componentes', getDashboardComponentes);
router.put('/dashboard-componentes', putDashboardComponente);
router.get('/audit-log', getAuditLog);

export default router;