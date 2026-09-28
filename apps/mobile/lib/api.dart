import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'config.dart';

class ApiClient {
  String? accessToken;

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
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Map<String, String> get _authOnlyHeaders => {
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  /// Auth headers for media widgets (Image.network / VideoPlayer).
  Map<String, String> get mediaHeaders => Map<String, String>.from(_authOnlyHeaders);

  String attachmentDownloadUrl(String id) =>
      '$kApiBaseUrl/attachments/$id/download';

  Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await http.post(
      Uri.parse('$kApiBaseUrl/auth/login'),
      headers: _headers,
      body: jsonEncode({'email': email, 'password': password}),
    );
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(body['message'] ?? 'Login failed');
    }
    await saveTokens(body['accessToken'], body['refreshToken']);
    return body;
  }

  Future<dynamic> get(String path) async {
    final res = await http.get(
      Uri.parse('$kApiBaseUrl$path'),
      headers: _headers,
    );
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(body['message'] ?? 'Request failed');
    }
    return body;
  }

  Future<dynamic> post(String path, Map<String, dynamic> data) async {
    final res = await http.post(
      Uri.parse('$kApiBaseUrl$path'),
      headers: _headers,
      body: jsonEncode(data),
    );
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(body['message'] ?? 'Request failed');
    }
    return body;
  }

  Future<dynamic> patch(String path, Map<String, dynamic> data) async {
    final res = await http.patch(
      Uri.parse('$kApiBaseUrl$path'),
      headers: _headers,
      body: jsonEncode(data),
    );
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(body['message'] ?? 'Request failed');
    }
    return body;
  }

  Future<dynamic> delete(String path) async {
    final res = await http.delete(
      Uri.parse('$kApiBaseUrl$path'),
      headers: _headers,
    );
    if (res.statusCode >= 400) {
      final body = jsonDecode(res.body);
      throw Exception(body['message'] ?? 'Request failed');
    }
    if (res.body.isEmpty) return null;
    return jsonDecode(res.body);
  }

  /// Multipart file upload. [fields] become form fields alongside `file`.
  Future<dynamic> uploadFile(
    String path,
    String filePath,
    String filename, {
    Map<String, String> fields = const {},
  }) async {
    final req = http.MultipartRequest('POST', Uri.parse('$kApiBaseUrl$path'));
    req.headers.addAll(_authOnlyHeaders);
    fields.forEach((k, v) => req.fields[k] = v);
    req.files.add(await http.MultipartFile.fromPath('file', filePath,
        filename: filename));
    final streamed = await req.send();
    final res = await http.Response.fromStream(streamed);
    final body = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(body['message'] ?? 'Upload failed');
    }
    return body;
  }

  Future<Uint8List> downloadBytes(String path) async {
    final res = await http.get(
      Uri.parse('$kApiBaseUrl$path'),
      headers: _authOnlyHeaders,
    );
    if (res.statusCode >= 400) {
      try {
        final body = jsonDecode(res.body);
        throw Exception(body['message'] ?? 'Download failed');
      } catch (_) {
        throw Exception('Download failed');
      }
    }
    return res.bodyBytes;
  }
}

final api = ApiClient();
