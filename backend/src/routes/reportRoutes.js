import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validateQuery } from '../middleware/validateQuery.js';
import { exportCsv, categories, groups, monthly, summary } from '../controllers/reportController.js';
import { reportQuerySchema } from '../validators/reportValidators.js';

const router = Router();
router.use(authenticate, validateQuery(reportQuerySchema));
router.get('/export.csv', exportCsv);
router.get('/summary', summary);
router.get('/categories', categories);
router.get('/monthly', monthly);
router.get('/groups', groups);

export default router;
