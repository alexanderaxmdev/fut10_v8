import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import multer from 'multer';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import * as controller from '../controllers/alunosFamiliasController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pastaUploadsAlunos = path.resolve(__dirname, '../../uploads/alunos');
fs.mkdirSync(pastaUploadsAlunos, { recursive: true });

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validarUuidParam(req, res, next) {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    const msg = 'Parâmetro id deve ser um UUID válido.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  return next();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, pastaUploadsAlunos),
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.jpg';
    const token = crypto.randomBytes(12).toString('hex');
    cb(null, `${Date.now()}-${token}${ext}`);
  },
});

const uploadFotoAluno = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (Object.prototype.hasOwnProperty.call(MIME_TO_EXT, file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Envie apenas imagens JPG, PNG ou WEBP.');
    err.statusCode = 415;
    err.code = 'TIPO_ARQUIVO_INVALIDO';
    return cb(err);
  },
});

function middlewareUploadFoto(req, res, next) {
  uploadFotoAluno.single('foto')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const msg = 'Arquivo excede o limite de 5 MB.';
        return res.status(413).json({ error: msg, mensagem: msg });
      }
      const msg = 'Falha no upload do arquivo.';
      return res.status(400).json({ error: msg, mensagem: msg });
    }

    const status = err.statusCode || 400;
    const msg = err.message || 'Arquivo inválido para upload.';
    return res.status(status).json({ error: msg, mensagem: msg });
  });
}

const router = Router();

// Defesa em profundidade (o app.js também já aplica autenticarToken)
router.use(autenticarToken);

router.post('/upload-foto', middlewareUploadFoto, (req, res) => {
  if (!req.file) {
    const msg = 'Nenhum arquivo de imagem enviado.';
    return res.status(400).json({ error: msg, mensagem: msg });
  }
  return res.status(201).json({
    url: `/uploads/alunos/${req.file.filename}`,
  });
});

router.get('/bootstrap', controller.getBootstrap);

router.post('/alunos', controller.postAluno);
router.put('/alunos/:id', validarUuidParam, controller.putAluno);
router.get('/alunos/:id/ficha', validarUuidParam, controller.getFichaAluno);

router.post('/responsaveis', controller.postResponsavel);
router.put('/responsaveis/:id', validarUuidParam, controller.putResponsavel);
router.post('/aluno-responsavel', controller.postAlunoResponsavel);

router.post('/familias', controller.postFamilia);
router.put('/familias/:id', validarUuidParam, controller.putFamilia);
router.post('/familia-aluno', controller.postFamiliaAluno);

export default router;