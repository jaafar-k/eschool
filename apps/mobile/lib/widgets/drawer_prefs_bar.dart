import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';
import 'theme_picker.dart';

/// Compact language + theme icons for the drawer footer (persists via controllers).
class DrawerPrefsBar extends StatelessWidget {
  const DrawerPrefsBar({super.key, required this.onSignOut});

  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpace.md,
        AppSpace.sm,
        AppSpace.sm,
        AppSpace.md,
      ),
      child: Row(
        children: [
          const _LocaleIconButton(),
          const ThemePicker(),
          const Spacer(),
          TextButton.icon(
            onPressed: onSignOut,
            icon: const Icon(Icons.logout, size: 20),
            label: Text(l10n.signOut),
            style: TextButton.styleFrom(
              foregroundColor: AppColors.danger,
              visualDensity: VisualDensity.compact,
            ),
          ),
        ],
      ),
    );
  }
}

class _LocaleIconButton extends StatelessWidget {
  const _LocaleIconButton();

  static const _langs = [
    (code: 'en', label: 'English'),
    (code: 'ar', label: 'العربية'),
    (code: 'fr', label: 'Français'),
  ];

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;

    return ListenableBuilder(
      listenable: localeController,
      builder: (context, _) {
        final code = localeController.locale.languageCode.toUpperCase();
        return PopupMenuButton<String>(
          tooltip: l10n.language,
          onSelected: (v) => localeController.setLocale(Locale(v)),
          itemBuilder: (context) => [
            for (final lang in _langs)
              PopupMenuItem(
                value: lang.code,
                child: Row(
                  children: [
                    SizedBox(
                      width: 28,
                      child: Text(
                        lang.code.toUpperCase(),
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: localeController.locale.languageCode == lang.code
                              ? primary
                              : null,
                        ),
                      ),
                    ),
                    Expanded(child: Text(lang.label)),
                    if (localeController.locale.languageCode == lang.code)
                      Icon(Icons.check_rounded, size: 18, color: brandFg(primary)),
                  ],
                ),
              ),
          ],
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.language_rounded, size: 22, color: context.mutedInk),
                const SizedBox(width: 4),
                Text(
                  code,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: context.mutedInk,
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
