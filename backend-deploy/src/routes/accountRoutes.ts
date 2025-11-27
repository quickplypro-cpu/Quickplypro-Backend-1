import { Router, Request, Response } from 'express';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';

const router = Router();

// Get all connected accounts for a user
router.get('/', async (req: Request, res: Response) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const accounts = await prisma.connectedAccount.findMany({
      where: { userId: userId as string },
      select: {
        id: true,
        platform: true,
        details: true,
        createdAt: true,
      },
    });

    res.json(accounts);
  } catch (error) {
    logger.error('Error fetching accounts', error);
    res.status(500).json({ error: 'Failed to fetch accounts' });
  }
});

// Delete a connected account
router.delete('/:accountId', async (req: Request, res: Response) => {
  try {
    const { accountId } = req.params;

    await prisma.connectedAccount.delete({
      where: { id: accountId },
    });

    logger.info('Account deleted', { accountId });

    res.json({ success: true });
  } catch (error) {
    logger.error('Error deleting account', error);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

export default router;
