import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';

/// Compact text-size menu (small / medium / large / very large).
class FontSizePicker extends StatelessWidget {
  const FontSizePicker({super.key, this.light = false});

  /// White icons for branded gradient headers / login.
  final bool light;

  IconData _iconFor(AppFontSize size) => switch (size) {
        AppFontSize.small => Icons.text_fields,
        AppFontSize.medium => Icons.format_size,
        AppFontSize.large => Icons.format_size,
        AppFontSize.veryLarge => Icons.accessibility_new_rounded,
      };

  String _label(AppLocalizations l10n, AppFontSize size) => switch (size) {
        AppFontSize.small => l10n.fontSizeSmall,
        AppFontSize.medium => l10n.fontSizeMedium,
        AppFontSize.large => l10n.fontSizeLarge,
        AppFontSize.veryLarge => l10n.fontSizeVeryLarge,
      };

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final fg = light ? Colors.white : Theme.of(context).colorScheme.onSurface;

    return ListenableBuilder(
      listenable: fontSizeController,
      builder: (context, _) {
        return PopupMenuButton<AppFontSize>(
          tooltip: l10n.fontSizeTitle,
          icon: Icon(_iconFor(fontSizeController.size), color: fg),
          color: Theme.of(context).colorScheme.surface,
          onSelected: fontSizeController.setSize,
          itemBuilder: (context) => [
            for (final size in AppFontSize.values)
              PopupMenuItem(
                value: size,
                child: _row(context, size, _label(l10n, size)),
              ),
          ],
        );
      },
    );
  }

  Widget _row(BuildContext context, AppFontSize size, String label) {
    final selected = fontSizeController.size == size;
    return Row(
      children: [
        Icon(_iconFor(size), size: 20),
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
