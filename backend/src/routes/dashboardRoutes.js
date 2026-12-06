import { Router } from 'express';
import { autenticarToken } from '../middlewares/authMiddleware.js';
import { dashboardController } from '../controllers/dashboardController.js';

const router = Router();

router.get('/', autenticarToken, dashboardController);

export default router;