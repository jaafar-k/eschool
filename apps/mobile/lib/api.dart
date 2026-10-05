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

  /// True while the last successful GET came from disk because the network
  /// was unreachable. Screens can listen and show a light offline banner.
  final ValueNotifier<bool> usingOfflineData = ValueNotifier(false);

  /// Whether the most recent [get] returned cached data.
  bool lastGetFromCache = false;

  Future<void> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    accessToken = prefs.getString('accessToken');
  }

  Future<void> saveTokens(String access, String refresh) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('accessToken', access);
    await prefs.setString('refreshToken', refresh);
    accessToken = access;
  }

  Future<void> clearTokens() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('accessToken');
    await prefs.remove('refreshToken');
    accessToken = null;
    usingOfflineData.value = false;
    lastGetFromCache = false;
    try {
      await cache.clear();
    } catch (_) {}
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Map<String, String> get _authOnlyHeaders => {
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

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
      final res = await _http
          .get(
            Uri.parse('$kApiBaseUrl$path'),
            headers: _headers,
          )
          .timeout(getTimeout);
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

  Future<dynamic> post(String path, Map<String, dynamic> data) async {
    try {
      final res = await _http
          .post(
            Uri.parse('$kApiBaseUrl$path'),
            headers: _headers,
            body: jsonEncode(data),
          )
          .timeout(getTimeout);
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
      final res = await _http
          .patch(
            Uri.parse('$kApiBaseUrl$path'),
            headers: _headers,
            body: jsonEncode(data),
          )
          .timeout(getTimeout);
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
      final res = await _http
          .delete(
            Uri.parse('$kApiBaseUrl$path'),
            headers: _headers,
          )
          .timeout(getTimeout);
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
      final req = http.MultipartRequest('POST', Uri.parse('$kApiBaseUrl$path'));
      req.headers.addAll(_authOnlyHeaders);
      fields.forEach((k, v) => req.fields[k] = v);
      req.files.add(await http.MultipartFile.fromPath('file', filePath,
          filename: filename));
      final streamed = await _http.send(req).timeout(getTimeout);
      final res = await http.Response.fromStream(streamed);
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
      final res = await _http
          .get(
            Uri.parse('$kApiBaseUrl$path'),
            headers: _authOnlyHeaders,
          )
          .timeout(getTimeout);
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
