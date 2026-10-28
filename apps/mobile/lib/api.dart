import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'config.dart';
import 'offline_cache.dart';

/// Thrown only when a request fails and no usable offline cache exists.
class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({
    http.Client? httpClient,
    OfflineCache? cache,
    this.getTimeout = const Duration(seconds: 8),
  })  : _http = httpClient ?? http.Client(),
        cache = cache ?? OfflineCache();

  final http.Client _http;
  final OfflineCache cache;
  final Duration getTimeout;

  String? accessToken;
  String? _refreshToken;

  bool get hasRefreshToken =>
      _refreshToken != null && _refreshToken!.isNotEmpty;

  /// Single-flight so concurrent 401s share one /auth/refresh.
  Future<bool>? _refreshInFlight;

  /// True while the last successful GET came from disk because the network
  /// was unreachable. Screens can listen and show a light offline banner.
  final ValueNotifier<bool> usingOfflineData = ValueNotifier(false);

  /// Whether the most recent [get] returned cached data.
  bool lastGetFromCache = false;

  Future<void> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    accessToken = prefs.getString('accessToken');
    _refreshToken = prefs.getString('refreshToken');
  }

  Future<void> saveTokens(String access, String refresh) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('accessToken', access);
    await prefs.setString('refreshToken', refresh);
    accessToken = access;
    _refreshToken = refresh;
  }

  Future<void> clearTokens() async {
    // Drop in-memory first so callers see logged-out even if prefs I/O fails.
    accessToken = null;
    _refreshToken = null;
    usingOfflineData.value = false;
    lastGetFromCache = false;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove('accessToken');
      await prefs.remove('refreshToken');
    } catch (_) {}
    try {
      await cache.clear();
    } catch (_) {}
  }

  /// Revoke the server refresh session, then clear local tokens.
  /// Network failures still clear locally so the user can leave the app.
  Future<void> logout() async {
    final refresh = _refreshToken;
    if (refresh != null && refresh.isNotEmpty) {
      try {
        await _http
            .post(
              Uri.parse('$kApiBaseUrl/auth/logout'),
              headers: const {'Content-Type': 'application/json'},
              body: jsonEncode({'refreshToken': refresh}),
            )
            .timeout(getTimeout);
      } catch (_) {
        // Best-effort revoke; local clear still runs below.
      }
    }
    await clearTokens();
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Map<String, String> get _authOnlyHeaders => {
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  /// Rotate access (+ refresh) via stored refresh token. Returns false if
  /// refresh is missing/invalid (session cleared) or the refresh call failed.
  Future<bool> _tryRefresh() async {
    if (_refreshInFlight != null) return _refreshInFlight!;
    final pending = () async {
      final refresh = _refreshToken;
      if (refresh == null || refresh.isEmpty) {
        await clearTokens();
        return false;
      }
      http.Response res;
      try {
        res = await _http
            .post(
              Uri.parse('$kApiBaseUrl/auth/refresh'),
              headers: const {'Content-Type': 'application/json'},
              body: jsonEncode({'refreshToken': refresh}),
            )
            .timeout(getTimeout);
      } catch (_) {
        // Network blip: keep tokens so a later retry (or offline GET) can succeed.
        return false;
      }
      if (res.statusCode >= 400) {
        await clearTokens();
        return false;
      }
      try {
        final body = jsonDecode(res.body);
        if (body is! Map ||
            body['accessToken'] is! String ||
            body['refreshToken'] is! String) {
          await clearTokens();
          return false;
        }
        await saveTokens(
          body['accessToken'] as String,
          body['refreshToken'] as String,
        );
        return true;
      } catch (_) {
        await clearTokens();
        return false;
      }
    }();
    _refreshInFlight = pending;
    try {
      return await pending;
    } finally {
      if (identical(_refreshInFlight, pending)) {
        _refreshInFlight = null;
      }
    }
  }

  /// Run [send]; on 401 refresh once and retry with the new access token.
  Future<http.Response> _sendAuthed(
    Future<http.Response> Function() send, {
    bool allowRefresh = true,
  }) async {
    final res = await send();
    if (res.statusCode == 401 && allowRefresh) {
      if (await _tryRefresh()) {
        return _sendAuthed(send, allowRefresh: false);
      }
      // Refresh left tokens intact ⇒ network blip; let GET fall back to cache.
      if (hasRefreshToken) {
        throw const SocketException('Token refresh unreachable');
      }
    }
    return res;
  }

  /// Auth headers for media widgets (Image.network / VideoPlayer).
  Map<String, String> get mediaHeaders =>
      Map<String, String>.from(_authOnlyHeaders);

  String attachmentDownloadUrl(String id) =>
      '$kApiBaseUrl/attachments/$id/download';

  String _cacheKey(String path) {
    // Scope by token fingerprint so accounts don't share cached payloads.
    final scope = accessToken == null
        ? 'anon'
        : accessToken!.hashCode.toRadixString(16);
    return '$scope|$path';
  }

  bool _isNetworkFailure(Object e) {
    if (e is TimeoutException) return true;
    if (e is SocketException) return true;
    if (e is http.ClientException) return true;
    if (e is HandshakeException) return true;
    if (e is TlsException) return true;
    // Some platforms wrap connection errors in generic Exception strings.
    final s = e.toString().toLowerCase();
    return s.contains('socket') ||
        s.contains('connection refused') ||
        s.contains('connection reset') ||
        s.contains('network is unreachable') ||
        s.contains('failed host lookup') ||
        s.contains('timed out') ||
        s.contains('timeout');
  }

  Future<dynamic> _readCache(String path) async {
    try {
      final raw = await cache.get(_cacheKey(path));
      if (raw == null) return null;
      return jsonDecode(raw);
    } catch (_) {
      // Cache backend must never break navigation (e.g. missing plugins).
      return null;
    }
  }

  void _writeCacheAsync(String path, String rawBody) {
    // Never block the online path on disk I/O.
    unawaited(Future(() async {
      try {
        await cache.put(_cacheKey(path), rawBody);
      } catch (_) {}
    }));
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await _http
        .post(
          Uri.parse('$kApiBaseUrl/auth/login'),
          headers: _headers,
          body: jsonEncode({'email': email, 'password': password}),
        )
        .timeout(getTimeout);
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw ApiException(
        (body is Map && body['message'] != null)
            ? body['message'].toString()
            : 'Login failed',
      );
    }
    await saveTokens(body['accessToken'] as String, body['refreshToken'] as String);
    // Seed /auth/me so cold start works offline after a successful login.
    final user = body['user'];
    if (user != null) {
      _writeCacheAsync('/auth/me', jsonEncode(user));
    }
    usingOfflineData.value = false;
    return body as Map<String, dynamic>;
  }

  /// Always tries the network first (fresh data on page open). Falls back to
  /// a previously cached GET body only when the server can't be reached.
  Future<dynamic> get(String path) async {
    lastGetFromCache = false;
    try {
      final res = await _sendAuthed(
        () => _http
            .get(
              Uri.parse('$kApiBaseUrl$path'),
              headers: _headers,
            )
            .timeout(getTimeout),
      );
      if (res.statusCode >= 400) {
        final decoded = res.body.isEmpty ? null : jsonDecode(res.body);
        throw ApiException(
          (decoded is Map && decoded['message'] != null)
              ? decoded['message'].toString()
              : 'Request failed',
        );
      }
      // Cache the raw response body (already JSON text from the server).
      _writeCacheAsync(path, res.body);
      if (usingOfflineData.value) usingOfflineData.value = false;
      return jsonDecode(res.body);
    } catch (e) {
      if (e is ApiException) rethrow;
      if (!_isNetworkFailure(e)) rethrow;
      final cached = await _readCache(path);
      if (cached != null) {
        lastGetFromCache = true;
        usingOfflineData.value = true;
        return cached;
      }
      throw ApiException('You appear to be offline. Connect to refresh.');
    }
  }

  /// Walk offset pages for paginated list endpoints (bounded).
  Future<List<dynamic>> getAllPages(
    String path, {
    required String itemsKey,
    int pageSize = 100,
    int maxPages = 50,
  }) async {
    final all = <dynamic>[];
    var offset = 0;
    final sep = path.contains('?') ? '&' : '?';
    for (var i = 0; i < maxPages; i++) {
      final pagePath = '$path${sep}limit=$pageSize&offset=$offset';
      final data = await get(pagePath);
      if (data is List) return data;
      if (data is! Map) {
        throw ApiException('Unexpected list response');
      }
      final items = data[itemsKey] as List<dynamic>? ?? const [];
      all.addAll(items);
      if (data['hasMore'] != true) break;
      offset += pageSize;
    }
    return all;
  }

  Future<dynamic> post(String path, Map<String, dynamic> data) async {
    try {
      final res = await _sendAuthed(
        () => _http
            .post(
              Uri.parse('$kApiBaseUrl$path'),
              headers: _headers,
              body: jsonEncode(data),
            )
            .timeout(getTimeout),
      );
      final body = jsonDecode(res.body);
      if (res.statusCode >= 400) {
        throw ApiException(
          (body is Map && body['message'] != null)
              ? body['message'].toString()
              : 'Request failed',
        );
      }
      return body;
    } catch (e) {
      if (e is ApiException) rethrow;
      if (_isNetworkFailure(e)) {
        throw ApiException('You appear to be offline. Try again when connected.');
      }
      rethrow;
    }
  }

  Future<dynamic> patch(String path, Map<String, dynamic> data) async {
    try {
      final res = await _sendAuthed(
        () => _http
            .patch(
              Uri.parse('$kApiBaseUrl$path'),
              headers: _headers,
              body: jsonEncode(data),
            )
            .timeout(getTimeout),
      );
      final body = jsonDecode(res.body);
      if (res.statusCode >= 400) {
        throw ApiException(
          (body is Map && body['message'] != null)
              ? body['message'].toString()
              : 'Request failed',
        );
      }
      return body;
    } catch (e) {
      if (e is ApiException) rethrow;
      if (_isNetworkFailure(e)) {
        throw ApiException('You appear to be offline. Try again when connected.');
      }
      rethrow;
    }
  }

  Future<dynamic> delete(String path) async {
    try {
      final res = await _sendAuthed(
        () => _http
            .delete(
              Uri.parse('$kApiBaseUrl$path'),
              headers: _headers,
            )
            .timeout(getTimeout),
      );
      if (res.statusCode >= 400) {
        final body = res.body.isEmpty ? null : jsonDecode(res.body);
        throw ApiException(
          (body is Map && body['message'] != null)
              ? body['message'].toString()
              : 'Request failed',
        );
      }
      if (res.body.isEmpty) return null;
      return jsonDecode(res.body);
    } catch (e) {
      if (e is ApiException) rethrow;
      if (_isNetworkFailure(e)) {
        throw ApiException('You appear to be offline. Try again when connected.');
      }
      rethrow;
    }
  }

  /// Multipart file upload. [fields] become form fields alongside `file`.
  Future<dynamic> uploadFile(
    String path,
    String filePath,
    String filename, {
    Map<String, String> fields = const {},
  }) async {
    try {
      Future<http.Response> send() async {
        final req =
            http.MultipartRequest('POST', Uri.parse('$kApiBaseUrl$path'));
        req.headers.addAll(_authOnlyHeaders);
        fields.forEach((k, v) => req.fields[k] = v);
        req.files.add(await http.MultipartFile.fromPath('file', filePath,
            filename: filename));
        final streamed = await _http.send(req).timeout(getTimeout);
        return http.Response.fromStream(streamed);
      }

      final res = await _sendAuthed(send);
      final body = jsonDecode(res.body);
      if (res.statusCode >= 400) {
        throw ApiException(
          (body is Map && body['message'] != null)
              ? body['message'].toString()
              : 'Upload failed',
        );
      }
      return body;
    } catch (e) {
      if (e is ApiException) rethrow;
      if (_isNetworkFailure(e)) {
        throw ApiException('You appear to be offline. Try again when connected.');
      }
      rethrow;
    }
  }

  /// Test helper: wait for pending cache writes (online path is async).
  Future<void> flushCacheWrites() async {
    await Future<void>.delayed(const Duration(milliseconds: 80));
    await cache.ensureReady();
  }

  Future<Uint8List> downloadBytes(String path) async {
    try {
      final res = await _sendAuthed(
        () => _http
            .get(
              Uri.parse('$kApiBaseUrl$path'),
              headers: _authOnlyHeaders,
            )
            .timeout(getTimeout),
      );
      if (res.statusCode >= 400) {
        try {
          final body = jsonDecode(res.body);
          throw ApiException(
            (body is Map && body['message'] != null)
                ? body['message'].toString()
                : 'Download failed',
          );
        } catch (e) {
          if (e is ApiException) rethrow;
          throw ApiException('Download failed');
        }
      }
      return res.bodyBytes;
    } catch (e) {
      if (e is ApiException) rethrow;
      if (_isNetworkFailure(e)) {
        throw ApiException('You appear to be offline. Try again when connected.');
      }
      rethrow;
    }
  }
}

final api = ApiClient();
