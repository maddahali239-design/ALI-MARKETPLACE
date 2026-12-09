import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

// For money moves (payouts) where two requests at once must not both succeed.
// PostgreSQL aborts one of them with P2034, so we simply try again.
export async function serializable(fn) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: 'Serializable' });
    } catch (err) {
      if (err.code === 'P2034' && attempt < 2) continue;
      throw err;
    }
  }
}

