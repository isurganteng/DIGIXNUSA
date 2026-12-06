import { buildApp } from './app.js';
import { config } from './config.js';
import { closePool } from './db.js';

const app = await buildApp();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'Shutting down');
  try {
    await app.close();
    await closePool();
    process.exit(0);
  } catch (error) {
    app.log.error({ err: error }, 'Graceful shutdown failed');
    process.exit(1);
  }
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: config.PORT, host: config.HOST });
  app.log.info(`API ready at http://${config.HOST}:${config.PORT} (docs: /docs)`);
} catch (error) {
  app.log.error({ err: error }, 'Failed to start server');
  process.exit(1);
}
