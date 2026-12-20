import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import multer from 'multer';
import * as controller from '../controllers/alunosFamiliasController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pastaUploadsAlunos = path.resolve(__dirname, '../../uploads/alunos');
fs.mkdirSync(pastaUploadsAlunos, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, pastaUploadsAlunos),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const nomeUnico = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, nomeUnico);
  },
});

const uploadFotoAluno = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      return cb(null, true);
    }
    cb(new Error('Envie apenas arquivos de imagem.'));
  },
});

const router = Router();

router.post('/upload-foto', uploadFotoAluno.single('foto'), (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo de imagem enviado.' });
    }
    return res.status(201).json({
      url: `/uploads/alunos/${req.file.filename}`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/bootstrap', controller.getBootstrap);

router.post('/alunos', controller.postAluno);
router.put('/alunos/:id', controller.putAluno);
router.get('/alunos/:id/ficha', controller.getFichaAluno);

router.post('/responsaveis', controller.postResponsavel);
router.put('/responsaveis/:id', controller.putResponsavel);
router.post('/aluno-responsavel', controller.postAlunoResponsavel);

router.post('/familias', controller.postFamilia);
router.put('/familias/:id', controller.putFamilia);
router.post('/familia-aluno', controller.postFamiliaAluno);

export default router;