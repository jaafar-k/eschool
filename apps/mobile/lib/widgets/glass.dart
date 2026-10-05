import 'dart:ui';

import 'package:flutter/material.dart';
import '../locale_branding.dart';
import '../theme.dart';

/// Telegram-inspired floating frosted chrome for the school app shell.
class AppGlass {
  static const double inset = 12;
  static const double radius = 26;
  static const double pillRadius = 22;
  static const double blurSigma = 28;
  static const double shadowBlur = 24;
  static const double shadowY = 10;

  static Color fill(BuildContext context) {
    return context.isDark
        ? const Color(0xFF1A2126).withValues(alpha: 0.58)
        : Colors.white.withValues(alpha: 0.62);
  }

  static Color border(BuildContext context) {
    return context.isDark
        ? Colors.white.withValues(alpha: 0.10)
        : Colors.white.withValues(alpha: 0.65);
  }

  static List<BoxShadow> shadow(BuildContext context) {
    return [
      BoxShadow(
        color: Colors.black.withValues(alpha: context.isDark ? 0.45 : 0.12),
        blurRadius: shadowBlur,
        offset: const Offset(0, shadowY),
      ),
    ];
  }
}

/// Frosted translucent panel — content shows through softly.
class GlassSurface extends StatelessWidget {
  const GlassSurface({
    super.key,
    required this.child,
    this.borderRadius,
    this.padding,
    this.clip = true,
  });

  final Widget child;
  final BorderRadius? borderRadius;
  final EdgeInsetsGeometry? padding;
  final bool clip;

  @override
  Widget build(BuildContext context) {
    final radius = borderRadius ?? BorderRadius.circular(AppGlass.radius);
    final panel = ClipRRect(
      borderRadius: radius,
      child: BackdropFilter(
        filter: ImageFilter.blur(
          sigmaX: AppGlass.blurSigma,
          sigmaY: AppGlass.blurSigma,
        ),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: AppGlass.fill(context),
            borderRadius: radius,
            border: Border.all(color: AppGlass.border(context), width: 0.8),
          ),
          child: padding == null ? child : Padding(padding: padding!, child: child),
        ),
      ),
    );

    // Outer shadow needs a non-clipped wrapper.
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: radius,
        boxShadow: AppGlass.shadow(context),
      ),
      child: panel,
    );
  }
}

/// Floating school header capsule (Telegram-style top chrome).
class FloatingSchoolHeader extends StatelessWidget {
  const FloatingSchoolHeader({
    super.key,
    required this.greeting,
    this.subtitle,
    this.fallbackTitle = 'eSchool',
    this.actions = const [],
  });

  final String greeting;
  final String? subtitle;
  final String fallbackTitle;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final school =
        brandingController.schoolName?.trim().isNotEmpty == true
            ? brandingController.schoolName!.trim()
            : fallbackTitle;
    final topInset = MediaQuery.paddingOf(context).top;
    final ink = context.ink;
    final muted = context.mutedInk;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppGlass.inset,
        topInset + AppGlass.inset * 0.6,
        AppGlass.inset,
        0,
      ),
      child: GlassSurface(
        borderRadius: BorderRadius.circular(AppGlass.pillRadius),
        padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
        child: Row(
          children: [
            if (brandingController.logoUrl != null)
              Padding(
                padding: const EdgeInsets.only(right: 10),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.network(
                    brandingController.logoUrl!,
                    height: 34,
                    width: 34,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const _GlassLogo(),
                  ),
                ),
              )
            else
              const Padding(
                padding: EdgeInsets.only(right: 10),
                child: _GlassLogo(),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    school,
                    style: TextStyle(
                      color: ink,
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      letterSpacing: -0.2,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    greeting,
                    style: TextStyle(
                      color: muted,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w500,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  if (subtitle != null)
                    Text(
                      subtitle!,
                      style: TextStyle(color: muted, fontSize: 11.5),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                ],
              ),
            ),
            ...actions.map((a) {
              if (a is IconButton) {
                return IconTheme(
                  data: IconThemeData(color: ink, size: 22),
                  child: a,
                );
              }
              return a;
            }),
          ],
        ),
      ),
    );
  }
}

class _GlassLogo extends StatelessWidget {
  const _GlassLogo();

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    return Container(
      height: 34,
      width: 34,
      decoration: BoxDecoration(
        color: primary.withValues(alpha: context.isDark ? 0.28 : 0.14),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Icon(Icons.school_rounded, color: primary, size: 18),
    );
  }
}

class GlassNavItem {
  const GlassNavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
}

/// Floating bottom tab capsule — content scrolls behind it.
class FloatingGlassNav extends StatelessWidget {
  const FloatingGlassNav({
    super.key,
    required this.items,
    required this.selectedIndex,
    required this.onSelect,
  });

  final List<GlassNavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    final primary = Theme.of(context).colorScheme.primary;
    final muted = context.mutedInk;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppGlass.inset,
        0,
        AppGlass.inset,
        bottom > 0 ? bottom : AppGlass.inset,
      ),
      child: GlassSurface(
        borderRadius: BorderRadius.circular(AppGlass.radius),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
        child: Row(
          children: [
            for (var i = 0; i < items.length; i++)
              Expanded(
                child: _GlassNavButton(
                  item: items[i],
                  selected: i == selectedIndex,
                  primary: primary,
                  muted: muted,
                  onTap: () => onSelect(i),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _GlassNavButton extends StatelessWidget {
  const _GlassNavButton({
    required this.item,
    required this.selected,
    required this.primary,
    required this.muted,
    required this.onTap,
  });

  final GlassNavItem item;
  final bool selected;
  final Color primary;
  final Color muted;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(vertical: 6),
          decoration: BoxDecoration(
            color: selected
                ? primary.withValues(alpha: context.isDark ? 0.28 : 0.14)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                selected ? item.selectedIcon : item.icon,
                size: selected ? 22 : 21,
                color: selected ? primary : muted,
              ),
              const SizedBox(height: 2),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w600,
                  color: selected ? primary : muted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Approximate reserved height so list content clears floating chrome.
double floatingHeaderClearance(BuildContext context) {
  return MediaQuery.paddingOf(context).top + 72;
}

double floatingNavClearance(BuildContext context) {
  final bottom = MediaQuery.paddingOf(context).bottom;
  return 76 + (bottom > 0 ? bottom : AppGlass.inset);
}

/// Bottom inset so FABs / primary actions sit above the floating glass nav.
EdgeInsets floatingFabInset(BuildContext context) {
  return EdgeInsets.only(bottom: floatingNavClearance(context) + 8);
}
