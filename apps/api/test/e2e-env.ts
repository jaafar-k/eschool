// Must load before AppModule / Prisma so e2e never touches dev.db
process.env.JWT_SECRET ??= 'test-jwt-secret-min16chars';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-min16';
process.env.DATABASE_URL = 'file:./prisma/test-e2e.db';
// Fixture logins + negative cases exceed the production 5/min login cap
process.env.AUTH_THROTTLE_LIMIT ??= '100';
process.env.AUTH_THROTTLE_REFRESH_LIMIT ??= '100';
