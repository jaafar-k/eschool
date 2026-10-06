import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Local profile photo per user (device settings until server avatars exist).
class AvatarController extends ChangeNotifier {
  String? _userId;
  String? _path;

  String? get path => _path;
  bool get hasPhoto => _path != null && File(_path!).existsSync();

  Future<void> loadForUser(String userId) async {
    _userId = userId;
    final prefs = await SharedPreferences.getInstance();
    final stored = prefs.getString(_key(userId));
    if (stored != null && File(stored).existsSync()) {
      _path = stored;
    } else {
      _path = null;
    }
    notifyListeners();
  }

  Future<void> setPhotoFromPath(String sourcePath) async {
    final userId = _userId;
    if (userId == null) return;
    final dir = await getApplicationDocumentsDirectory();
    final ext = p.extension(sourcePath).isEmpty ? '.jpg' : p.extension(sourcePath);
    final dest = p.join(dir.path, 'avatar_$userId$ext');
    await File(sourcePath).copy(dest);
    _path = dest;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key(userId), dest);
    notifyListeners();
  }

  Future<void> clear() async {
    final userId = _userId;
    if (userId == null) return;
    if (_path != null) {
      try {
        final f = File(_path!);
        if (await f.exists()) await f.delete();
      } catch (_) {}
    }
    _path = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_key(userId));
    notifyListeners();
  }

  String _key(String userId) => 'eschool_avatar_$userId';
}

final avatarController = AvatarController();

/// Circular profile image or initials fallback.
class ProfileAvatar extends StatelessWidget {
  const ProfileAvatar({
    super.key,
    required this.name,
    this.size = 36,
    this.path,
  });

  final String name;
  final double size;
  final String? path;

  @override
  Widget build(BuildContext context) {
    final filePath = path;
    if (filePath != null &&
        !kIsWeb &&
        File(filePath).existsSync()) {
      return ClipOval(
        child: Image.file(
          File(filePath),
          width: size,
          height: size,
          fit: BoxFit.cover,
          errorBuilder: (_, __, ___) =>
              InitialsOnly(name: name, size: size),
        ),
      );
    }
    return InitialsOnly(name: name, size: size);
  }
}

class InitialsOnly extends StatelessWidget {
  const InitialsOnly({super.key, required this.name, this.size = 36});

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+'));
    String firstChar(String s) =>
        s.isEmpty ? '' : String.fromCharCode(s.runes.first);
    final initials = parts.isEmpty
        ? '?'
        : firstChar(parts.first).toUpperCase();
    // Nav tab uses a single letter; larger profile uses first+last when roomy.
    final label = size >= 56 && parts.length > 1
        ? '${firstChar(parts.first)}${firstChar(parts.last)}'.toUpperCase()
        : initials;
    final bg = Theme.of(context).colorScheme.primary;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bg.withValues(alpha: isDark ? 0.28 : 0.16),
        shape: BoxShape.circle,
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: size * 0.36,
          fontWeight: FontWeight.w700,
          color: bg,
        ),
      ),
    );
  }
}
