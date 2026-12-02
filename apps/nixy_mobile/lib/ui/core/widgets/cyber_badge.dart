import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../theme.dart';

enum CyberBadgeType {
  info,     // Cyan
  success,  // Emerald
  danger,   // Crimson
  warning,  // Amber
  neutral,  // Muted
}

class CyberBadge extends StatefulWidget {
  final String label;
  final CyberBadgeType type;
  final bool hasDot;
  final bool isPulsing;
  final IconData? icon;

  const CyberBadge({
    super.key,
    required this.label,
    this.type = CyberBadgeType.info,
    this.hasDot = true,
    this.isPulsing = false,
    this.icon,
  });

  @override
  State<CyberBadge> createState() => _CyberBadgeState();
}

class _CyberBadgeState extends State<CyberBadge> with SingleTickerProviderStateMixin {
  late AnimationController _pulseController;

  @override
  void initState() {
    super.initState();
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    );
    if (widget.isPulsing) {
      _pulseController.repeat(reverse: true);
    }
  }

  @override
  void didUpdateWidget(covariant CyberBadge oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isPulsing && !_pulseController.isAnimating) {
      _pulseController.repeat(reverse: true);
    } else if (!widget.isPulsing && _pulseController.isAnimating) {
      _pulseController.stop();
      _pulseController.value = 1.0;
    }
  }

  @override
  void dispose() {
    _pulseController.dispose();
    super.dispose();
  }

  Color get _badgeColor {
    switch (widget.type) {
      case CyberBadgeType.info:
        return CyberpunkColors.cyberCyan;
      case CyberBadgeType.success:
        return CyberpunkColors.cyberEmerald;
      case CyberBadgeType.danger:
        return CyberpunkColors.cyberCrimson;
      case CyberBadgeType.warning:
        return CyberpunkColors.cyberAmber;
      case CyberBadgeType.neutral:
        return CyberpunkColors.textMuted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = _badgeColor;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(4),
        border: Border.all(
          color: color.withOpacity(0.35),
          width: 1,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (widget.hasDot) ...[
            AnimatedBuilder(
              animation: _pulseController,
              builder: (context, child) {
                final opacity = widget.isPulsing
                    ? 0.3 + (_pulseController.value * 0.7)
                    : 1.0;
                return Container(
                  width: 6,
                  height: 6,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: color.withOpacity(opacity),
                    boxShadow: [
                      BoxShadow(
                        color: color.withOpacity(opacity * 0.6),
                        blurRadius: 4,
                        spreadRadius: 1,
                      ),
                    ],
                  ),
                );
              },
            ),
            const SizedBox(width: 6),
          ] else if (widget.icon != null) ...[
            Icon(widget.icon, size: 12, color: color),
            const SizedBox(width: 4),
          ],
          Text(
            widget.label.toUpperCase(),
            style: GoogleFonts.jetBrainsMono(
              fontSize: 10,
              fontWeight: FontWeight.bold,
              letterSpacing: 0.8,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}
