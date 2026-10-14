import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';

class LocalePicker extends StatelessWidget {
  const LocalePicker({
    super.key,
    this.light = false,
    /// Icon button + menu (login / chrome); dropdown kept for compact forms.
    this.variant = LocalePickerVariant.dropdown,
  });

  final bool light;
  final LocalePickerVariant variant;

  static const _langs = [
    (code: 'en', label: 'English'),
    (code: 'ar', label: 'العربية'),
    (code: 'fr', label: 'Français'),
  ];

  @override
  Widget build(BuildContext context) {
    if (variant == LocalePickerVariant.icon) {
      return _LocaleIconMenu(light: light, langs: _langs);
    }

    final l10n = AppLocalizations.of(context)!;
    final code = localeController.locale.languageCode;
    return DropdownButton<String>(
      value: code,
      underline: const SizedBox.shrink(),
      dropdownColor: light
          ? Colors.white
          : Theme.of(context).colorScheme.surface,
      style: TextStyle(
        color: light ? Colors.white : Theme.of(context).colorScheme.onSurface,
        fontWeight: FontWeight.w600,
      ),
      iconEnabledColor: light ? Colors.white : null,
      items: const [
        DropdownMenuItem(value: 'en', child: Text('EN')),
        DropdownMenuItem(value: 'ar', child: Text('AR')),
        DropdownMenuItem(value: 'fr', child: Text('FR')),
      ],
      onChanged: (v) {
        if (v != null) localeController.setLocale(Locale(v));
      },
      hint: Text(l10n.language),
    );
  }
}

enum LocalePickerVariant { dropdown, icon }

class _LocaleIconMenu extends StatelessWidget {
  const _LocaleIconMenu({required this.light, required this.langs});

  final bool light;
  final List<({String code, String label})> langs;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final fg = light ? Colors.white : Theme.of(context).colorScheme.onSurface;
    final primary = Theme.of(context).colorScheme.primary;

    return ListenableBuilder(
      listenable: localeController,
      builder: (context, _) {
        return PopupMenuButton<String>(
          tooltip: l10n.language,
          icon: Icon(Icons.language_rounded, color: fg),
          color: Theme.of(context).colorScheme.surface,
          onSelected: (v) => localeController.setLocale(Locale(v)),
          itemBuilder: (context) => [
            for (final lang in langs)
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
        );
      },
    );
  }
}
