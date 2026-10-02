import 'dart:convert';
import 'dart:io';

import 'package:eschool_mobile/api.dart';
import 'package:eschool_mobile/offline_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late OfflineCache cache;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    cache = OfflineCache(prefsKey: 'api_offline_test_cache');
  });

  tearDown(() async {
    await cache.clear();
  });

  test('get refreshes from network and caches for later', () async {
    var hits = 0;
    final client = MockClient((request) async {
      hits++;
      return http.Response(jsonEncode([
        {'id': 'a'}
      ]), 200);
    });
    final api = ApiClient(httpClient: client, cache: cache);

    final first = await api.get('/announcements');
    expect(first, isA<List>());
    expect(api.lastGetFromCache, isFalse);
    expect(api.usingOfflineData.value, isFalse);

    await api.flushCacheWrites();
    expect(hits, 1);

    await api.get('/announcements');
    expect(hits, 2);
    expect(api.lastGetFromCache, isFalse);
  });

  test('get falls back to cache when the network fails', () async {
    var online = true;
    final client = MockClient((request) async {
      if (!online) {
        throw const SocketException('Connection refused');
      }
      return http.Response(jsonEncode({'title': 'Hello'}), 200);
    });
    final api = ApiClient(httpClient: client, cache: cache);

    final live = await api.get('/announcements');
    expect(live['title'], 'Hello');
    await api.flushCacheWrites();

    online = false;
    final cached = await api.get('/announcements');
    expect(cached['title'], 'Hello');
    expect(api.lastGetFromCache, isTrue);
    expect(api.usingOfflineData.value, isTrue);
  });

  test('get throws when offline and nothing is cached', () async {
    final client = MockClient((request) async {
      throw const SocketException('Connection refused');
    });
    final api = ApiClient(httpClient: client, cache: cache);

    expect(
      () => api.get('/announcements'),
      throwsA(isA<ApiException>()),
    );
    expect(api.usingOfflineData.value, isFalse);
  });

  test('get times out then serves cache', () async {
    var online = true;
    final client = MockClient((request) async {
      if (!online) {
        await Future<void>.delayed(const Duration(seconds: 2));
        return http.Response('[]', 200);
      }
      return http.Response(jsonEncode([1, 2, 3]), 200);
    });
    final api = ApiClient(
      httpClient: client,
      cache: cache,
      getTimeout: const Duration(milliseconds: 40),
    );

    await api.get('/grades');
    await api.flushCacheWrites();

    online = false;
    final cached = await api.get('/grades');
    expect(cached, [1, 2, 3]);
    expect(api.lastGetFromCache, isTrue);
  });

  test('HTTP errors are not treated as offline fallback', () async {
    var calls = 0;
    final client = MockClient((request) async {
      calls++;
      if (calls == 1) {
        return http.Response(jsonEncode([
          {'ok': true}
        ]), 200);
      }
      return http.Response(jsonEncode({'message': 'Nope'}), 500);
    });
    final api = ApiClient(httpClient: client, cache: cache);

    await api.get('/x');
    await api.flushCacheWrites();

    expect(
      () => api.get('/x'),
      throwsA(predicate((e) => e is ApiException && e.message == 'Nope')),
    );
    expect(api.lastGetFromCache, isFalse);
  });

  test('mutations fail fast offline without reading cache', () async {
    final client = MockClient((request) async {
      throw const SocketException('Connection refused');
    });
    final api = ApiClient(httpClient: client, cache: cache);
    await cache.put('anon|/announcements', '[]');

    expect(
      () => api.post('/announcements', {'title': 'x'}),
      throwsA(isA<ApiException>()),
    );
  });

  test('successful network get clears offline flag', () async {
    var online = false;
    final client = MockClient((request) async {
      if (!online) throw const SocketException('down');
      return http.Response(jsonEncode({'n': 1}), 200);
    });
    final api = ApiClient(httpClient: client, cache: cache);

    await cache.put('anon|/ping', jsonEncode({'n': 0}));

    final offline = await api.get('/ping');
    expect(offline['n'], 0);
    expect(api.usingOfflineData.value, isTrue);

    online = true;
    final live = await api.get('/ping');
    expect(live['n'], 1);
    expect(api.usingOfflineData.value, isFalse);
    expect(api.lastGetFromCache, isFalse);
  });

  test('offline timetable day navigation does not throw plugin errors', () async {
    var online = true;
    final client = MockClient((request) async {
      if (!online) {
        throw const SocketException('Connection refused');
      }
      final uri = request.url;
      final day = uri.queryParameters['from'] ?? 'default';
      return http.Response(
        jsonEncode([
          {'id': day, 'title': 'Session $day'}
        ]),
        200,
      );
    });
    final api = ApiClient(httpClient: client, cache: cache);

    // Warm cache for two timetable days (as the schedule screen would).
    await api.get('/schedule?from=2026-09-28&to=2026-09-28');
    await api.get('/schedule?from=2026-09-29&to=2026-09-29');
    await api.flushCacheWrites();

    online = false;

    // Navigating days offline must return cached JSON, never MissingPluginException.
    final day1 = await api.get('/schedule?from=2026-09-28&to=2026-09-28');
    final day2 = await api.get('/schedule?from=2026-09-29&to=2026-09-29');
    expect(day1, isA<List>());
    expect(day2, isA<List>());
    expect(api.lastGetFromCache, isTrue);
    expect(api.usingOfflineData.value, isTrue);
  });
}
