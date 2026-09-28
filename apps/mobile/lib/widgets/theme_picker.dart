import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';

/// Compact appearance menu (system / light / dark).
class ThemePicker extends StatelessWidget {
  const ThemePicker({super.key, this.light = false});

  /// White icons/text for use on branded gradient headers.
  final bool light;

  IconData _iconFor(ThemeMode mode) => switch (mode) {
        ThemeMode.light => Icons.light_mode_outlined,
        ThemeMode.dark => Icons.dark_mode_outlined,
        ThemeMode.system => Icons.brightness_auto_outlined,
      };

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final fg = light ? Colors.white : Theme.of(context).colorScheme.onSurface;

    return ListenableBuilder(
      listenable: themeController,
      builder: (context, _) {
        return PopupMenuButton<ThemeMode>(
          tooltip: l10n.themeAppearance,
          icon: Icon(_iconFor(themeController.mode), color: fg),
          color: Theme.of(context).colorScheme.surface,
          onSelected: themeController.setMode,
          itemBuilder: (context) => [
            PopupMenuItem(
              value: ThemeMode.system,
              child: _row(
                context,
                Icons.brightness_auto_outlined,
                l10n.themeSystem,
                ThemeMode.system,
              ),
            ),
            PopupMenuItem(
              value: ThemeMode.light,
              child: _row(
                context,
                Icons.light_mode_outlined,
                l10n.themeLight,
                ThemeMode.light,
              ),
            ),
            PopupMenuItem(
              value: ThemeMode.dark,
              child: _row(
                context,
                Icons.dark_mode_outlined,
                l10n.themeDark,
                ThemeMode.dark,
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _row(
    BuildContext context,
    IconData icon,
    String label,
    ThemeMode mode,
  ) {
    final selected = themeController.mode == mode;
    return Row(
      children: [
        Icon(icon, size: 20),
        const SizedBox(width: 12),
        Expanded(child: Text(label)),
        if (selected)
          Icon(
            Icons.check_rounded,
            size: 18,
            color: Theme.of(context).colorScheme.primary,
          ),
      ],
    );
  }
}
