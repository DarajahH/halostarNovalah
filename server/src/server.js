import { createApp } from './app.js';
import { createDb } from './db.js';
createApp(createDb(process.env.DB_FILE || 'halostar.db')).listen(5500, () => console.log('HaloStar API on :5500'));
