import './env.js'; // must be first: loads .env before pool reads DATABASE_URL
import { migrate } from './db/migrate.js';
import { createApp } from './app.js';
import { scheduleRecurringCharges } from './recurring.js';

const port = Number(process.env.PORT ?? 3000);

await migrate();
scheduleRecurringCharges(); // generate due recurring charges now, then hourly
createApp().listen(port, () => {
  console.log(`timekeeper listening on http://localhost:${port}`);
});
