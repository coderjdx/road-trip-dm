import { createApp } from './app.js';
import { createDatabase } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

const db = await createDatabase();
const app = createApp(db);

app.listen(port, host, () => {
  console.log(`Road Trip DM server listening on http://${host}:${port} (storage: ${db.backendName})`);
});
