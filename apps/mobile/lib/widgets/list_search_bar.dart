import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import 'glass.dart';

/// Compact search field (used when expanded from [FloatingSearchLayer]).
class ListSearchBar extends StatefulWidget {
  const ListSearchBar({
    super.key,
    required this.value,
    required this.onChanged,
    this.hint,
    this.autofocus = false,
    this.onClose,
  });

  final String value;
  final ValueChanged<String> onChanged;
  final String? hint;
  final bool autofocus;
  final VoidCallback? onClose;

  @override
  State<ListSearchBar> createState() => _ListSearchBarState();
}

class _ListSearchBarState extends State<ListSearchBar> {
  late final TextEditingController _ctrl;
  late final FocusNode _focus;

  @override
  void initState() {
    super.initState();
    _ctrl = TextEditingController(text: widget.value);
    _focus = FocusNode();
    if (widget.autofocus) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _focus.requestFocus();
      });
    }
  }

  @override
  void didUpdateWidget(covariant ListSearchBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.value != _ctrl.text) {
      _ctrl.text = widget.value;
      _ctrl.selection = TextSelection.collapsed(offset: _ctrl.text.length);
    }
  }

  @override
  void dispose() {
    _ctrl.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final muted = context.mutedInk;
    return GlassSurface(
      borderRadius: BorderRadius.circular(AppGlass.pillRadius),
      padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 0),
      child: TextField(
        controller: _ctrl,
        focusNode: _focus,
        onChanged: widget.onChanged,
        textInputAction: TextInputAction.search,
        style: const TextStyle(fontSize: 15),
        decoration: InputDecoration(
          hintText: widget.hint ?? l10n.searchHint,
          isDense: true,
          filled: false,
          border: InputBorder.none,
          enabledBorder: InputBorder.none,
          focusedBorder: InputBorder.none,
          contentPadding: const EdgeInsets.symmetric(vertical: 10),
          prefixIcon: Icon(Icons.search_rounded, size: 20, color: muted),
          suffixIcon: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.value.isNotEmpty)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  icon: Icon(Icons.clear_rounded, size: 18, color: muted),
                  onPressed: () {
                    _ctrl.clear();
                    widget.onChanged('');
                  },
                ),
              if (widget.onClose != null)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  icon: Icon(Icons.close_rounded, size: 20, color: muted),
                  tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
                  onPressed: widget.onClose,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// List body + search control.
///
/// Search circle sits **above** the floating glass nav (bottom-right). Expanded
/// field floats above the chrome. Optional [actionButton] stacks above the
/// search circle.
class FloatingSearchLayer extends StatefulWidget {
  const FloatingSearchLayer({
    super.key,
    required this.value,
    required this.onChanged,
    required this.child,
    this.hint,
    this.actionButton,
    this.glassNav = true,
    /// When false, hide the search circle (inactive PageView tab).
    this.chromeActive = true,
  });

  final String value;
  final ValueChanged<String> onChanged;
  final Widget child;
  final String? hint;
  final Widget? actionButton;
  final bool glassNav;
  final bool chromeActive;

  @override
  State<FloatingSearchLayer> createState() => _FloatingSearchLayerState();
}

class _FloatingSearchLayerState extends State<FloatingSearchLayer> {
  bool _open = false;

  void _close() {
    setState(() => _open = false);
    FocusScope.of(context).unfocus();
  }

  Widget _searchCircle(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final ink = context.ink;
    final primary = Theme.of(context).colorScheme.primary;
    return Tooltip(
      message: widget.hint ?? l10n.searchHint,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: () => setState(() => _open = true),
          customBorder: const CircleBorder(),
          child: GlassSurface(
            borderRadius: BorderRadius.circular(AppGlass.actionSize / 2),
            padding: EdgeInsets.zero,
            child: SizedBox(
              width: AppGlass.actionSize,
              height: AppGlass.actionSize,
              child: Icon(
                Icons.search_rounded,
                size: 22,
                color: widget.value.isEmpty ? ink : primary,
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // Shell keeps the nav on pushed pages - always clear it when present.
    final aboveNav = effectiveGlassNav(context, widget.glassNav);
    // Search sits just above the nav; Add stacks above search in the column.
    final bottom = aboveNav
        ? floatingNavClearance(context) + AppGlass.fabStackGap
        : floatingSafeBottom(context) + AppGlass.fabStackGap;

    return Stack(
      clipBehavior: Clip.none,
      children: [
        widget.child,
        if (widget.chromeActive)
          Positioned(
            left: AppGlass.inset,
            right: AppGlass.inset,
            bottom: bottom,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                if (widget.actionButton != null && !_open) ...[
                  widget.actionButton!,
                  const SizedBox(height: AppGlass.fabStackGap),
                ],
                if (_open)
                  ListSearchBar(
                    value: widget.value,
                    onChanged: widget.onChanged,
                    hint: widget.hint,
                    autofocus: true,
                    onClose: _close,
                  )
                else
                  _searchCircle(context),
              ],
            ),
          ),
      ],
    );
  }
}

bool matchesSearch(String query, Iterable<String?> haystacks) {
  final q = query.trim().toLowerCase();
  if (q.isEmpty) return true;
  for (final h in haystacks) {
    if (h != null && h.toLowerCase().contains(q)) return true;
  }
  return false;
}
