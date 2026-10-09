// Ensure JWT boot helpers never see a missing/weak secret in unit tests
process.env.JWT_SECRET ??= 'test-jwt-secret-min16';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-min16';
