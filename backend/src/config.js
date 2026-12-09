import 'dotenv/config';

function need(key) {
  const value = process.env[key];
  if (!value) throw new Error(`Missing ${key}. Copy .env.example to .env and fill it in.`);
  return value;
}

const jwtSecret = need('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long.');
need('DATABASE_URL'); // read by Prisma itself

export const config = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret,
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'product-images',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiTextModel: process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-3',
  staticDir: process.env.STATIC_DIR || '',
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || true : false,
  isProd: process.env.NODE_ENV === 'production'
};

