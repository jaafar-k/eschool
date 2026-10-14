import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';
import '../widgets/locale_picker.dart';
import '../widgets/login_doodles.dart';
import '../widgets/theme_picker.dart';
import 'student_home.dart';
import 'teacher_home.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final emailCtrl = TextEditingController(text: 'student@eschool.test');
  final passCtrl = TextEditingController(text: 'Password1');
  String? error;
  bool busy = false;

  @override
  void dispose() {
    emailCtrl.dispose();
    passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final res = await api.login(emailCtrl.text.trim(), passCtrl.text);
      final user = res['user'] as Map<String, dynamic>;
      await brandingController.load();
      if (!mounted) return;
      final role = user['role'] as String;
      final l10n = AppLocalizations.of(context)!;
      Widget next;
      if (role == 'TEACHER') {
        next = TeacherHome(user: user);
      } else if (role == 'ADMIN') {
        next = Scaffold(
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          appBar: AppBar(
            title: Text(brandingController.schoolName ?? l10n.appTitle),
          ),
          body: Center(
            child: Padding(
              padding: const EdgeInsets.all(AppSpace.lg),
              child: SoftCard(
                child: Row(
                  children: [
                    Icon(Icons.computer_rounded, color: context.mutedInk, size: 28),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Text(
                        l10n.adminWebOnly,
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
        next = StudentParentHome(user: user);
      }
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => next),
      );
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return ListenableBuilder(
      listenable: brandingController,
      builder: (context, _) {
        final schoolName = brandingController.schoolName;
        final ink = context.ink;
        final surface = Theme.of(context).colorScheme.surface;
        final dot = ink.withValues(alpha: context.isDark ? 0.07 : 0.055);

        return Scaffold(
          backgroundColor: context.pageBg,
          body: Stack(
            fit: StackFit.expand,
            children: [
              // Soft classroom-paper grain + wash (admin .es-login)
              CustomPaint(
                painter: _LoginDotPainter(dot),
                child: const SizedBox.expand(),
              ),
              DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      surface.withValues(alpha: 0.55),
                      surface.withValues(alpha: 0),
                    ],
                    stops: const [0, 0.42],
                  ),
                ),
              ),
              const LoginDoodles(),
              SafeArea(
                child: Center(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpace.page,
                      vertical: AppSpace.section,
                    ),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 360),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Align(
                            alignment: AlignmentDirectional.centerEnd,
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                ThemePicker(),
                                LocalePicker(
                                  variant: LocalePickerVariant.icon,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 8),
                          Container(
                            decoration: BoxDecoration(
                              color: context.cardBg,
                              borderRadius:
                                  BorderRadius.circular(AppSpace.radius),
                              border: Border.all(color: context.lineColor),
                              boxShadow: [
                                BoxShadow(
                                  color:
                                      AppColors.ink.withValues(alpha: 0.12),
                                  blurRadius: 28,
                                  offset: const Offset(0, 8),
                                  spreadRadius: -16,
                                ),
                              ],
                            ),
                            padding:
                                const EdgeInsets.fromLTRB(28, 28, 28, 28),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.center,
                                  children: [
                                    if (brandingController.logoUrl != null)
                                      Padding(
                                        padding:
                                            const EdgeInsetsDirectional.only(
                                          end: 14,
                                        ),
                                        child: ClipRRect(
                                          borderRadius:
                                              BorderRadius.circular(8),
                                          child: Image.network(
                                            brandingController.logoUrl!,
                                            height: 44,
                                            width: 44,
                                            fit: BoxFit.cover,
                                            errorBuilder: (_, __, ___) =>
                                                const _LoginLogoFallback(),
                                          ),
                                        ),
                                      )
                                    else
                                      const Padding(
                                        padding: EdgeInsetsDirectional.only(
                                          end: 14,
                                        ),
                                        child: _LoginLogoFallback(),
                                      ),
                                    Expanded(
                                      child: Text(
                                        schoolName?.trim().isNotEmpty == true
                                            ? schoolName!
                                            : l10n.appTitle,
                                        style: TextStyle(
                                          color: ink,
                                          fontSize: 20,
                                          fontWeight: FontWeight.w600,
                                          letterSpacing: -0.3,
                                          height: 1.2,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 24),
                                TextField(
                                  controller: emailCtrl,
                                  keyboardType: TextInputType.emailAddress,
                                  textInputAction: TextInputAction.next,
                                  style: const TextStyle(fontSize: 15),
                                  decoration: InputDecoration(
                                    labelText: l10n.email,
                                  ),
                                ),
                                const SizedBox(height: 14),
                                TextField(
                                  controller: passCtrl,
                                  obscureText: true,
                                  textInputAction: TextInputAction.done,
                                  onSubmitted: (_) {
                                    if (!busy) _submit();
                                  },
                                  style: const TextStyle(fontSize: 15),
                                  decoration: InputDecoration(
                                    labelText: l10n.password,
                                  ),
                                ),
                                if (error != null) ...[
                                  const SizedBox(height: 14),
                                  Text(
                                    error!,
                                    style: TextStyle(
                                      color: Theme.of(context)
                                          .colorScheme
                                          .error,
                                      fontSize: 13.5,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 22),
                                FilledButton(
                                  onPressed: busy ? null : _submit,
                                  child: Text(
                                    busy ? l10n.pleaseWait : l10n.signIn,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _LoginDotPainter extends CustomPainter {
  _LoginDotPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    const step = 14.0;
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    for (var y = 0.0; y < size.height; y += step) {
      for (var x = 0.0; x < size.width; x += step) {
        canvas.drawCircle(Offset(x, y), 0.9, paint);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _LoginDotPainter old) => color != old.color;
}

class _LoginLogoFallback extends StatelessWidget {
  const _LoginLogoFallback();

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    return Container(
      height: 44,
      width: 44,
      decoration: BoxDecoration(
        color: primary.withValues(alpha: context.isDark ? 0.22 : 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(Icons.school_rounded, color: brandFg(primary), size: 22),
    );
  }
}
