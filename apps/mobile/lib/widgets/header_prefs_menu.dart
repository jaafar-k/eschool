import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';

enum _PrefsPanel { root, language, theme }

/// Overflow (⋮) - rounded soft panel with slide transitions between submenus.
class HeaderPrefsMenu extends StatefulWidget {
  const HeaderPrefsMenu({super.key});

  @override
  State<HeaderPrefsMenu> createState() => _HeaderPrefsMenuState();
}

class _HeaderPrefsMenuState extends State<HeaderPrefsMenu>
    with SingleTickerProviderStateMixin {
  final _link = LayerLink();
  final _overlay = OverlayPortalController();
  late final AnimationController _anim;
  late final Animation<double> _fade;
  late final Animation<Offset> _slide;

  _PrefsPanel _panel = _PrefsPanel.root;
  /// +1 = forward into submenu, −1 = back to root.
  int _slideDir = 1;

  static const _langs = [
    (code: 'en', label: 'English'),
    (code: 'ar', label: 'العربية'),
    (code: 'fr', label: 'Français'),
  ];

  @override
  void initState() {
    super.initState();
    _anim = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 240),
    );
    _fade = CurvedAnimation(parent: _anim, curve: Curves.easeOutCubic);
    _slide = Tween<Offset>(
      begin: const Offset(0, -0.06),
      end: Offset.zero,
    ).animate(CurvedAnimation(parent: _anim, curve: Curves.easeOutCubic));
  }

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  Future<void> _open() async {
    setState(() {
      _panel = _PrefsPanel.root;
      _slideDir = 1;
    });
    _overlay.show();
    await _anim.forward(from: 0);
  }

  Future<void> _close() async {
    await _anim.reverse();
    if (mounted) _overlay.hide();
  }

  void _toggle() {
    if (_overlay.isShowing) {
      _close();
    } else {
      _open();
    }
  }

  void _go(_PrefsPanel next) {
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final forward = next == _PrefsPanel.root ? -1 : 1;
    setState(() {
      // Submenus slide in from the “end” side (start in RTL).
      _slideDir = rtl ? -forward : forward;
      _panel = next;
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return ListenableBuilder(
      listenable: Listenable.merge([localeController, themeController]),
      builder: (context, _) {
        return CompositedTransformTarget(
          link: _link,
          child: OverlayPortal(
            controller: _overlay,
            overlayChildBuilder: (overlayContext) {
              // Anchor to the “end” side so the panel opens inward (LTR: left of ⋮, RTL: right).
              final rtl =
                  Directionality.of(context) == TextDirection.rtl;
              return Stack(
                children: [
                  // Dismiss scrim
                  Positioned.fill(
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: _close,
                      child: const ColoredBox(color: Colors.transparent),
                    ),
                  ),
                  CompositedTransformFollower(
                    link: _link,
                    showWhenUnlinked: false,
                    targetAnchor:
                        rtl ? Alignment.bottomLeft : Alignment.bottomRight,
                    followerAnchor:
                        rtl ? Alignment.topLeft : Alignment.topRight,
                    offset: const Offset(0, 6),
                    child: FadeTransition(
                      opacity: _fade,
                      child: SlideTransition(
                        position: _slide,
                        child: _PrefsMenuCard(
                          child: AnimatedSwitcher(
                            duration: const Duration(milliseconds: 260),
                            switchInCurve: Curves.easeOutCubic,
                            switchOutCurve: Curves.easeInCubic,
                            transitionBuilder: (child, anim) {
                              final begin = Offset(0.12 * _slideDir, 0);
                              return FadeTransition(
                                opacity: anim,
                                child: SlideTransition(
                                  position: Tween<Offset>(
                                    begin: begin,
                                    end: Offset.zero,
                                  ).animate(anim),
                                  child: child,
                                ),
                              );
                            },
                            child: KeyedSubtree(
                              key: ValueKey(_panel),
                              child: _buildPanel(context, l10n),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              );
            },
            child: IconButton(
              tooltip: l10n.menu,
              icon: const Icon(Icons.more_vert_rounded),
              onPressed: _toggle,
            ),
          ),
        );
      },
    );
  }

  Widget _buildPanel(BuildContext context, AppLocalizations l10n) {
    final lang = localeController.locale.languageCode;
    final mode = themeController.mode;
    final primary = Theme.of(context).colorScheme.primary;

    switch (_panel) {
      case _PrefsPanel.root:
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _PrefsRow(
              icon: Icons.language_rounded,
              label: l10n.language,
              trailing: _DirectionalChevron(
                Icons.chevron_right_rounded,
                color: context.mutedInk,
              ),
              onTap: () => _go(_PrefsPanel.language),
            ),
            _PrefsRow(
              icon: Icons.palette_outlined,
              label: l10n.themeAppearance,
              trailing: _DirectionalChevron(
                Icons.chevron_right_rounded,
                color: context.mutedInk,
              ),
              onTap: () => _go(_PrefsPanel.theme),
            ),
          ],
        );
      case _PrefsPanel.language:
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _PrefsBackRow(
              label: l10n.language,
              onBack: () => _go(_PrefsPanel.root),
            ),
            for (final l in _langs)
              _PrefsRow(
                icon: lang == l.code
                    ? Icons.check_circle_rounded
                    : Icons.circle_outlined,
                iconColor: lang == l.code ? primary : null,
                label: l.label,
                selected: lang == l.code,
                onTap: () async {
                  await localeController.setLocale(Locale(l.code));
                  await _close();
                },
              ),
          ],
        );
      case _PrefsPanel.theme:
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _PrefsBackRow(
              label: l10n.themeAppearance,
              onBack: () => _go(_PrefsPanel.root),
            ),
            _PrefsRow(
              icon: mode == ThemeMode.system
                  ? Icons.check_circle_rounded
                  : Icons.brightness_auto_outlined,
              iconColor: mode == ThemeMode.system ? primary : null,
              label: l10n.themeSystem,
              selected: mode == ThemeMode.system,
              onTap: () async {
                await themeController.setMode(ThemeMode.system);
                await _close();
              },
            ),
            _PrefsRow(
              icon: mode == ThemeMode.light
                  ? Icons.check_circle_rounded
                  : Icons.light_mode_outlined,
              iconColor: mode == ThemeMode.light ? primary : null,
              label: l10n.themeLight,
              selected: mode == ThemeMode.light,
              onTap: () async {
                await themeController.setMode(ThemeMode.light);
                await _close();
              },
            ),
            _PrefsRow(
              icon: mode == ThemeMode.dark
                  ? Icons.check_circle_rounded
                  : Icons.dark_mode_outlined,
              iconColor: mode == ThemeMode.dark ? primary : null,
              label: l10n.themeDark,
              selected: mode == ThemeMode.dark,
              onTap: () async {
                await themeController.setMode(ThemeMode.dark);
                await _close();
              },
            ),
          ],
        );
    }
  }
}

/// Flips leading/trailing chevrons in RTL.
class _DirectionalChevron extends StatelessWidget {
  const _DirectionalChevron(this.icon, {this.size = 20, this.color});

  final IconData icon;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return DirectionalIcon(icon, size: size, color: color);
  }
}

class _PrefsMenuCard extends StatelessWidget {
  const _PrefsMenuCard({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(AppSpace.homeCardRadius);
    return Material(
      color: Colors.transparent,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minWidth: 200, maxWidth: 260),
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: radius,
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(
                  alpha: context.isDark ? 0.40 : 0.12,
                ),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: SoftCard(
            bordered: false,
            radius: AppSpace.homeCardRadius,
            padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _PrefsBackRow extends StatelessWidget {
  const _PrefsBackRow({required this.label, required this.onBack});

  final String label;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onBack,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            child: Row(
              children: [
                _DirectionalChevron(
                  Icons.chevron_left_rounded,
                  size: 22,
                  color: context.mutedInk,
                ),
                const SizedBox(width: 4),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: context.mutedInk,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PrefsRow extends StatelessWidget {
  const _PrefsRow({
    required this.icon,
    required this.label,
    required this.onTap,
    this.trailing,
    this.iconColor,
    this.selected = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final Widget? trailing;
  final Color? iconColor;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
          decoration: BoxDecoration(
            color: selected
                ? primary.withValues(alpha: context.isDark ? 0.22 : 0.10)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              Icon(
                icon,
                size: 20,
                color: iconColor ?? context.mutedInk,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 14.5,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                    color: selected ? context.brandAccent : context.ink,
                  ),
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
        ),
      ),
    );
  }
}
