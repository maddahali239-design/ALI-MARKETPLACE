import { config } from './config.js';
import app from './app.js';
import { prisma } from './db.js';

if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => {
    console.log(`VELORA API running on http://localhost:${config.port}/api  (try /api/health)`);
  });

  async function shutdown() {
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
