/// API base URL. Use 10.0.2.2 for Android emulator → host localhost.
const String kApiBaseUrl = String.fromEnvironment(
  'API_BASE',
  defaultValue: 'http://localhost:3000/api/v1',
);
