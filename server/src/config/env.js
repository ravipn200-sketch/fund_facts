import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(REPO_ROOT, '.env') });
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

export const ENV = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  GROQ_API_KEY: process.env.GROQ_API_KEY || '',
  GROQ_MODEL: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  CRON_SCHEDULE: process.env.CRON_SCHEDULE || '0 6 * * *',
  NAV_EVENING_CRON_SCHEDULE: process.env.NAV_EVENING_CRON_SCHEDULE || '*/30 18-23 * * 1-5',
  CRON_TIMEZONE: process.env.CRON_TIMEZONE || 'Asia/Kolkata',
  FUNDS_URL_FILE: path.resolve(
    SERVER_ROOT,
    process.env.FUNDS_URL_FILE || '../data/funds_url.txt'
  ),
  DATA_STORE_FILE: path.resolve(
    SERVER_ROOT,
    process.env.DATA_STORE_FILE || './storage/funds_data.json'
  ),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  CLIENT_DIST_DIR: path.resolve(REPO_ROOT, 'client', 'dist'),
  CHROMA_URL: process.env.CHROMA_URL || 'http://localhost:8000',
  CHROMA_COLLECTION: process.env.CHROMA_COLLECTION || 'fundfacts_chunks',
};
