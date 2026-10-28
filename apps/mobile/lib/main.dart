import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart';
import 'api.dart';
import 'l10n/app_localizations.dart';
import 'locale_branding.dart';
import 'theme.dart';
import 'screens/login_screen.dart';
import 'screens/student_home.dart';
import 'screens/teacher_home.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Future.wait([
    localeController.load(),
    brandingController.hydrate(),
    themeController.load(),
    fontSizeController.load(),
  ]);
  runApp(const ESchoolApp());
}

class ESchoolApp extends StatelessWidget {
  const ESchoolApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([
        localeController,
        brandingController,
        themeController,
        fontSizeController,
      ]),
      builder: (context, _) {
        final primary = brandingController.primary;
        final secondary = brandingController.secondary;
        return MaterialApp(
          title: 'eSchool',
          debugShowCheckedModeBanner: false,
          theme: buildAppTheme(primary: primary, secondary: secondary),
          darkTheme: buildAppDarkTheme(primary: primary, secondary: secondary),
          themeMode: themeController.mode,
          locale: localeController.locale,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          builder: (context, child) {
            final mq = MediaQuery.of(context);
            return MediaQuery(
              data: mq.copyWith(
                textScaler: TextScaler.linear(fontSizeController.scale),
              ),
              child: child ?? const SizedBox.shrink(),
            );
          },
          home: const BootScreen(),
        );
      },
    );
  }
}

class BootScreen extends StatefulWidget {
  const BootScreen({super.key});

  @override
  State<BootScreen> createState() => _BootScreenState();
}

class _BootScreenState extends State<BootScreen> {
  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    await api.loadToken();
    if (!mounted) return;
    // Access may be expired; refresh token alone can restore via /auth/refresh.
    if (api.accessToken == null && !api.hasRefreshToken) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
      return;
    }
    try {
      final user = await api.get('/auth/me') as Map<String, dynamic>;
      await brandingController.load();
      if (!mounted) return;
      _goHome(user);
    } catch (_) {
      await api.clearTokens();
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
    }
  }

  void _goHome(Map<String, dynamic> user) {
    final role = user['role'] as String;
    Widget home;
    if (role == 'TEACHER') {
      home = TeacherHome(user: user);
    } else if (role == 'ADMIN') {
      home = Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        appBar: AppBar(
          title: Text(brandingController.schoolName ?? 'eSchool'),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: SoftCard(
              child: Row(
                children: [
                  Icon(Icons.computer_rounded, color: context.mutedInk, size: 28),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text(
                      AppLocalizations.of(context)?.adminWebOnly ??
                          'Admins use the web control panel.',
                      textAlign: TextAlign.start,
                      style: const TextStyle(fontSize: 14.5),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    } else {
      home = StudentParentHome(user: user);
    }
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => home),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: Center(
        child: CircularProgressIndicator(color: brandingController.primary),
      ),
    );
  }
}

String formatDue(String iso) {
  final d = DateTime.parse(iso).toLocal();
  return DateFormat.MMMd().format(d);
}

/// Formats minutes as "45 min" or "1h 30m".
String formatExpectedMinutes(int minutes, {String minLabel = 'min'}) {
  if (minutes < 60) return '$minutes $minLabel';
  final h = minutes ~/ 60;
  final m = minutes % 60;
  if (m == 0) return '${h}h';
  return '${h}h ${m}m';
}

String formatTime(String iso) {
  final d = DateTime.parse(iso).toLocal();
  return DateFormat.jm().format(d);
}

/// Locale-safe calendar day key (`yyyy-MM-dd` with ASCII digits).
/// Never use [DateFormat] for this - Arabic locale emits Eastern digits that break [DateTime.parse] / APIs.
String formatYmd(DateTime d) {
  final local = DateTime(d.year, d.month, d.day);
  final y = local.year.toString().padLeft(4, '0');
  final m = local.month.toString().padLeft(2, '0');
  final day = local.day.toString().padLeft(2, '0');
  return '$y-$m-$day';
}

String formatDayHeader(
  String ymd, {
  String todayLabel = 'Today',
  String tomorrowLabel = 'Tomorrow',
  String? yesterdayLabel,
}) {
  final d = DateTime.parse(ymd);
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final day = DateTime(d.year, d.month, d.day);
  if (day == today) return todayLabel;
  if (day == today.add(const Duration(days: 1))) return tomorrowLabel;
  if (yesterdayLabel != null &&
      day == today.subtract(const Duration(days: 1))) {
    return yesterdayLabel;
  }
  return DateFormat.EEEE().add_MMMd().format(d);
}
