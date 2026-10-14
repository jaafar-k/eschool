import 'dart:math' as math;

import 'package:flutter/material.dart';
import '../theme.dart';

/// Quiet classroom doodles — cool ink, mirrors admin login (phone set).
class LoginDoodles extends StatelessWidget {
  const LoginDoodles({super.key});

  @override
  Widget build(BuildContext context) {
    final doodle = Color.lerp(context.mutedInk, context.ink, 0.45)!;
    final opacity = context.isDark ? 0.22 : 0.18;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return IgnorePointer(
      child: Opacity(
        opacity: opacity,
        child: Stack(
          fit: StackFit.expand,
          children: [
            _FracPos(
              top: 0.06,
              start: 0.06,
              width: 52,
              height: 52,
              rotateDeg: reduceMotion ? 0 : -18,
              child: CustomPaint(painter: _PencilPainter(doodle)),
            ),
            _FracPos(
              top: 0.08,
              end: 0.07,
              width: 60,
              height: 47,
              rotateDeg: reduceMotion ? 0 : 8,
              child: CustomPaint(painter: _BookPainter(doodle)),
            ),
            _FracPos(
              bottom: 0.08,
              start: 0.05,
              width: 72,
              height: 25,
              rotateDeg: reduceMotion ? 0 : -12,
              child: CustomPaint(painter: _RulerPainter(doodle)),
            ),
            _FracPos(
              bottom: 0.07,
              end: 0.08,
              width: 56,
              height: 56,
              rotateDeg: reduceMotion ? 0 : 14,
              child: CustomPaint(painter: _CompassPainter(doodle)),
            ),
          ],
        ),
      ),
    );
  }
}

/// Fractional positioning (start/end honor RTL).
class _FracPos extends StatelessWidget {
  const _FracPos({
    this.top,
    this.bottom,
    this.start,
    this.end,
    required this.width,
    required this.height,
    required this.rotateDeg,
    required this.child,
  });

  final double? top;
  final double? bottom;
  final double? start;
  final double? end;
  final double width;
  final double height;
  final double rotateDeg;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Positioned.fill(
      child: CustomSingleChildLayout(
        delegate: _FracDelegate(
          top: top,
          bottom: bottom,
          start: start,
          end: end,
          width: width,
          height: height,
          textDirection: Directionality.of(context),
        ),
        child: Transform.rotate(
          angle: rotateDeg * math.pi / 180,
          child: SizedBox(width: width, height: height, child: child),
        ),
      ),
    );
  }
}

class _FracDelegate extends SingleChildLayoutDelegate {
  _FracDelegate({
    this.top,
    this.bottom,
    this.start,
    this.end,
    required this.width,
    required this.height,
    required this.textDirection,
  });

  final double? top;
  final double? bottom;
  final double? start;
  final double? end;
  final double width;
  final double height;
  final TextDirection textDirection;

  @override
  BoxConstraints getConstraintsForChild(BoxConstraints constraints) {
    return BoxConstraints.tight(Size(width, height));
  }

  @override
  Offset getPositionForChild(Size size, Size childSize) {
    var dy = 0.0;
    if (top != null) dy = size.height * top!;
    if (bottom != null) {
      dy = size.height - size.height * bottom! - childSize.height;
    }

    var dx = 0.0;
    final startPx = start != null ? size.width * start! : null;
    final endPx = end != null ? size.width * end! : null;
    if (textDirection == TextDirection.rtl) {
      if (startPx != null) {
        dx = size.width - startPx - childSize.width;
      } else if (endPx != null) {
        dx = endPx;
      }
    } else {
      if (startPx != null) {
        dx = startPx;
      } else if (endPx != null) {
        dx = size.width - endPx - childSize.width;
      }
    }
    return Offset(dx, dy);
  }

  @override
  bool shouldRelayout(covariant _FracDelegate old) =>
      top != old.top ||
      bottom != old.bottom ||
      start != old.start ||
      end != old.end ||
      width != old.width ||
      height != old.height ||
      textDirection != old.textDirection;
}

Paint _stroke(Color color, {double width = 1.6}) => Paint()
  ..color = color
  ..style = PaintingStyle.stroke
  ..strokeWidth = width
  ..strokeCap = StrokeCap.round
  ..strokeJoin = StrokeJoin.round
  ..isAntiAlias = true;

class _PencilPainter extends CustomPainter {
  _PencilPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = _stroke(color);
    canvas.scale(size.width / 64, size.height / 64);
    canvas.drawPath(
      Path()
        ..moveTo(12, 48)
        ..lineTo(40, 12)
        ..lineTo(48, 18)
        ..lineTo(20, 54)
        ..close(),
      p,
    );
    canvas.drawPath(
      Path()
        ..moveTo(40, 12)
        ..lineTo(46, 8)
        ..lineTo(52, 14)
        ..lineTo(48, 18),
      p,
    );
    canvas.drawPath(
      Path()
        ..moveTo(18, 50)
        ..lineTo(14, 58)
        ..lineTo(22, 52),
      p,
    );
    canvas.drawLine(
      const Offset(28, 26),
      const Offset(34, 32),
      _stroke(color, width: 1.4),
    );
  }

  @override
  bool shouldRepaint(covariant _PencilPainter old) => color != old.color;
}

class _BookPainter extends CustomPainter {
  _BookPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = _stroke(color);
    canvas.scale(size.width / 72, size.height / 56);
    canvas.drawPath(
      Path()
        ..moveTo(36, 10)
        ..cubicTo(28, 6, 14, 8, 8, 12)
        ..lineTo(8, 44)
        ..cubicTo(16, 40, 28, 40, 36, 44)
        ..cubicTo(44, 40, 56, 40, 64, 44)
        ..lineTo(64, 12)
        ..cubicTo(58, 8, 44, 6, 36, 10)
        ..close(),
      p,
    );
    canvas.drawLine(
      const Offset(36, 10),
      const Offset(36, 44),
      _stroke(color, width: 1.5),
    );
    final lines = _stroke(color.withValues(alpha: 0.7), width: 1.2);
    canvas.drawLine(const Offset(14, 20), const Offset(28, 20), lines);
    canvas.drawLine(const Offset(14, 28), const Offset(26, 28), lines);
    canvas.drawLine(const Offset(14, 36), const Offset(24, 36), lines);
    canvas.drawLine(const Offset(44, 20), const Offset(58, 20), lines);
    canvas.drawLine(const Offset(46, 28), const Offset(58, 28), lines);
    canvas.drawLine(const Offset(48, 36), const Offset(58, 36), lines);
  }

  @override
  bool shouldRepaint(covariant _BookPainter old) => color != old.color;
}

class _RulerPainter extends CustomPainter {
  _RulerPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = _stroke(color);
    canvas.scale(size.width / 80, size.height / 28);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(4, 6, 72, 16),
        const Radius.circular(2),
      ),
      p,
    );
    final ticks = _stroke(color, width: 1.3);
    const xs = [14.0, 24.0, 34.0, 44.0, 54.0, 64.0];
    for (var i = 0; i < xs.length; i++) {
      final tickH = i.isEven ? 14.0 : 12.0;
      canvas.drawLine(Offset(xs[i], 6), Offset(xs[i], tickH), ticks);
    }
  }

  @override
  bool shouldRepaint(covariant _RulerPainter old) => color != old.color;
}

class _CompassPainter extends CustomPainter {
  _CompassPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = _stroke(color);
    canvas.scale(size.width / 64, size.height / 64);
    canvas.drawCircle(const Offset(32, 18), 4, p);
    canvas.drawLine(const Offset(32, 22), const Offset(18, 54), p);
    canvas.drawLine(const Offset(32, 22), const Offset(46, 54), p);
    canvas.drawLine(
      const Offset(22, 48),
      const Offset(42, 48),
      _stroke(color, width: 1.4),
    );
    final arc = Path()
      ..moveTo(14, 40)
      ..arcToPoint(
        const Offset(50, 40),
        radius: const Radius.circular(22),
        clockwise: false,
      );
    final dashed = _stroke(color.withValues(alpha: 0.75), width: 1.3);
    for (final metric in arc.computeMetrics()) {
      var dist = 0.0;
      while (dist < metric.length) {
        final next = math.min(dist + 3, metric.length);
        canvas.drawPath(metric.extractPath(dist, next), dashed);
        dist = next + 4;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _CompassPainter old) => color != old.color;
}
