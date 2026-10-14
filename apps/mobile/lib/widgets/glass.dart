import 'dart:ui';

import 'package:flutter/material.dart';
import '../locale_branding.dart';
import '../theme.dart';
import 'shell_nav_scope.dart';

/// Telegram-inspired floating frosted chrome - tight insets, soft shadow.
class AppGlass {
  /// Edge gap for header / nav / FAB stack (Telegram-like, not airy).
  static const double inset = 8;
  static const double radius = 22;
  static const double pillRadius = 18;
  static const double blurSigma = 24;
  static const double shadowBlur = 14;
  static const double shadowY = 5;
  /// Compact floating nav pill height (icon + label).
  static const double navHeight = 48;

  /// Prefer solid glass fill when animations are disabled or DPI is low.
  static bool preferLiteGlass(BuildContext context) {
    final mq = MediaQuery.of(context);
    if (mq.disableAnimations || mq.accessibleNavigation) return true;
    // Low DPR phones struggle with live backdrop blur.
    if (mq.devicePixelRatio < 2.0) return true;
    return false;
  }

  static double blurFor(BuildContext context) =>
      preferLiteGlass(context) ? 0 : blurSigma;
  /// Width per nav destination (Telegram-style compact tabs).
  static const double navItemWidth = 72;
  /// Gap between nav icon and label.
  static const double navIconLabelGap = 5;
  /// Circular search / action button above the nav.
  static const double actionSize = 48;
  /// Gap between stacked circular FABs (compose above search) and nav.
  static const double fabStackGap = 6;
  /// Extra lift of FABs above the floating nav capsule.
  static const double fabAboveNav = 8;

  static Color fill(BuildContext context, {bool lite = false}) {
    final dark = context.isDark;
    if (lite) {
      return dark
          ? const Color(0xFF1A2126).withValues(alpha: 0.92)
          : Colors.white.withValues(alpha: 0.94);
    }
    return dark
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
        color: Colors.black.withValues(alpha: context.isDark ? 0.40 : 0.10),
        blurRadius: shadowBlur,
        offset: const Offset(0, shadowY),
      ),
    ];
  }
}

/// Frosted translucent panel - content shows through softly.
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
    final lite = AppGlass.preferLiteGlass(context);
    final sigma = AppGlass.blurFor(context);
    final content = DecoratedBox(
      decoration: BoxDecoration(
        color: AppGlass.fill(context, lite: lite || sigma <= 0),
        borderRadius: radius,
        border: Border.all(color: AppGlass.border(context), width: 0.7),
      ),
      child: padding == null ? child : Padding(padding: padding!, child: child),
    );

    // Isolate blur layers so scrolling content doesn't re-blur every frame.
    final panel = ClipRRect(
      borderRadius: radius,
      child: sigma > 0
          ? RepaintBoundary(
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: sigma, sigmaY: sigma),
                child: content,
              ),
            )
          : content,
    );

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
        topInset + 4,
        AppGlass.inset,
        0,
      ),
      child: GlassSurface(
        borderRadius: BorderRadius.circular(AppGlass.pillRadius),
        padding: const EdgeInsetsDirectional.fromSTEB(10, 7, 2, 7),
        child: Row(
          children: [
            if (brandingController.logoUrl != null)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(9),
                  child: Image.network(
                    brandingController.logoUrl!,
                    height: 30,
                    width: 30,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const _GlassLogo(),
                  ),
                ),
              )
            else
              const Padding(
                padding: EdgeInsetsDirectional.only(end: 8),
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
                      fontSize: 14.5,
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
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  if (subtitle != null)
                    Text(
                      subtitle!,
                      style: TextStyle(color: muted, fontSize: 11),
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
      height: 30,
      width: 30,
      decoration: BoxDecoration(
        color: primary.withValues(alpha: context.isDark ? 0.28 : 0.14),
        borderRadius: BorderRadius.circular(9),
      ),
      child: Icon(Icons.school_rounded, color: context.brandAccent, size: 16),
    );
  }
}

class GlassNavItem {
  const GlassNavItem({
    required this.label,
    this.icon,
    this.selectedIcon,
    this.customIcon,
    this.customSelectedIcon,
  }) : assert(
          (icon != null && selectedIcon != null) || customIcon != null,
          'Provide icons or a customIcon',
        );

  final IconData? icon;
  final IconData? selectedIcon;
  final Widget? customIcon;
  final Widget? customSelectedIcon;
  final String label;
}

/// Floating bottom tab capsule - shrink-wrapped (~72px per tab), full stadium highlight.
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

  /// Inner pill radius so selected highlight matches the outer capsule curve.
  static double get _innerRadius =>
      (AppGlass.navHeight - 4) / 2; // 2px padding top+bottom

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    final accent = context.brandAccent;
    final muted = context.mutedInk;

    // Prefer viewPadding - nested routes often zero out padding.bottom.
    final safeBottom = MediaQuery.viewPaddingOf(context).bottom;
    final lift = safeBottom > 0 ? safeBottom : AppGlass.inset;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppGlass.inset,
        0,
        AppGlass.inset,
        lift,
      ),
      child: Align(
        alignment: Alignment.bottomCenter,
        child: SizedBox(
          height: AppGlass.navHeight,
          child: GlassSurface(
            borderRadius: BorderRadius.circular(AppGlass.navHeight / 2),
            padding: const EdgeInsets.all(2),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < items.length; i++)
                  SizedBox(
                    width: AppGlass.navItemWidth,
                    child: _GlassNavButton(
                      item: items[i],
                      selected: i == selectedIndex,
                      wash: primary,
                      accent: accent,
                      muted: muted,
                      radius: _innerRadius,
                      onTap: () => onSelect(i),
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

class _GlassNavButton extends StatelessWidget {
  const _GlassNavButton({
    required this.item,
    required this.selected,
    required this.wash,
    required this.accent,
    required this.muted,
    required this.radius,
    required this.onTap,
  });

  final GlassNavItem item;
  final bool selected;
  final Color wash;
  final Color accent;
  final Color muted;
  final double radius;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(radius),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOutCubic,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected
                ? wash.withValues(alpha: context.isDark ? 0.28 : 0.14)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(radius),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (item.customIcon != null)
                SizedBox(
                  height: 20,
                  width: 20,
                  child: selected
                      ? (item.customSelectedIcon ?? item.customIcon!)
                      : item.customIcon!,
                )
              else
                Icon(
                  selected ? item.selectedIcon! : item.icon!,
                  size: 20,
                  color: selected ? accent : muted,
                ),
              const SizedBox(height: AppGlass.navIconLabelGap),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  height: 1.0,
                  color: selected ? accent : muted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Circular chrome control sized to match the floating search circle ([AppGlass.actionSize]).
///
/// Use for Add / compose / take-attendance above the glass nav - never a default
/// Material FAB (56), which sits too low and covers the nav.
class GlassActionButton extends StatelessWidget {
  const GlassActionButton({
    super.key,
    required this.onPressed,
    required this.icon,
    this.tooltip,
    this.filled = true,
  });

  final VoidCallback onPressed;
  final IconData icon;
  final String? tooltip;
  /// Primary fill (Add / compose). When false, frosted glass like search.
  final bool filled;

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    final ink = context.ink;
    final onFill = onBrandFill(primary);
    final child = filled
        ? Material(
            color: primary,
            shape: const CircleBorder(),
            elevation: 3,
            shadowColor: Colors.black.withValues(alpha: 0.25),
            child: InkWell(
              onTap: onPressed,
              customBorder: const CircleBorder(),
              child: SizedBox(
                width: AppGlass.actionSize,
                height: AppGlass.actionSize,
                child: Icon(icon, size: 22, color: onFill),
              ),
            ),
          )
        : Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: onPressed,
              customBorder: const CircleBorder(),
              child: GlassSurface(
                borderRadius: BorderRadius.circular(AppGlass.actionSize / 2),
                padding: EdgeInsets.zero,
                child: SizedBox(
                  width: AppGlass.actionSize,
                  height: AppGlass.actionSize,
                  child: Icon(icon, size: 22, color: ink),
                ),
              ),
            ),
          );

    if (tooltip == null) return child;
    return Tooltip(message: tooltip!, child: child);
  }
}

/// Approximate reserved height so list content clears floating chrome.
double floatingHeaderClearance(BuildContext context) {
  return MediaQuery.paddingOf(context).top + 60;
}

/// Home-indicator / gesture inset - [viewPadding] stays correct in nested routes.
double floatingSafeBottom(BuildContext context) {
  final bottom = MediaQuery.viewPaddingOf(context).bottom;
  return bottom > 0 ? bottom : AppGlass.inset;
}

/// Space from screen bottom to the top of the floating nav capsule.
double floatingNavClearance(BuildContext context) {
  return AppGlass.navHeight + floatingSafeBottom(context) + AppGlass.fabAboveNav;
}

/// Vertical slot when compose FAB stacks above the search circle.
const double kFloatingActionSlot = AppGlass.actionSize + AppGlass.fabStackGap;

/// Bottom inset so FABs sit above the floating glass nav.
EdgeInsets floatingFabInset(
  BuildContext context, {
  bool aboveSearch = false,
  bool glassNav = true,
}) {
  final useNav = effectiveGlassNav(context, glassNav);
  final base = useNav
      ? floatingNavClearance(context) + AppGlass.fabStackGap
      : floatingSafeBottom(context) + AppGlass.fabStackGap;
  final extra = aboveSearch ? kFloatingActionSlot : 0.0;
  return EdgeInsets.only(
    bottom: base + extra,
    right: AppGlass.inset,
  );
}

/// True when the floating shell nav is visible (tabs or pushed shell pages).
bool effectiveGlassNav(BuildContext context, bool glassNav) =>
    glassNav || ShellNavScope.maybeOf(context) != null;

/// List padding so rows clear glass nav (+ search circle above nav when present).
EdgeInsets floatingListPadding(
  BuildContext context, {
  bool glassNav = true,
  bool hasSearchFab = true,
  bool hasActionFab = false,
}) {
  final useNav = effectiveGlassNav(context, glassNav);
  var bottom = useNav
      ? floatingNavClearance(context) + AppGlass.fabStackGap
      : floatingSafeBottom(context) + AppGlass.actionSize + 12;
  if (useNav && hasSearchFab) bottom += kFloatingActionSlot;
  if (hasActionFab) bottom += kFloatingActionSlot;
  return EdgeInsets.only(bottom: bottom);
}
