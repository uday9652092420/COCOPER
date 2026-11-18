import app from './app.js';
import { initializeDatabase } from './config/db.js';
import { DEFAULT_PORT } from './config/constants.js';

const preferredPort = Number(process.env.PORT || DEFAULT_PORT);

const startServer = () => {
  const server = app.listen(preferredPort, () => {
    console.log(`Backend listening on http://localhost:${preferredPort}`);
  });

  server.on('error', (error: unknown) => {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'EADDRINUSE'
    ) {
      console.error(
        `Backend port ${preferredPort} is already in use. Stop the conflicting process; the frontend is configured to use this port.`,
      );
    } else {
      console.error('Failed to start backend.', error);
    }
    process.exit(1);
  });
};

initializeDatabase()
  .then(startServer)
  .catch((error) => {
    console.error('Failed to initialize backend.', error);
    process.exit(1);
  });
