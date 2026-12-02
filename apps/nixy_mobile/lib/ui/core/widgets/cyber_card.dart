import 'package:flutter/material.dart';
import '../chamfer_clipper.dart';
import '../theme.dart';

class CyberCard extends StatelessWidget {
  final Widget child;
  final Color? borderColor;
  final Color? backgroundColor;
  final double cutSize;
  final EdgeInsetsGeometry padding;
  final bool hasGlow;
  final VoidCallback? onTap;

  const CyberCard({
    super.key,
    required this.child,
    this.borderColor,
    this.backgroundColor,
    this.cutSize = 10.0,
    this.padding = const EdgeInsets.all(16.0),
    this.hasGlow = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final border = borderColor ?? CyberpunkColors.border;
    final bg = backgroundColor ?? CyberpunkColors.panelBg;

    Widget content = CustomPaint(
      painter: CyberChamferBorderPainter(
        borderColor: border,
        strokeWidth: 1.2,
        cutSize: cutSize,
        hasGlow: hasGlow,
        glowColor: border,
      ),
      child: ClipPath(
        clipper: CyberChamferClipper(cutSize: cutSize),
        child: Container(
          color: bg,
          padding: padding,
          child: child,
        ),
      ),
    );

    if (onTap != null) {
      content = GestureDetector(
        onTap: onTap,
        child: content,
      );
    }

    return content;
  }
}
