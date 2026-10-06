import 'package:flutter/material.dart';

/// Nested content navigator under the shell chrome (header + floating nav).
///
/// Use [push] for destinations outside the main tabs so the shell can keep
/// the nav visible and highlight **More**.
class ShellNavScope extends InheritedWidget {
  const ShellNavScope({
    super.key,
    required this.navigatorKey,
    required this.push,
    required this.popToRoot,
    required super.child,
  });

  final GlobalKey<NavigatorState> navigatorKey;
  /// Push a full page (usually a [Scaffold]) above the tab host.
  final Future<T?> Function<T>(Widget page) push;
  final void Function() popToRoot;

  static ShellNavScope? maybeOf(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<ShellNavScope>();
  }

  static ShellNavScope of(BuildContext context) {
    final scope = maybeOf(context);
    assert(scope != null, 'ShellNavScope not found');
    return scope!;
  }

  @override
  bool updateShouldNotify(ShellNavScope oldWidget) =>
      navigatorKey != oldWidget.navigatorKey;
}
