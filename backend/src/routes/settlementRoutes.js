import { Router } from 'express';
import { balances, history, record } from '../controllers/balanceController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validateBody.js';
import { settlementSchema } from '../validators/settlementValidators.js';

const router = Router({ mergeParams: true });
router.use(authenticate);
router.get('/balances', balances);
router.get('/settlements', history);
router.post('/settlements', validateBody(settlementSchema), record);
export default router;
