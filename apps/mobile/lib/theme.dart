import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'brand_contrast.dart';
import 'locale_branding.dart';

export 'brand_contrast.dart';

/// Mirrors chevrons / forward arrows in RTL layouts.
class DirectionalIcon extends StatelessWidget {
  const DirectionalIcon(
    this.icon, {
    super.key,
    this.size,
    this.color,
  });

  final IconData icon;
  final double? size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final child = Icon(icon, size: size, color: color);
    // Material nav icons already set matchTextDirection - don't double-flip.
    if (icon.matchTextDirection) return child;
    if (Directionality.of(context) != TextDirection.rtl) return child;
    return Transform.flip(flipX: true, child: child);
  }
}

/// Cool neutral school palette.
/// [ocean]/[coral] are fallback brand defaults only - prefer
/// [brandingController.primary]/[brandingController.secondary] for chrome.
class AppColors {
  static const ocean = Color(0xFFCCEABC);
  static const oceanDeep = Color(0xFF5F8F45);
  /// Cool gray scaffold (page).
  static const sand = Color(0xFFF3F5F7);
  static const cream = Color(0xFFFFFFFF);
  static const coral = Color(0xFFFDCC9D);
  /// Destructive / error text (not brand secondary).
  static const danger = Color(0xFFC0352B);
  static const leaf = Color(0xFF3D8B6E);
  static const sky = Color(0xFFE6ECF0);
  static const ink = Color(0xFF152028);
  static const muted = Color(0xFF5A6A72);
  static const card = Color(0xFFFFFFFF);
  static const line = Color(0xFFDDE2E6);
  static const sun = Color(0xFFC47A2C);
  static const dusk = Color(0xFF5B6EA8);

  // Dark surfaces - cool charcoal
  static const darkSand = Color(0xFF0F1417);
  static const darkCream = Color(0xFF151A1E);
  static const darkCard = Color(0xFF1A2126);
  static const darkInk = Color(0xFFE8EEF1);
  static const darkMuted = Color(0xFF9AADB8);
  static const darkLine = Color(0xFF2A3238);
  static const darkSky = Color(0xFF243038);
  static const darkOceanDeep = Color(0xFF062E38);

  /// Fixed subject hash palette (not live school branding).
  static const subjectColors = [
    ocean,
    leaf,
    coral,
    dusk,
    sun,
  ];

  static Color forSubject(String subject) {
    final i = subject.hashCode.abs() % subjectColors.length;
    return subjectColors[i];
  }
}

/// Readable spacing scale - denser in lists, calmer in chrome.
class AppSpace {
  static const double xs = 2;
  static const double sm = 4;
  static const double md = 8;
  static const double page = 16;
  static const double section = 20;
  static const double lg = 28;
  static const double accentBar = 3;
  static const double rowV = 12;
  static const double radius = 10;
  /// Home dashboard cards (reference-style charcoal modules).
  static const double homeCardRadius = 20;
}

/// Theme-aware ink / muted / surfaces (prefer over hardcoded AppColors.ink).
extension AppThemeColors on BuildContext {
  ColorScheme get scheme => Theme.of(this).colorScheme;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
  Color get ink => scheme.onSurface;
  Color get mutedInk => scheme.onSurfaceVariant;
  Color get cardBg =>
      Theme.of(this).cardTheme.color ?? scheme.surfaceContainerHighest;
  Color get lineColor => scheme.outlineVariant;
  Color get pageBg => Theme.of(this).scaffoldBackgroundColor;
  /// Brand color safe for icons/labels on light surfaces (admin --brand-fg).
  Color get brandAccent => brandFg(scheme.primary);
  /// Label/icon on a primary-filled control (admin --btn-fg).
  Color get onPrimaryFill => scheme.onPrimary;
}

const _themeKey = 'eschool_theme';
const _fontScaleKey = 'eschool_font_scale';
/// Legacy key - migrated once into [_fontScaleKey].
const _fontScaleLegacyKey = 'eschool_font_size';

class ThemeController extends ChangeNotifier {
  ThemeMode _mode = ThemeMode.system;
  ThemeMode get mode => _mode;

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final v = prefs.getString(_themeKey) ?? 'system';
    _mode = switch (v) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
    notifyListeners();
  }

  Future<void> setMode(ThemeMode mode) async {
    _mode = mode;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _themeKey,
      switch (mode) {
        ThemeMode.light => 'light',
        ThemeMode.dark => 'dark',
        ThemeMode.system => 'system',
      },
    );
    notifyListeners();
  }

  Future<void> cycle() async {
    final next = switch (_mode) {
      ThemeMode.system => ThemeMode.light,
      ThemeMode.light => ThemeMode.dark,
      ThemeMode.dark => ThemeMode.system,
    };
    await setMode(next);
  }
}

/// App-wide text size preference (applied via [TextScaler] on MaterialApp).
enum AppFontSize {
  small,
  medium,
  large,
  veryLarge;

  /// Multipliers on the dialed-down base theme (Medium = 1.0).
  double get scale => switch (this) {
        AppFontSize.small => 0.88,
        AppFontSize.medium => 1.0,
        AppFontSize.large => 1.15,
        AppFontSize.veryLarge => 1.35,
      };

  static AppFontSize fromPrefs(String? value) => switch (value) {
        'small' => AppFontSize.small,
        'large' => AppFontSize.large,
        'veryLarge' => AppFontSize.veryLarge,
        _ => AppFontSize.medium,
      };
}

class FontSizeController extends ChangeNotifier {
  AppFontSize _size = AppFontSize.medium;
  AppFontSize get size => _size;
  double get scale => _size.scale;

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_fontScaleKey) ??
        prefs.getString(_fontScaleLegacyKey);
    _size = AppFontSize.fromPrefs(raw);
    notifyListeners();
  }

  Future<void> setSize(AppFontSize size) async {
    _size = size;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_fontScaleKey, size.name);
    await prefs.remove(_fontScaleLegacyKey);
    notifyListeners();
  }
}

final themeController = ThemeController();
final fontSizeController = FontSizeController();

ThemeData buildAppTheme({
  Color primary = AppColors.ocean,
  Color secondary = AppColors.coral,
}) {
  final fg = brandFg(primary);
  final onFill = onBrandFill(primary);
  final base = ColorScheme.fromSeed(
    seedColor: primary,
    brightness: Brightness.light,
    primary: primary,
    secondary: secondary,
    surface: AppColors.cream,
  ).copyWith(
    onPrimary: onFill,
    onSecondary: onBrandFill(secondary),
    // Tonal fills stay light; labels use deepened brand (admin --brand-fg).
    onPrimaryContainer: fg,
    onSecondaryContainer: brandFg(secondary),
    onSurface: AppColors.ink,
    onSurfaceVariant: AppColors.muted,
    outlineVariant: AppColors.line,
    surfaceContainerHighest: AppColors.card,
  );

  return _finishTheme(
    brightness: Brightness.light,
    scheme: base,
    primary: primary,
    accentFg: fg,
    onFill: onFill,
    scaffold: AppColors.sand,
    card: AppColors.card,
    line: AppColors.line,
    ink: AppColors.ink,
    muted: AppColors.muted,
    navBg: AppColors.cream,
    navIndicator: primary.withValues(alpha: 0.14),
    inputFill: Colors.white,
  );
}

ThemeData buildAppDarkTheme({
  Color primary = AppColors.ocean,
  Color secondary = AppColors.coral,
}) {
  // Lift school primary slightly so accents stay visible on dark surfaces.
  final darkPrimary = Color.lerp(primary, Colors.white, 0.18) ?? primary;
  final darkSecondary = Color.lerp(secondary, Colors.white, 0.12) ?? secondary;
  final fg = brandFg(darkPrimary);
  final onFill = onBrandFill(darkPrimary);
  final base = ColorScheme.fromSeed(
    seedColor: primary,
    brightness: Brightness.dark,
    primary: darkPrimary,
    secondary: darkSecondary,
    surface: AppColors.darkCard,
  ).copyWith(
    onSurface: AppColors.darkInk,
    onSurfaceVariant: AppColors.darkMuted,
    outlineVariant: AppColors.darkLine,
    surfaceContainerHighest: AppColors.darkCard,
    onPrimary: onFill,
    onSecondary: onBrandFill(darkSecondary),
    onPrimaryContainer: fg,
    onSecondaryContainer: brandFg(darkSecondary),
  );

  return _finishTheme(
    brightness: Brightness.dark,
    scheme: base,
    primary: darkPrimary,
    accentFg: fg,
    onFill: onFill,
    scaffold: AppColors.darkSand,
    card: AppColors.darkCard,
    line: AppColors.darkLine,
    ink: AppColors.darkInk,
    muted: AppColors.darkMuted,
    navBg: AppColors.darkCream,
    navIndicator: darkPrimary.withValues(alpha: 0.22),
    inputFill: AppColors.darkCream,
  );
}

ThemeData _finishTheme({
  required Brightness brightness,
  required ColorScheme scheme,
  required Color primary,
  required Color accentFg,
  required Color onFill,
  required Color scaffold,
  required Color card,
  required Color line,
  required Color ink,
  required Color muted,
  required Color navBg,
  required Color navIndicator,
  required Color inputFill,
}) {
  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: scaffold,
    textTheme: TextTheme(
      headlineMedium: TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        color: ink,
        letterSpacing: -0.3,
      ),
      titleLarge: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        color: ink,
      ),
      titleMedium: TextStyle(
        fontSize: 14.5,
        fontWeight: FontWeight.w600,
        color: ink,
      ),
      bodyLarge: TextStyle(fontSize: 14, height: 1.4, color: ink),
      bodyMedium: TextStyle(fontSize: 12.5, height: 1.35, color: muted),
      labelLarge: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: ink),
      labelMedium: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: muted),
      labelSmall: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w600,
        color: muted,
        letterSpacing: 0,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: scaffold,
      foregroundColor: ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        color: ink,
      ),
      iconTheme: IconThemeData(color: ink),
    ),
    cardTheme: CardThemeData(
      color: card,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppSpace.radius),
        side: BorderSide(color: line),
      ),
      margin: EdgeInsets.zero,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStatePropertyAll(primary),
        foregroundColor: WidgetStatePropertyAll(onFill),
        iconColor: WidgetStatePropertyAll(onFill),
        minimumSize: const WidgetStatePropertyAll(Size.fromHeight(48)),
        shape: WidgetStatePropertyAll(
          RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppSpace.radius),
          ),
        ),
        textStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStatePropertyAll(primary),
        foregroundColor: WidgetStatePropertyAll(onFill),
        iconColor: WidgetStatePropertyAll(onFill),
        minimumSize: const WidgetStatePropertyAll(Size.fromHeight(48)),
        shape: WidgetStatePropertyAll(
          RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppSpace.radius),
          ),
        ),
        textStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: primary,
      foregroundColor: onFill,
      shape: const CircleBorder(),
      elevation: 3,
      highlightElevation: 4,
      // Match floating search circle ([AppGlass.actionSize]); avoid default 56.
      sizeConstraints: const BoxConstraints.tightFor(width: 48, height: 48),
      iconSize: 22,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: navBg,
      indicatorColor: navIndicator,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w600,
          color: selected ? accentFg : muted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return IconThemeData(color: accentFg, size: 24);
        }
        return IconThemeData(color: muted, size: 22);
      }),
      height: 64,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: inputFill,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppSpace.radius),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppSpace.radius),
        borderSide: BorderSide(color: line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppSpace.radius),
        borderSide: BorderSide(color: primary, width: 2),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      labelStyle: TextStyle(color: muted),
      hintStyle: TextStyle(color: muted),
      isDense: true,
    ),
    dividerColor: line,
    dividerTheme: DividerThemeData(color: line, thickness: 1, space: 1),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppSpace.radius),
      ),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: card,
      textStyle: TextStyle(color: ink),
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) return primary;
        return null;
      }),
      checkColor: WidgetStatePropertyAll(onFill),
      visualDensity: VisualDensity.compact,
      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) return onFill;
        return null;
      }),
      trackColor: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) return primary;
        return null;
      }),
    ),
    listTileTheme: ListTileThemeData(
      dense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
      minLeadingWidth: 28,
      iconColor: muted,
      textColor: ink,
    ),
  );
}

/// Soft rounded icon badge - rare feature callouts only (default 28).
class ColorIcon extends StatelessWidget {
  const ColorIcon(
    this.icon, {
    super.key,
    this.color,
    this.size = 28,
  });

  final IconData icon;
  /// Defaults to the school's live brand primary from [ThemeData].
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = color ?? brandFg(Theme.of(context).colorScheme.primary);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.withValues(alpha: context.isDark ? 0.22 : 0.14),
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      child: Icon(icon, color: c, size: size * 0.5),
    );
  }
}

/// Rare elevated module (filters, forms). Not for list rows.
class SoftCard extends StatelessWidget {
  const SoftCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(12),
    this.color,
    this.accent,
    this.bordered = true,
    this.radius,
    /// Stretch to fill parent (Home half-height cards).
    this.fill = false,
  });

  final Widget child;
  final EdgeInsets padding;
  final Color? color;
  final Color? accent;
  final bool bordered;
  final double? radius;
  final bool fill;

  @override
  Widget build(BuildContext context) {
    final bg = color ?? context.cardBg;
    final r = BorderRadius.circular(radius ?? AppSpace.radius);
    final padded = Padding(padding: padding, child: child);
    // IntrinsicHeight under-measures TextField helper/error text (~8px overflow).
    // Only use it when an accent bar must stretch to the card height.
    final Widget body;
    if (accent != null) {
      final row = Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(width: AppSpace.accentBar, color: accent),
          Expanded(child: padded),
        ],
      );
      body = fill ? row : IntrinsicHeight(child: row);
    } else {
      body = padded;
    }
    return Material(
      color: bg,
      shape: RoundedRectangleBorder(
        borderRadius: r,
        side: bordered
            ? BorderSide(color: context.lineColor)
            : BorderSide.none,
      ),
      clipBehavior: Clip.antiAlias,
      child: body,
    );
  }
}

/// Default dense list row: optional subject bar + content + hairline divider.
class DenseListRow extends StatelessWidget {
  const DenseListRow({
    super.key,
    required this.child,
    this.accent,
    this.onTap,
    this.showDivider = true,
    this.padding = const EdgeInsets.symmetric(
      horizontal: AppSpace.page,
      vertical: AppSpace.rowV,
    ),
  });

  final Widget child;
  final Color? accent;
  final VoidCallback? onTap;
  final bool showDivider;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final row = Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (accent != null)
                Container(width: AppSpace.accentBar, color: accent),
              Expanded(child: Padding(padding: padding, child: child)),
            ],
          ),
        ),
      ),
    );
    if (!showDivider) return row;
    final bar = accent != null ? AppSpace.accentBar : 0.0;
    final rtl = Directionality.of(context) == TextDirection.rtl;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        row,
        Divider(
          height: 1,
          indent: rtl ? 0 : bar,
          endIndent: rtl ? bar : 0,
        ),
      ],
    );
  }
}

/// Plain section label (no big ColorIcon).
class SectionHeader extends StatelessWidget {
  const SectionHeader(
    this.title, {
    super.key,
    this.subtitle,
    this.icon,
    this.accent,
    this.count,
    this.onViewAll,
    this.viewAllLabel,
  });
  final String title;
  final String? subtitle;
  final IconData? icon;
  final Color? accent;
  final int? count;
  final VoidCallback? onViewAll;
  final String? viewAllLabel;

  @override
  Widget build(BuildContext context) {
    final muted = context.mutedInk;
    final primary = Theme.of(context).colorScheme.primary;
    final label = count != null ? '$title · $count' : title;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.md, top: AppSpace.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon != null) ...[
                Icon(icon, size: 18, color: muted),
                const SizedBox(width: AppSpace.sm),
              ],
              Expanded(
                child: Text(
                  label,
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0,
                        color: muted,
                      ),
                ),
              ),
              if (onViewAll != null)
                InkWell(
                  onTap: onViewAll,
                  borderRadius: BorderRadius.circular(8),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 4,
                      vertical: 2,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          viewAllLabel ?? 'View all',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: brandFg(primary),
                          ),
                        ),
                        DirectionalIcon(
                          Icons.arrow_forward_ios_rounded,
                          size: 12,
                          color: brandFg(primary),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(subtitle!, style: Theme.of(context).textTheme.bodyMedium),
          ],
        ],
      ),
    );
  }
}

/// Quiet empty state - no SoftCard / accent bar.
class EmptyHint extends StatelessWidget {
  const EmptyHint(
    this.text, {
    super.key,
    this.icon = Icons.inbox_outlined,
    this.color,
    this.compact = false,
  });
  final String text;
  final IconData icon;
  final Color? color;
  /// Tighter padding/icon for empties inside [HomeSectionCard].
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final muted = color ?? context.mutedInk;
    return Padding(
      padding: EdgeInsets.symmetric(
        vertical: compact ? AppSpace.md : AppSpace.lg,
        horizontal: AppSpace.section,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            icon,
            size: compact ? 22 : 28,
            color: muted.withValues(alpha: 0.7),
          ),
          SizedBox(height: compact ? AppSpace.sm : AppSpace.md),
          Text(
            text,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: muted,
                  fontSize: compact ? 13 : null,
                ),
          ),
        ],
      ),
    );
  }
}

/// Home dashboard block: **Title ›** + borderless rounded SoftCard (reference style).
class HomeSectionCard extends StatelessWidget {
  const HomeSectionCard({
    super.key,
    required this.title,
    required this.child,
    this.subtitle,
    this.count,
    this.onOpen,
    this.footer,
    /// Fill half the Home column; [child] should scroll inside.
    this.expand = false,
    this.titleWidget,
  });

  final String title;
  final String? subtitle;
  final int? count;
  final VoidCallback? onOpen;
  final Widget child;
  /// Optional content below the card (e.g. page dots). Prefer inside [child] when [expand].
  final Widget? footer;
  final bool expand;
  /// When set, replaces the default title text (e.g. AnimatedSwitcher).
  final Widget? titleWidget;

  @override
  Widget build(BuildContext context) {
    final ink = context.ink;
    final muted = context.mutedInk;
    final label = count != null ? '$title · $count' : title;

    final header = Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onOpen,
        borderRadius: BorderRadius.circular(AppSpace.homeCardRadius),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.xs,
            AppSpace.sm,
            AppSpace.xs,
            AppSpace.md,
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: titleWidget ??
                              Text(
                                label,
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: ink,
                                  height: 1.15,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                        ),
                        if (onOpen != null) ...[
                          const SizedBox(width: 2),
                          DirectionalIcon(
                            Icons.chevron_right_rounded,
                            size: 18,
                            color: muted,
                          ),
                        ],
                      ],
                    ),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle!,
                        style: Theme.of(context)
                            .textTheme
                            .bodyMedium
                            ?.copyWith(color: muted, fontSize: 12),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );

    final card = SoftCard(
      padding: EdgeInsets.zero,
      bordered: false,
      radius: AppSpace.homeCardRadius,
      fill: expand,
      child: child,
    );

    final column = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        header,
        if (expand) Expanded(child: card) else card,
        if (footer != null) footer!,
      ],
    );

    if (expand) return column;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.section),
      child: column,
    );
  }
}

/// Transparent in-flow header - logo / school / user / actions on the page backdrop.
class SchoolHomeHeader extends StatelessWidget {
  const SchoolHomeHeader({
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
      padding: EdgeInsetsDirectional.fromSTEB(
        AppSpace.page,
        topInset + AppSpace.md,
        AppSpace.sm,
        AppSpace.md,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          if (brandingController.logoUrl != null)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: AppSpace.md),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.network(
                  brandingController.logoUrl!,
                  height: 36,
                  width: 36,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => _LogoFallback(ink: muted),
                ),
              ),
            )
          else
            Padding(
              padding: const EdgeInsetsDirectional.only(end: AppSpace.md),
              child: _LogoFallback(ink: muted),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  school,
                  style: TextStyle(
                    color: ink,
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.2,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 1),
                Text(
                  greeting,
                  style: TextStyle(
                    color: muted,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: TextStyle(color: muted, fontSize: 12),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
              ],
            ),
          ),
          ...actions.map((a) {
            if (a is IconButton) {
              return IconTheme(
                data: IconThemeData(color: ink, size: 24),
                child: a,
              );
            }
            return a;
          }),
        ],
      ),
    );
  }
}

class _LogoFallback extends StatelessWidget {
  const _LogoFallback({required this.ink});
  final Color ink;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 36,
      width: 36,
      decoration: BoxDecoration(
        color: context.lineColor.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(Icons.school_rounded, color: ink, size: 20),
    );
  }
}

/// Monochrome nav destinations; selected color comes from NavigationBarTheme.
NavigationDestination navDest({
  required IconData icon,
  required IconData selectedIcon,
  required String label,
}) {
  return NavigationDestination(
    icon: Icon(icon),
    selectedIcon: Icon(selectedIcon),
    label: label,
  );
}

/// @Deprecated - use [navDest]; kept for any lingering call sites.
NavigationDestination colorfulDest({
  required IconData icon,
  required IconData selectedIcon,
  required String label,
  required Color color,
}) {
  return navDest(icon: icon, selectedIcon: selectedIcon, label: label);
}

/// Initials avatar for people lists (messages).
class InitialsAvatar extends StatelessWidget {
  const InitialsAvatar({
    super.key,
    required this.name,
    this.size = 36,
    this.color,
  });

  final String name;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+'));
    String firstChar(String s) =>
        s.isEmpty ? '' : String.fromCharCode(s.runes.first);
    final initials = parts.isEmpty
        ? '?'
        : parts.length == 1
            ? firstChar(parts.first).toUpperCase()
            : '${firstChar(parts.first)}${firstChar(parts.last)}'.toUpperCase();
    final bg = color ?? brandingController.primary;
    final fg = brandFg(bg);
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bg.withValues(alpha: context.isDark ? 0.28 : 0.16),
        shape: BoxShape.circle,
      ),
      child: Text(
        initials,
        style: TextStyle(
          fontSize: size * 0.36,
          fontWeight: FontWeight.w700,
          color: fg,
        ),
      ),
    );
  }
}
