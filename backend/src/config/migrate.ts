import { promises as fs } from 'fs';
import path from 'path';
import pool from './database';

async function runMigrations() {
  try {
    console.log('📦 Running database migrations...');

    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = await fs.readFile(schemaPath, 'utf-8');

    await pool.query(schema);

    console.log('✅ Database migrations completed successfully!');
    console.log('📊 Tables created:');
    console.log('   - users (with UUID, email, profile fields)');
    console.log('   - connections (for user relationships)');
    console.log('   - messages (for direct messaging)');

    await pool.end();
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigrations();
