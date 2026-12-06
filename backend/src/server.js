import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const pastaFrontend = path.resolve(__dirname, '../../frontend');
app.use(express.static(pastaFrontend));

app.use('/api/auth', authRoutes);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, sistema: 'FUT10' });
});

app.use((err, req, res, next) => {
  console.error('Erro no servidor:', err);
  res.status(500).json({ mensagem: 'Erro interno no servidor.' });
});

app.listen(PORT, () => {
  console.log(`Servidor FUT10 a correr em http://localhost:${PORT}`);
  console.log(`Tela de login: http://localhost:${PORT}/paginas/login/login.html`);
});