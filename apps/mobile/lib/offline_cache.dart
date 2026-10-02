import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Lean offline cache for JSON GET responses.
///
/// Uses [SharedPreferences] (already required for auth) so it works on every
/// Flutter target without depending on `path_provider` plugins. Caps entry
/// count and payload size so storage stays bounded. Keeps an in-memory copy
/// after the first load so repeated reads stay cheap.
class OfflineCache {
  OfflineCache({
    this.maxEntries = 50,
    this.maxBytesPerEntry = 400 * 1024,
    this.prefsKey = 'eschool_offline_cache_v1',
    SharedPreferences? Function()? prefsOverride,
  }) : _prefsOverride = prefsOverride;

  final int maxEntries;
  final int maxBytesPerEntry;
  final String prefsKey;
  final SharedPreferences? Function()? _prefsOverride;

  final Map<String, _CacheEntry> _entries = {};
  Future<void>? _ready;
  bool _loaded = false;

  /// Optional factory for tests (SharedPreferences.setMockInitialValues).
  Future<SharedPreferences> _prefs() async {
    final override = _prefsOverride?.call();
    if (override != null) return override;
    return SharedPreferences.getInstance();
  }

  Future<void> ensureReady() {
    return _ready ??= _init();
  }

  Future<void> _init() async {
    try {
      final prefs = await _prefs();
      final raw = prefs.getString(prefsKey);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as Map<String, dynamic>;
        final map = decoded['entries'];
        if (map is Map) {
          for (final e in map.entries) {
            final v = e.value;
            if (v is! Map) continue;
            final body = v['body'];
            if (body is! String) continue;
            _entries[e.key.toString()] = _CacheEntry(
              body: body,
              bytes: v['bytes'] as int? ?? utf8.encode(body).length,
              updatedAt: v['updatedAt'] as int? ?? 0,
            );
          }
        }
      }
    } catch (_) {
      _entries.clear();
    }
    _loaded = true;
  }

  Future<void> _persist() async {
    try {
      final prefs = await _prefs();
      final map = <String, dynamic>{
        for (final e in _entries.entries)
          e.key: {
            'body': e.value.body,
            'bytes': e.value.bytes,
            'updatedAt': e.value.updatedAt,
          },
      };
      await prefs.setString(prefsKey, jsonEncode({'entries': map}));
    } catch (_) {
      // Never let persistence failures break reads/navigation.
    }
  }

  /// Store JSON text for [key]. Oversized payloads are skipped.
  Future<void> put(String key, String jsonBody) async {
    await ensureReady();
    final bytes = utf8.encode(jsonBody).length;
    if (bytes > maxBytesPerEntry) return;

    _entries[key] = _CacheEntry(
      body: jsonBody,
      bytes: bytes,
      updatedAt: DateTime.now().millisecondsSinceEpoch,
    );
    _evictIfNeeded();
    await _persist();
  }

  Future<String?> get(String key) async {
    await ensureReady();
    final entry = _entries[key];
    if (entry == null) return null;
    _entries[key] = _CacheEntry(
      body: entry.body,
      bytes: entry.bytes,
      updatedAt: DateTime.now().millisecondsSinceEpoch,
    );
    return entry.body;
  }

  void _evictIfNeeded() {
    while (_entries.length > maxEntries) {
      String? oldestKey;
      var oldestAt = 1 << 62;
      for (final e in _entries.entries) {
        if (e.value.updatedAt < oldestAt) {
          oldestAt = e.value.updatedAt;
          oldestKey = e.key;
        }
      }
      if (oldestKey == null) break;
      _entries.remove(oldestKey);
    }
  }

  Future<void> clear() async {
    await ensureReady();
    _entries.clear();
    try {
      final prefs = await _prefs();
      await prefs.remove(prefsKey);
    } catch (_) {}
  }

  /// Test helper.
  bool get isReady => _loaded;
  int get entryCount => _entries.length;
}

class _CacheEntry {
  _CacheEntry({
    required this.body,
    required this.bytes,
    required this.updatedAt,
  });

  final String body;
  final int bytes;
  final int updatedAt;
}
