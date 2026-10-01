import 'package:eschool_mobile/offline_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late OfflineCache cache;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    cache = OfflineCache(
      maxEntries: 3,
      maxBytesPerEntry: 100,
      prefsKey: 'test_offline_cache',
    );
  });

  test('put and get round-trip', () async {
    await cache.put('u|/announcements', '[{"id":1}]');
    expect(await cache.get('u|/announcements'), '[{"id":1}]');
    expect(cache.entryCount, 1);
  });

  test('skips oversized payloads', () async {
    final big = 'x' * 200;
    await cache.put('u|/big', big);
    expect(await cache.get('u|/big'), isNull);
    expect(cache.entryCount, 0);
  });

  test('evicts oldest when over maxEntries', () async {
    await cache.put('a', '"1"');
    await Future<void>.delayed(const Duration(milliseconds: 5));
    await cache.put('b', '"2"');
    await Future<void>.delayed(const Duration(milliseconds: 5));
    await cache.put('c', '"3"');
    await Future<void>.delayed(const Duration(milliseconds: 5));
    await cache.put('d', '"4"');
    expect(cache.entryCount, 3);
    expect(await cache.get('a'), isNull);
    expect(await cache.get('d'), '"4"');
  });

  test('clear removes everything', () async {
    await cache.put('a', '"1"');
    await cache.clear();
    expect(cache.entryCount, 0);
    expect(await cache.get('a'), isNull);
  });

  test('survives re-open via SharedPreferences', () async {
    await cache.put('u|/grades', '[1,2]');
    final again = OfflineCache(prefsKey: 'test_offline_cache');
    expect(await again.get('u|/grades'), '[1,2]');
  });

  test('ensureReady never throws when prefs are empty', () async {
    await cache.ensureReady();
    expect(cache.isReady, isTrue);
    expect(await cache.get('missing'), isNull);
  });
}
