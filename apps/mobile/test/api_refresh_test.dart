import 'dart:async';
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
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    prefs = await SharedPreferences.getInstance();
    cache = OfflineCache(prefsKey: 'api_refresh_test_cache');
  });

  tearDown(() async {
    await cache.clear();
  });

  Future<ApiClient> clientWithTokens(
    MockClient httpClient, {
    String access = 'access-old',
    String refresh = 'refresh-old',
  }) async {
    await prefs.setString('accessToken', access);
    await prefs.setString('refreshToken', refresh);
    final api = ApiClient(httpClient: httpClient, cache: cache);
    await api.loadToken();
    return api;
  }

  test('post also refreshes on 401 and retries the mutation', () async {
    var postHits = 0;
    var refreshHits = 0;
    final httpClient = MockClient((request) async {
      if (request.url.path.endsWith('/auth/refresh')) {
        refreshHits++;
        expect(jsonDecode(request.body)['refreshToken'], 'refresh-old');
        return http.Response(
          jsonEncode({
            'accessToken': 'access-new',
            'refreshToken': 'refresh-new',
          }),
          200,
        );
      }
      expect(request.method, 'POST');
      expect(request.url.path.endsWith('/announcements'), isTrue);
      postHits++;
      final auth = request.headers['Authorization'];
      if (auth == 'Bearer access-old') {
        return http.Response(jsonEncode({'message': 'Unauthorized'}), 401);
      }
      expect(auth, 'Bearer access-new');
      expect(jsonDecode(request.body)['title'], 'Hello');
      return http.Response(jsonEncode({'id': 'a1', 'title': 'Hello'}), 201);
    });

    final api = await clientWithTokens(httpClient);
    final body = await api.post('/announcements', {'title': 'Hello'});
    expect(body['id'], 'a1');
    expect(postHits, 2);
    expect(refreshHits, 1);
    expect(api.accessToken, 'access-new');
    expect(prefs.getString('refreshToken'), 'refresh-new');
  });

  test('concurrent 401s share a single /auth/refresh', () async {
    var refreshHits = 0;
    var protectedHits = 0;
    final releaseRefresh = Completer<void>();

    final httpClient = MockClient((request) async {
      if (request.url.path.endsWith('/auth/refresh')) {
        refreshHits++;
        await releaseRefresh.future;
        return http.Response(
          jsonEncode({
            'accessToken': 'access-new',
            'refreshToken': 'refresh-new',
          }),
          200,
        );
      }
      protectedHits++;
      final auth = request.headers['Authorization'];
      if (auth == 'Bearer access-old') {
        return http.Response(jsonEncode({'message': 'Unauthorized'}), 401);
      }
      return http.Response(jsonEncode({'ok': true, 'n': protectedHits}), 200);
    });

    final api = await clientWithTokens(httpClient);
    final a = api.get('/announcements');
    final b = api.get('/grades');

    // Wait until both protected calls 401'd and joined one refresh.
    await Future<void>.delayed(Duration.zero);
    for (var i = 0; i < 20 && refreshHits == 0; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
    }
    expect(refreshHits, 1);
    expect(protectedHits, 2);
    releaseRefresh.complete();

    final results = await Future.wait([a, b]);
    expect(results, everyElement(isA<Map>()));
    expect(refreshHits, 1);
    expect(protectedHits, 4);
    expect(api.accessToken, 'access-new');
  });

  test('unreachable refresh keeps session and lets GET use cache', () async {
    await prefs.setString('accessToken', 'access-old');
    await prefs.setString('refreshToken', 'refresh-old');
    final api = ApiClient(
      httpClient: MockClient((request) async {
        if (request.url.path.endsWith('/auth/refresh')) {
          throw const SocketException('Connection refused');
        }
        return http.Response(jsonEncode({'message': 'Unauthorized'}), 401);
      }),
      cache: cache,
    );
    await api.loadToken();
    await cache.put(
      '${'access-old'.hashCode.toRadixString(16)}|/announcements',
      jsonEncode([
        {'id': 'cached'}
      ]),
    );

    final body = await api.get('/announcements');
    expect(body, [
      {'id': 'cached'}
    ]);
    expect(api.lastGetFromCache, isTrue);
    expect(api.accessToken, 'access-old');
    expect(api.hasRefreshToken, isTrue);
  });

  test('failed login does not call /auth/refresh', () async {
    var refreshHits = 0;
    final httpClient = MockClient((request) async {
      if (request.url.path.endsWith('/auth/refresh')) {
        refreshHits++;
        return http.Response('{}', 200);
      }
      expect(request.url.path.endsWith('/auth/login'), isTrue);
      return http.Response(
        jsonEncode({'message': 'Invalid email or password'}),
        401,
      );
    });
    final api = await clientWithTokens(httpClient);

    await expectLater(
      api.login('a@b.c', 'nope'),
      throwsA(predicate((e) => e is ApiException && e.message.contains('Invalid'))),
    );
    expect(refreshHits, 0);
    // Existing session tokens untouched by a failed login attempt.
    expect(api.accessToken, 'access-old');
    expect(prefs.getString('refreshToken'), 'refresh-old');
  });

  test('logout posts refreshToken then clears local session', () async {
    var logoutHits = 0;
    final httpClient = MockClient((request) async {
      expect(request.method, 'POST');
      expect(request.url.path.endsWith('/auth/logout'), isTrue);
      expect(jsonDecode(request.body)['refreshToken'], 'refresh-old');
      logoutHits++;
      return http.Response(jsonEncode({'ok': true}), 200);
    });

    final api = await clientWithTokens(httpClient);
    await api.logout();

    expect(logoutHits, 1);
    expect(api.accessToken, isNull);
    expect(api.hasRefreshToken, isFalse);
    expect(prefs.getString('accessToken'), isNull);
    expect(prefs.getString('refreshToken'), isNull);
  });

  test('logout clears local tokens even when revoke request fails', () async {
    final httpClient = MockClient((request) async {
      expect(request.url.path.endsWith('/auth/logout'), isTrue);
      throw const SocketException('Connection refused');
    });

    final api = await clientWithTokens(httpClient);
    await api.logout();

    expect(api.accessToken, isNull);
    expect(api.hasRefreshToken, isFalse);
    expect(prefs.getString('refreshToken'), isNull);
  });
}
