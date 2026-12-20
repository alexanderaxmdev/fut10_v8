// src/app.js
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZodError } from 'zod';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import alunosFamiliasRoutes from './routes/alunosFamiliasRoutes.js';
import gestaoEsportivaRoutes from './routes/gestaoEsportivaRoutes.js';
import financeiroRoutes from './routes/financeiroRoutes.js';
import { pool } from './config/db.js';
import criarFrequenciaRepository from './repositories/frequenciaRepository.js';
import criarFrequenciaService from './services/frequenciaService.js';
import criarFrequenciaController from './controllers/frequenciaController.js';
import criarFrequenciaRoutes from './routes/frequenciaRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json());

// Servir os ficheiros estáticos do frontend (fut10_v8/frontend)
const pastaFrontend = path.resolve(__dirname, '../../frontend');
app.use(express.static(pastaFrontend));
const pastaUploads = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(pastaUploads));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/alunos-familias', alunosFamiliasRoutes);
app.use('/api/gestao-esportiva', gestaoEsportivaRoutes);
app.use('/api/financeiro', financeiroRoutes);

const frequenciaRepository = criarFrequenciaRepository(pool);
const frequenciaService = criarFrequenciaService(frequenciaRepository);
const frequenciaController = criarFrequenciaController(frequenciaService);
app.use('/api/frequencia', criarFrequenciaRoutes(frequenciaController));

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
  if (err?.statusCode) {
    return res.status(err.statusCode).json({ error: err.message, mensagem: err.message });
  }
  if (err?.code === '23505') {
    const msg = 'Registro duplicado no banco (verifique se o CPF já está cadastrado).';
    return res.status(409).json({ error: msg, mensagem: msg });
  }
  if (err?.code === '23514' || err?.code === '22P02') {
    const msg = err.message || 'Dados inválidos segundo as regras do banco.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  console.error('Erro no servidor:', err);
  res.status(500).json({ error: 'Erro interno no servidor.', mensagem: 'Erro interno no servidor.' });
});

export default app;