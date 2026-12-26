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

const origensPermitidas = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:5500,http://localhost:5500')
  .split(',')
  .map((origem) => origem.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origem, callback) {
      if (!origem || origensPermitidas.includes(origem)) {
        return callback(null, true);
      }
      return callback(new Error('Origem não permitida pelo CORS.'));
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
app.get('/api/health', (req, res) => {
  res.json({ ok: true, sistema: 'FUT10' });
});

// Tratamento de erros de validação, banco e servidor
app.use((err, req, res, next) => {
  if (err instanceof ZodError) {
    const detalhes = err.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message }));
    return res.status(400).json({ error: 'Dados inválidos.', mensagem: 'Dados inválidos.', detalhes });
  }
  if (err?.code === 'P0001') {
    return res.status(422).json({ error: err.message, mensagem: err.message });
  }
  const statusHttp = err?.statusCode || err?.status;
  if (statusHttp) {
    const msg = err.mensagem || err.message || 'Erro na requisição.';
    return res.status(statusHttp).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23505') {
    const msg = 'Registro duplicado no banco (verifique se o CPF ou data já está cadastrada).';
    return res.status(409).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23503') {
    const msg = 'Referência inválida no banco (registro vinculado não encontrado).';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23514' || err?.code === '22P02') {
    const msg = err.message || 'Dados inválidos segundo as regras do banco.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  console.error('Erro no servidor:', err);
  res.status(500).json({ error: 'Erro interno no servidor.', mensagem: 'Erro interno no servidor.' });
});

export default app;