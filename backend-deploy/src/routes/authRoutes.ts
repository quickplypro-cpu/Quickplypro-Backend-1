import { Router } from 'express';
import metaAuth from '../auth/meta';
import googleAuth from '../auth/google';
import outlookAuth from '../auth/outlook';
import telegramAuth from '../auth/telegram';

const router = Router();

router.use('/meta', metaAuth);
router.use('/google', googleAuth);
router.use('/outlook', outlookAuth);
router.use('/telegram', telegramAuth);

export default router;
