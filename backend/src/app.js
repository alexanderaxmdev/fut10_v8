import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json());

// Servir os ficheiros estáticos do frontend (fut10_v8/frontend)
const pastaFrontend = path.resolve(__dirname, '../../frontend');
app.use(express.static(pastaFrontend));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Rota de saúde simples para testar se o servidor está no ar
app.get('/api/health', (req, res) => {
  res.json({ ok: true, sistema: 'FUT10' });
});

// Tratamento de erros genérico
app.use((err, req, res, next) => {
  console.error('Erro no servidor:', err);
  res.status(500).json({ mensagem: 'Erro interno no servidor.' });
});

export default app;