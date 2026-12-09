import { config } from './config.js';
import { createApp } from './app.js';
import { prisma } from './db.js';

const server = createApp().listen(config.port, () => {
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

