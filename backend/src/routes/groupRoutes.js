import { Router } from 'express';
import { addMember, changeOwner, create, deleteMember, details, list, rename } from '../controllers/groupController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validateBody.js';
import { addMemberSchema, createGroupSchema, renameGroupSchema, transferOwnershipSchema } from '../validators/groupValidators.js';
import expenseRoutes from './expenseRoutes.js';
import settlementRoutes from './settlementRoutes.js';

const router = Router();
router.use(authenticate);

router.route('/')
  .post(validateBody(createGroupSchema), create)
  .get(list);
router.get('/:groupId', details);
router.patch('/:groupId', validateBody(renameGroupSchema), rename);
router.post('/:groupId/members', validateBody(addMemberSchema), addMember);
router.delete('/:groupId/members/:userId', deleteMember);
router.post('/:groupId/transfer-ownership', validateBody(transferOwnershipSchema), changeOwner);
router.use('/:groupId/expenses', expenseRoutes);
router.use('/:groupId', settlementRoutes);

export default router;
