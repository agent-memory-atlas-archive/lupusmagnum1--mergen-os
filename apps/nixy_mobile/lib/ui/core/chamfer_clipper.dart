import 'package:flutter/material.dart';

/// CyberChamferClipper clips rectangular widgets with futuristic 45-degree corner chamfers.
class CyberChamferClipper extends CustomClipper<Path> {
  final double cutSize;
  final bool cutTopLeft;
  final bool cutTopRight;
  final bool cutBottomRight;
  final bool cutBottomLeft;

  const CyberChamferClipper({
    this.cutSize = 10.0,
    this.cutTopLeft = true,
    this.cutTopRight = true,
    this.cutBottomRight = true,
    this.cutBottomLeft = true,
  });

  @override
  Path getClip(Size size) {
    final path = Path();
    final w = size.width;
    final h = size.height;
    final c = cutSize;

    // Start at top edge after top-left cut
    path.moveTo(cutTopLeft ? c : 0.0, 0.0);

    // Top-right corner
    if (cutTopRight) {
      path.lineTo(w - c, 0.0);
      path.lineTo(w, c);
    } else {
      path.lineTo(w, 0.0);
    }

    // Bottom-right corner
    if (cutBottomRight) {
      path.lineTo(w, h - c);
      path.lineTo(w - c, h);
    } else {
      path.lineTo(w, h);
    }

    // Bottom-left corner
    if (cutBottomLeft) {
      path.lineTo(c, h);
      path.lineTo(0.0, h - c);
    } else {
      path.lineTo(0.0, h);
    }

    // Close to top-left corner
    if (cutTopLeft) {
      path.lineTo(0.0, c);
    }
    path.close();

    return path;
  }

  @override
  bool shouldReclip(covariant CyberChamferClipper oldClipper) {
    return oldClipper.cutSize != cutSize ||
        oldClipper.cutTopLeft != cutTopLeft ||
        oldClipper.cutTopRight != cutTopRight ||
        oldClipper.cutBottomRight != cutBottomRight ||
        oldClipper.cutBottomLeft != cutBottomLeft;
  }
}

/// Custom painter to draw high-tech cyber borders around chamfered paths.
class CyberChamferBorderPainter extends CustomPainter {
  final Color borderColor;
  final double strokeWidth;
  final double cutSize;
  final bool hasGlow;
  final Color? glowColor;

  CyberChamferBorderPainter({
    required this.borderColor,
    this.strokeWidth = 1.2,
    this.cutSize = 10.0,
    this.hasGlow = false,
    this.glowColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final clipper = CyberChamferClipper(cutSize: cutSize);
    final path = clipper.getClip(size);

    if (hasGlow) {
      final glowPaint = Paint()
        ..color = (glowColor ?? borderColor).withOpacity(0.35)
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth * 2.5
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4.0);
      canvas.drawPath(path, glowPaint);
    }

    final borderPaint = Paint()
      ..color = borderColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;

    canvas.drawPath(path, borderPaint);
  }

  @override
  bool shouldRepaint(covariant CyberChamferBorderPainter oldDelegate) {
    return oldDelegate.borderColor != borderColor ||
        oldDelegate.strokeWidth != strokeWidth ||
        oldDelegate.cutSize != cutSize ||
        oldDelegate.hasGlow != hasGlow;
  }
}
