import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import app from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Servidor FUT10 rodando em http://localhost:${PORT}`);
  console.log(`Tela de login: http://localhost:${PORT}/paginas/login/login.html`);
});