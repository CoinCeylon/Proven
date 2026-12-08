// Entry point: `yarn serve` (local network) or `MIDNIGHT_NETWORK=preprod yarn serve`.
import { optionsFromEnv, startServer } from './server.js';

const app = await startServer(optionsFromEnv()).catch((e) => {
  console.error(e);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await app.close();
    process.exit(0);
  });
}
