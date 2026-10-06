import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';
import '../widgets/locale_picker.dart';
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
        final muted = context.mutedInk;

        return Scaffold(
          backgroundColor: context.pageBg,
          body: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpace.lg,
                  vertical: AppSpace.section,
                ),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 400),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          const Spacer(),
                          const LocalePicker(),
                        ],
                      ),
                      const SizedBox(height: AppSpace.section),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          if (brandingController.logoUrl != null)
                            Padding(
                              padding: const EdgeInsetsDirectional.only(
                                end: AppSpace.md,
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(8),
                                child: Image.network(
                                  brandingController.logoUrl!,
                                  height: 48,
                                  width: 48,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) =>
                                      const _LoginLogoFallback(),
                                ),
                              ),
                            )
                          else
                            const Padding(
                              padding: EdgeInsetsDirectional.only(
                                end: AppSpace.md,
                              ),
                              child: _LoginLogoFallback(),
                            ),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  schoolName?.trim().isNotEmpty == true
                                      ? schoolName!
                                      : l10n.appTitle,
                                  style: TextStyle(
                                    color: ink,
                                    fontSize: 22,
                                    fontWeight: FontWeight.w600,
                                    letterSpacing: -0.3,
                                    height: 1.2,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  l10n.loginSubtitle,
                                  style: TextStyle(
                                    fontSize: 14,
                                    height: 1.35,
                                    color: muted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpace.lg),
                      SoftCard(
                        padding: const EdgeInsets.all(AppSpace.section),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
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
                                  color: Theme.of(context).colorScheme.error,
                                  fontSize: 13.5,
                                  height: 1.35,
                                ),
                              ),
                            ],
                            const SizedBox(height: 18),
                            FilledButton(
                              onPressed: busy ? null : _submit,
                              child: Text(busy ? l10n.pleaseWait : l10n.signIn),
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
        );
      },
    );
  }
}

class _LoginLogoFallback extends StatelessWidget {
  const _LoginLogoFallback();

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    return Container(
      height: 48,
      width: 48,
      decoration: BoxDecoration(
        color: primary.withValues(alpha: context.isDark ? 0.22 : 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(Icons.school_rounded, color: primary, size: 26),
    );
  }
}
