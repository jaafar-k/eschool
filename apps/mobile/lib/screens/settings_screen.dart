import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/font_size_picker.dart';
import '../widgets/locale_picker.dart';
import '../widgets/theme_picker.dart';

/// Language, theme, and font size - persisted in SharedPreferences (user settings).
class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.settings)),
      body: ListView(
        padding: const EdgeInsets.all(AppSpace.page),
        children: [
          SectionHeader(l10n.settingsPreferences),
          SoftCard(
            child: Column(
              children: [
                _SettingsRow(
                  icon: Icons.language_rounded,
                  title: l10n.language,
                  trailing: const LocalePicker(),
                ),
                Divider(height: 20, color: context.lineColor),
                _SettingsRow(
                  icon: Icons.brightness_6_outlined,
                  title: l10n.themeAppearance,
                  trailing: const ThemePicker(),
                ),
                Divider(height: 20, color: context.lineColor),
                _SettingsRow(
                  icon: Icons.format_size_rounded,
                  title: l10n.fontSizeTitle,
                  trailing: const FontSizePicker(),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SettingsRow extends StatelessWidget {
  const _SettingsRow({
    required this.icon,
    required this.title,
    required this.trailing,
  });

  final IconData icon;
  final String title;
  final Widget trailing;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 22, color: context.mutedInk),
        const SizedBox(width: AppSpace.md),
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600),
          ),
        ),
        trailing,
      ],
    );
  }
}
