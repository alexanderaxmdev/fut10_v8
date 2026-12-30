// src/app.js
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZodError } from 'zod';
import { autenticarToken } from './middlewares/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import alunosFamiliasRoutes from './routes/alunosFamiliasRoutes.js';
import gestaoEsportivaRoutes from './routes/gestaoEsportivaRoutes.js';
import financeiroRoutes from './routes/financeiroRoutes.js';
import cantinaEstoqueRoutes from './routes/cantinaEstoqueRoutes.js';
import caixaRoutes from './routes/caixaRoutes.js';
import adminSistemaRoutes from './routes/adminSistemaRoutes.js';
import { pool } from './config/db.js';
import criarFrequenciaRepository from './repositories/frequenciaRepository.js';
import criarFrequenciaService from './services/frequenciaService.js';
import criarFrequenciaController from './controllers/frequenciaController.js';
import criarFrequenciaRoutes from './routes/frequenciaRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');

const origensPermitidas = (
  process.env.CORS_ORIGINS ||
  'http://localhost:3000,http://127.0.0.1:5500,http://localhost:5500'
)
  .split(',')
  .map((origem) => origem.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origem, callback) {
      if (!origem || origensPermitidas.includes(origem)) {
        return callback(null, true);
      }
      const err = new Error('Origem não permitida pelo CORS.');
      err.statusCode = 403;
      err.publicMessage = 'Origem não permitida pelo CORS.';
      return callback(err);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Servir os ficheiros estáticos do frontend (fut10_v8/frontend)
const pastaFrontend = path.resolve(__dirname, '../../frontend');
app.use(express.static(pastaFrontend));
const pastaUploads = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(pastaUploads));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', autenticarToken, dashboardRoutes);
app.use('/api/alunos-familias', autenticarToken, alunosFamiliasRoutes);
app.use('/api/gestao-esportiva', autenticarToken, gestaoEsportivaRoutes);
app.use('/api/financeiro', autenticarToken, financeiroRoutes);
app.use('/api/cantina', autenticarToken, cantinaEstoqueRoutes);
app.use('/api/caixa', autenticarToken, caixaRoutes);
app.use('/api/admin', autenticarToken, adminSistemaRoutes);

const frequenciaRepository = criarFrequenciaRepository(pool);
const frequenciaService = criarFrequenciaService(frequenciaRepository);
const frequenciaController = criarFrequenciaController(frequenciaService);
app.use('/api/frequencia', autenticarToken, criarFrequenciaRoutes(frequenciaController));

// Rota de saúde simples para testar se o servidor está no ar
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, sistema: 'FUT10' });
});

// 404 explícito para rotas de API inexistentes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.', mensagem: 'Rota não encontrada.' });
});

function traduzirIssueZod(issue) {
  const campo = issue?.path?.length ? issue.path.join('.') : 'corpo';
  const msg = String(issue?.message || '');

  if (issue?.code === 'invalid_type') {
    if (issue.received === 'undefined' || msg === 'Required') {
      return `Campo obrigatório ausente: ${campo}.`;
    }
    return `Tipo inválido para o campo ${campo}.`;
  }
  if (issue?.code === 'unrecognized_keys') {
    const chaves = Array.isArray(issue.keys) ? issue.keys.join(', ') : 'desconhecidos';
    return `Campos não permitidos: ${chaves}.`;
  }
  if (issue?.code === 'too_small') {
    return msg && msg !== 'Required' ? msg : `Valor muito curto ou baixo em ${campo}.`;
  }
  if (issue?.code === 'too_big') {
    return msg || `Valor muito longo ou alto em ${campo}.`;
  }
  if (issue?.code === 'invalid_enum_value') {
    return `Valor inválido para o campo ${campo}.`;
  }
  if (/^required$/i.test(msg)) {
    return `Campo obrigatório ausente: ${campo}.`;
  }
  return msg || `Valor inválido em ${campo}.`;
}

// Tratamento de erros de validação, banco e servidor
app.use((err, _req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  if (err?.type === 'entity.parse.failed') {
    const msg = 'JSON malformado no corpo da requisição.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  if (err instanceof ZodError) {
    const detalhes = err.issues.map((i) => ({
      campo: i.path.join('.'),
      mensagem: traduzirIssueZod(i),
    }));
    const resumo = detalhes[0]?.mensagem || 'Dados inválidos.';
    return res.status(422).json({ error: resumo, mensagem: resumo, detalhes });
  }
  if (err?.code === 'P0001') {
    const msg = String(err.message || 'Regra de negócio violada.');
    const status = /permiss[aã]o|autoriz/i.test(msg) ? 403 : 422;
    return res.status(status).json({ error: msg, mensagem: msg });
  }
  const statusHttp = Number(err?.statusCode || err?.status);
  if (statusHttp >= 400 && statusHttp < 500) {
    const msg =
      err?.publicMessage ||
      (err?.expose ? err?.mensagem || err?.message : null) ||
      'Erro na requisição.';
    return res.status(statusHttp).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23505') {
    const msg = 'Registro duplicado no banco (verifique se já existe um cadastro igual).';
    return res.status(409).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23503') {
    const msg = 'Referência inválida ou registro vinculado em uso.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23514' || err?.code === '22P02') {
    const msg =
      err?.code === '22P02'
        ? 'Formato de parâmetro inválido.'
        : 'Dados inválidos segundo as regras do banco.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  console.error('Erro no servidor:', err);
  return res
    .status(500)
    .json({ error: 'Erro interno no servidor.', mensagem: 'Erro interno no servidor.' });
});

export default app;