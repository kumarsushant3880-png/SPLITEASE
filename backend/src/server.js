import { validateEnvironment } from './config/env.js';
import app from './app.js';
import { connectDatabase } from './config/database.js';

let config;
try {
  config = validateEnvironment();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

try {
  await connectDatabase();
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`SplitEase API listening on port ${config.port}.`);
  });
} catch {
  console.error('Unable to connect to the database. Check the private connection settings and network access.');
  process.exit(1);
}
