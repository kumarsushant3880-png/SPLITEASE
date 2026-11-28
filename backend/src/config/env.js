import 'dotenv/config';

const placeholderMarkers = ['replace_with', 'your_', 'example'];

export function validateEnvironment({ requireDatabase = true } = {}) {
  const required = ['ACCESS_TOKEN_SECRET'];
  if (requireDatabase) required.push('MONGODB_URI');

  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const secret = process.env.ACCESS_TOKEN_SECRET;
  if (secret.length < 32 || placeholderMarkers.some((marker) => secret.toLowerCase().includes(marker))) {
    throw new Error('ACCESS_TOKEN_SECRET must be a private random value of at least 32 characters.');
  }

  const accessTokenTtl = process.env.ACCESS_TOKEN_TTL || '15m';
  parseDuration(accessTokenTtl);

  if (!Number.isInteger(Number(process.env.PORT || 5000))) {
    throw new Error('PORT must be a valid integer.');
  }

  if (process.env.CLIENT_ORIGIN) {
    try {
      new URL(process.env.CLIENT_ORIGIN);
    } catch {
      throw new Error('CLIENT_ORIGIN must be a valid origin URL.');
    }
  }

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 5000),
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    accessTokenTtl,
    refreshTokenTtl: process.env.REFRESH_TOKEN_TTL || '7d',
    refreshTokenTtlMs: parseDuration(process.env.REFRESH_TOKEN_TTL || '7d'),
  };
}

function parseDuration(value) {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!match) throw new Error('REFRESH_TOKEN_TTL must use a duration such as 7d or 12h.');
  const units = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return Number(match[1]) * units[match[2]];
}
