import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { currentUser, login, logout, refresh, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireSameOrigin } from '../middleware/requireSameOrigin.js';
import { validateBody } from '../middleware/validateBody.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/refresh', requireSameOrigin, refresh);
router.post('/logout', requireSameOrigin, logout);
router.get('/me', authenticate, currentUser);

export default router;
