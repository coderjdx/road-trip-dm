import { createApp } from './app.js';
import { RoadsideDatabase } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

const db = new RoadsideDatabase();
const app = createApp(db);

app.listen(port, host, () => {
  console.log(`Roadside DM server listening on http://${host}:${port}`);
});
