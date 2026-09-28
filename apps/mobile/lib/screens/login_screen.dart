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
              padding: const EdgeInsets.all(24),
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
        final primary = brandingController.primary;
        final schoolName = brandingController.schoolName;
        final bottom = context.pageBg;
        return Scaffold(
          body: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [primary, bottom],
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                stops: const [0.0, 0.45],
              ),
            ),
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (brandingController.logoUrl != null)
                          Padding(
                            padding: const EdgeInsets.only(right: 12),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Image.network(
                                brandingController.logoUrl!,
                                height: 48,
                                width: 48,
                                fit: BoxFit.cover,
                                errorBuilder: (_, __, ___) => Container(
                                  height: 48,
                                  width: 48,
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: 0.25),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: const Icon(
                                    Icons.school_rounded,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                            ),
                          )
                        else
                          Padding(
                            padding: const EdgeInsets.only(right: 12),
                            child: Container(
                              height: 48,
                              width: 48,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.25),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.school_rounded,
                                color: Colors.white,
                                size: 28,
                              ),
                            ),
                          ),
                        Expanded(
                          child: Text(
                            schoolName?.trim().isNotEmpty == true
                                ? schoolName!
                                : l10n.appTitle,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 26,
                              fontWeight: FontWeight.w800,
                              height: 1.15,
                            ),
                          ),
                        ),
                        const LocalePicker(light: true),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      l10n.loginSubtitle,
                      style: TextStyle(
                        fontSize: 14,
                        color: Colors.white.withValues(alpha: 0.9),
                      ),
                    ),
                    const SizedBox(height: 32),
                    SoftCard(
                      accent: primary,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          TextField(
                            controller: emailCtrl,
                            keyboardType: TextInputType.emailAddress,
                            style: const TextStyle(fontSize: 15),
                            decoration: InputDecoration(
                              labelText: l10n.email,
                              prefixIcon: const Icon(Icons.mail_outline_rounded),
                            ),
                          ),
                          const SizedBox(height: 14),
                          TextField(
                            controller: passCtrl,
                            obscureText: true,
                            style: const TextStyle(fontSize: 15),
                            decoration: InputDecoration(
                              labelText: l10n.password,
                              prefixIcon: const Icon(Icons.lock_outline_rounded),
                            ),
                          ),
                          if (error != null) ...[
                            const SizedBox(height: 14),
                            Row(
                              children: [
                                const Icon(
                                  Icons.error_outline,
                                  color: AppColors.coral,
                                  size: 22,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    error!,
                                    style: const TextStyle(
                                      color: AppColors.coral,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 18),
                          FilledButton.icon(
                            onPressed: busy ? null : _submit,
                            icon: Icon(
                              busy
                                  ? Icons.hourglass_top_rounded
                                  : Icons.login_rounded,
                            ),
                            label: Text(busy ? l10n.pleaseWait : l10n.signIn),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
