function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  mongoUrl: required('MONGO_URL'),
  adminEmail: required('ADMIN_EMAIL').toLowerCase(),
  adminPassword: required('ADMIN_PASSWORD'),
  secret: required('APP_SECRET'),
  trustProxy: Number(process.env.TRUST_PROXY ?? 1),
  production: process.env.NODE_ENV === 'production',
  // One vote per minute; the same song may get many votes
  votesPerRound: 1,
  cooldownMinutes: 1,
};
