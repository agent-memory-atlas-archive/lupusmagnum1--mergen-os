import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../core/theme.dart';

enum NixyMood {
  idle,
  listen,
  work,
  happy,
  alert,
}

class CyberParticle {
  double x;
  double y;
  double speed;
  double radius;
  double opacity;

  CyberParticle({
    required this.x,
    required this.y,
    required this.speed,
    required this.radius,
    required this.opacity,
  });
}

class NixyCanvasPainter extends CustomPainter {
  final NixyMood mood;
  final double animationTime; // in seconds
  final Offset lookDirection; // normalized (-1.0 to 1.0)
  final List<CyberParticle>? particles;

  NixyCanvasPainter({
    required this.mood,
    required this.animationTime,
    this.lookDirection = Offset.zero,
    this.particles,
  });

  // Base canvas coordinate reference from MERGEN companion (112 x 92)
  static const double baseWidth = 112.0;
  static const double baseHeight = 92.0;

  Color get _eyeColor {
    switch (mood) {
      case NixyMood.idle:
        return CyberpunkColors.nixyEye;
      case NixyMood.listen:
        return CyberpunkColors.cyberEmerald;
      case NixyMood.work:
        return CyberpunkColors.cyberAmber;
      case NixyMood.happy:
        return CyberpunkColors.cyberEmerald;
      case NixyMood.alert:
        return CyberpunkColors.nixyAlertRed;
    }
  }

  double _wave(double t, double period) {
    return (1.0 - math.cos(2 * math.pi * t / period)) / 2.0;
  }

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Draw Ambient Particles
    _paintParticles(canvas, size);

    // 2. Scale & Center Nixy vector frame
    final scale = math.min(size.width / baseWidth, size.height / baseHeight) * 0.85;
    final offsetX = (size.width - (baseWidth * scale)) / 2.0;
    final offsetY = (size.height - (baseHeight * scale)) / 2.0;

    canvas.save();
    canvas.translate(offsetX, offsetY);
    canvas.scale(scale);

    _paintNixyMascot(canvas);

    canvas.restore();
  }

  void _paintParticles(Canvas canvas, Size size) {
    if (particles == null) return;
    final pPaint = Paint()..style = PaintingStyle.fill;

    for (final p in particles!) {
      pPaint.color = CyberpunkColors.nixyEye.withOpacity(p.opacity);
      canvas.drawCircle(Offset(p.x * size.width, p.y * size.height), p.radius, pPaint);
    }
  }

  void _paintNixyMascot(Canvas canvas) {
    final t = animationTime;
    final eyeColor = _eyeColor;

    // Body breathing wave
    final breath = _wave(t, 3.4);
    double wholeTy = 0.0;
    if (mood == NixyMood.happy) {
      final p = (t % 0.9) / 0.9;
      wholeTy = p < 0.55
          ? -8.0 * math.sin(math.pi * p / 0.55)
          : -3.0 * math.sin(math.pi * (p - 0.55) / 0.45);
    }

    // Head tilt & orientation
    double headRot = 0.0;
    double headTy = 0.0;
    final lx = lookDirection.dx.clamp(-1.0, 1.0);
    final ly = lookDirection.dy.clamp(-1.0, 1.0);

    switch (mood) {
      case NixyMood.idle:
        headRot = lx * 3.5;
        headTy = ly * 1.5;
        break;
      case NixyMood.listen:
        headRot = -14.0;
        break;
      case NixyMood.alert:
        headTy = -3.0;
        break;
      case NixyMood.work:
        final w = _wave(t, 0.9);
        headRot = 4.0 * w;
        headTy = 2.0 * w;
        break;
      case NixyMood.happy:
        break;
    }

    // Tail oscillation
    double tailRot = -16.0;
    if (mood == NixyMood.happy) {
      tailRot = -28.0 + 58.0 * _wave(t, 0.28);
    } else if (mood == NixyMood.alert) {
      final k = (t / 0.45).clamp(0.0, 1.0);
      tailRot = -30.0 * k + (k >= 1.0 ? 6.0 * _wave(t, 0.18) : 0.0);
    } else if (mood == NixyMood.work) {
      tailRot = -16.0 + 34.0 * _wave(t, 2.4);
    } else if (mood == NixyMood.listen) {
      tailRot = -16.0 + 34.0 * _wave(t, 1.1);
    } else {
      tailRot = -16.0 + 34.0 * _wave(t, 1.6);
    }

    // Tail transformation & render
    canvas.save();
    canvas.translate(54, 78 + wholeTy);
    canvas.scale(1.0 + 0.015 * breath, 1.0 - 0.015 * breath);
    canvas.translate(-54, -78);

    // Draw Tail
    canvas.save();
    canvas.translate(90, 60);
    canvas.rotate(tailRot * math.pi / 180.0);
    canvas.translate(-90, -60);

    final tailPath = Path()
      ..moveTo(88, 62)
      ..cubicTo(96, 60, 101, 54, 99, 46)
      ..cubicTo(98, 51, 94, 54, 89, 55)
      ..close();

    final tailFill = Paint()
      ..color = CyberpunkColors.nixyFace
      ..style = PaintingStyle.fill;
    final tailStroke = Paint()
      ..color = CyberpunkColors.nixyEdge
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0;

    canvas.drawPath(tailPath, tailFill);
    canvas.drawPath(tailPath, tailStroke);
    canvas.restore();

    // Head & Face transformation
    canvas.save();
    canvas.translate(54, 76);
    canvas.rotate(headRot * math.pi / 180.0);
    canvas.translate(0, headTy);
    canvas.translate(-54, -76);

    // Glow around face rim
    final faceGlowPaint = Paint()
      ..color = eyeColor.withOpacity(0.25)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4.0
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.0);

    final faceRect = RRect.fromRectAndRadius(
      const Rect.fromLTWH(14, 26, 80, 50),
      const Radius.circular(24),
    );

    canvas.drawRRect(faceRect, faceGlowPaint);

    final faceFill = Paint()
      ..color = CyberpunkColors.nixyFace
      ..style = PaintingStyle.fill;
    final faceStroke = Paint()
      ..color = (mood == NixyMood.alert ? CyberpunkColors.nixyAlertRed : CyberpunkColors.nixyEdge)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0;

    canvas.drawRRect(faceRect, faceFill);
    canvas.drawRRect(faceRect, faceStroke);

    // Face metallic shine line
    final shinePath = Path()
      ..moveTo(28, 34)
      ..quadraticBezierTo(36, 30, 46, 30);
    final shinePaint = Paint()
      ..color = const Color(0xFF3A3F47)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0;
    canvas.drawPath(shinePath, shinePaint);

    // Eyes
    if (mood == NixyMood.happy) {
      // Inverted happy arch eyes ^ ^
      final eyePaint = Paint()
        ..color = eyeColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.8
        ..strokeCap = StrokeCap.round;

      for (final x in [37.0, 61.0]) {
        final eyePath = Path()
          ..moveTo(x, 52)
          ..quadraticBezierTo(x + 5, 44, x + 10, 52);
        canvas.drawPath(eyePath, eyePaint);
      }
    } else {
      // Capsule eyes with live pupil tracking
      final ph = (t % 5.5) / 5.5;
      final blink = (0.93 <= ph && ph <= 0.97) ? 0.1 : 1.0;

      final eyeOx = lx * 2.2;
      final eyeOy = ly * 1.8;
      final glintOx = lx * 3.4;
      final glintOy = ly * 2.8;

      final eyeGlow = Paint()
        ..color = eyeColor.withOpacity(0.5)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.5);

      final eyeFill = Paint()
        ..color = eyeColor
        ..style = PaintingStyle.fill;

      final glintFill = Paint()
        ..color = CyberpunkColors.nixyGlint
        ..style = PaintingStyle.fill;

      for (final cx in [42.0, 66.0]) {
        canvas.save();
        canvas.translate(cx + eyeOx, 49 + eyeOy);
        canvas.scale(1.0, blink);

        final pupilRect = Rect.fromCenter(
          center: Offset.zero,
          width: 10.8,
          height: 11.6,
        );
        canvas.drawOval(pupilRect, eyeGlow);
        canvas.drawOval(pupilRect, eyeFill);

        if (blink > 0.5) {
          final glintRect = Rect.fromCenter(
            center: Offset(2.0 + glintOx - eyeOx, -2.4 + glintOy - eyeOy),
            width: 3.2,
            height: 3.2,
          );
          canvas.drawOval(glintRect, glintFill);
        }

        canvas.restore();
      }
    }

    // Brows for Alert state
    if (mood == NixyMood.alert) {
      final browPaint = Paint()
        ..color = CyberpunkColors.nixyAlertRed
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.4
        ..strokeCap = StrokeCap.round;

      canvas.drawLine(const Offset(36, 39.5), const Offset(45, 37.5), browPaint);
      canvas.drawLine(const Offset(72, 39.5), const Offset(63, 37.5), browPaint);

      // Exclamation mark !
      final textPainter = TextPainter(
        text: const TextSpan(
          text: '!',
          style: TextStyle(
            color: CyberpunkColors.nixyAlertRed,
            fontSize: 14,
            fontWeight: FontWeight.bold,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      textPainter.paint(canvas, const Offset(93, 20));
    }

    // Mouth
    final mouthPaint = Paint()
      ..color = CyberpunkColors.nixyMark
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(50, 63), const Offset(58, 63), mouthPaint);

    // Glowing Tongue when Happy
    if (mood == NixyMood.happy) {
      final tonguePath = Path()
        ..moveTo(51.4, 64)
        ..quadraticBezierTo(54, 71, 56.6, 64)
        ..close();
      final tonguePaint = Paint()
        ..color = CyberpunkColors.nixyTongue
        ..style = PaintingStyle.fill;
      canvas.drawPath(tonguePath, tonguePaint);
    }

    canvas.restore(); // Head
    canvas.restore(); // Whole
  }

  @override
  bool shouldRepaint(covariant NixyCanvasPainter oldDelegate) {
    return oldDelegate.animationTime != animationTime ||
        oldDelegate.mood != mood ||
        oldDelegate.lookDirection != lookDirection;
  }
}
