import { Router } from 'express';
import { create, details, list, remove, update } from '../controllers/expenseController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validateBody.js';
import { validateQuery } from '../middleware/validateQuery.js';
import { createExpenseSchema, expenseListSchema, updateExpenseSchema } from '../validators/expenseValidators.js';

const router = Router({ mergeParams: true });
router.use(authenticate);
router.route('/').post(validateBody(createExpenseSchema), create).get(validateQuery(expenseListSchema), list);
router.route('/:expenseId').get(details).patch(validateBody(updateExpenseSchema), update).delete(remove);
export default router;
