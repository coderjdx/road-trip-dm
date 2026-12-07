import { createApp } from './app.js';
import { RoadTripDatabase } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

const db = new RoadTripDatabase();
const app = createApp(db);

app.listen(port, host, () => {
  console.log(`Road Trip DM server listening on http://${host}:${port}`);
});
