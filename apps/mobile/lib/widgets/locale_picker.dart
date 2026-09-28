import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';

class LocalePicker extends StatelessWidget {
  const LocalePicker({super.key, this.light = false});

  final bool light;

  @override
  Widget build(BuildContext context) {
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
