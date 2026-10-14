import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'brand_contrast.dart';
import 'config.dart';

const _localeKey = 'eschool_locale';
const _schoolNameKey = 'eschool_school_name';
const _logoUrlKey = 'eschool_logo_url';
const _primaryKey = 'eschool_primary';
const _secondaryKey = 'eschool_secondary';
/// Fallback when a school has no primary/secondary - live UI uses [BrandingController].
const defaultPrimary = Color(0xFFCCEABC);
const defaultSecondary = Color(0xFFFDCC9D);

class LocaleController extends ChangeNotifier {
  Locale _locale = const Locale('en');
  Locale get locale => _locale;

  void _syncIntl() {
    Intl.defaultLocale = _locale.toLanguageTag();
  }

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final code = prefs.getString(_localeKey) ?? 'en';
    _locale = Locale(code);
    _syncIntl();
    notifyListeners();
  }

  Future<void> setLocale(Locale locale) async {
    _locale = locale;
    _syncIntl();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_localeKey, locale.languageCode);
    notifyListeners();
  }
}

class BrandingController extends ChangeNotifier {
  String? schoolName;
  String? logoUrl;
  Color primary = defaultPrimary;
  Color secondary = defaultSecondary;

  /// Contrast-safe brand for text/icons on light surfaces.
  Color get primaryFg => brandFg(primary);
  Color get secondaryFg => brandFg(secondary);
  /// Ink/white label on a primary-filled control.
  Color get onPrimary => onBrandFill(primary);

  /// Resolve API-relative logo paths (e.g. `/api/v1/public/logos/…`) for Image.network.
  String? resolveMediaUrl(String? url) {
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (!url.startsWith('/')) return url;
    final origin = kApiBaseUrl.replaceFirst(RegExp(r'/api/v1/?$'), '');
    return '$origin$url';
  }

  Color _parseHex(String? hex, Color fallback) {
    if (hex == null || hex.isEmpty) return fallback;
    var h = hex.replaceFirst('#', '');
    if (h.length == 3) {
      h = h.split('').map((c) => '$c$c').join();
    }
    if (h.length != 6) return fallback;
    return Color(int.parse('FF$h', radix: 16));
  }

  String _toHex(Color c) {
    int ch(double v) => (v * 255.0).round().clamp(0, 255);
    return '#${ch(c.r).toRadixString(16).padLeft(2, '0')}'
        '${ch(c.g).toRadixString(16).padLeft(2, '0')}'
        '${ch(c.b).toRadixString(16).padLeft(2, '0')}';
  }

  /// Restore last-known school branding (login + cold start).
  Future<void> hydrate() async {
    final prefs = await SharedPreferences.getInstance();
    schoolName = prefs.getString(_schoolNameKey);
    logoUrl = resolveMediaUrl(prefs.getString(_logoUrlKey));
    primary = _parseHex(prefs.getString(_primaryKey), defaultPrimary);
    secondary = _parseHex(prefs.getString(_secondaryKey), defaultSecondary);
    notifyListeners();
  }

  Future<void> _persist() async {
    final prefs = await SharedPreferences.getInstance();
    if (schoolName != null && schoolName!.isNotEmpty) {
      await prefs.setString(_schoolNameKey, schoolName!);
    }
    if (logoUrl != null && logoUrl!.isNotEmpty) {
      await prefs.setString(_logoUrlKey, logoUrl!);
    } else {
      await prefs.remove(_logoUrlKey);
    }
    await prefs.setString(_primaryKey, _toHex(primary));
    await prefs.setString(_secondaryKey, _toHex(secondary));
  }

  Future<void> load() async {
    try {
      final school = await api.get('/schools/mine') as Map<String, dynamic>;
      schoolName = school['name'] as String?;
      logoUrl = resolveMediaUrl(school['logoUrl'] as String?);
      primary = _parseHex(school['primaryColor'] as String?, defaultPrimary);
      secondary =
          _parseHex(school['secondaryColor'] as String?, defaultSecondary);
      await _persist();
      notifyListeners();
    } catch (_) {
      // keep cached / defaults
      await hydrate();
    }
  }

  /// Clear session theme override; keep cached school name for login.
  Future<void> reset() async {
    await hydrate();
  }
}

final localeController = LocaleController();
final brandingController = BrandingController();
