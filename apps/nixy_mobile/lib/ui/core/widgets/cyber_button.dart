import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../chamfer_clipper.dart';
import '../theme.dart';

enum CyberButtonVariant {
  primary,   // Cyan
  danger,    // Crimson
  success,   // Emerald
  warning,   // Amber
  neutral,   // Muted Dark
}

class CyberButton extends StatefulWidget {
  final String text;
  final VoidCallback? onPressed;
  final CyberButtonVariant variant;
  final IconData? icon;
  final bool isLoading;
  final double cutSize;
  final EdgeInsetsGeometry padding;
  final double? width;

  const CyberButton({
    super.key,
    required this.text,
    this.onPressed,
    this.variant = CyberButtonVariant.primary,
    this.icon,
    this.isLoading = false,
    this.cutSize = 8.0,
    this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    this.width,
  });

  @override
  State<CyberButton> createState() => _CyberButtonState();
}

class _CyberButtonState extends State<CyberButton> {
  bool _isHovered = false;

  Color get _accentColor {
    switch (widget.variant) {
      case CyberButtonVariant.primary:
        return CyberpunkColors.cyberCyan;
      case CyberButtonVariant.danger:
        return CyberpunkColors.cyberCrimson;
      case CyberButtonVariant.success:
        return CyberpunkColors.cyberEmerald;
      case CyberButtonVariant.warning:
        return CyberpunkColors.cyberAmber;
      case CyberButtonVariant.neutral:
        return CyberpunkColors.textMuted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final isEnabled = widget.onPressed != null && !widget.isLoading;
    final accent = _accentColor;
    final borderColor = isEnabled ? accent : CyberpunkColors.border;
    final bgColor = isEnabled
        ? (_isHovered ? accent.withOpacity(0.25) : accent.withOpacity(0.12))
        : CyberpunkColors.surfaceDark.withOpacity(0.5);

    return SizedBox(
      width: widget.width,
      child: MouseRegion(
        onEnter: (_) => setState(() => _isHovered = true),
        onExit: (_) => setState(() => _isHovered = false),
        child: GestureDetector(
          onTap: isEnabled
              ? () {
                  HapticFeedback.lightImpact();
                  widget.onPressed?.call();
                }
              : null,
          child: CustomPaint(
            painter: CyberChamferBorderPainter(
              borderColor: borderColor,
              strokeWidth: _isHovered ? 1.8 : 1.2,
              cutSize: widget.cutSize,
              hasGlow: isEnabled && _isHovered,
              glowColor: accent,
            ),
            child: ClipPath(
              clipper: CyberChamferClipper(cutSize: widget.cutSize),
              child: Container(
                color: bgColor,
                padding: widget.padding,
                child: Row(
                  mainAxisSize: widget.width != null ? MainAxisSize.max : MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (widget.isLoading) ...[
                      SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: accent,
                        ),
                      ),
                      const SizedBox(width: 8),
                    ] else if (widget.icon != null) ...[
                      Icon(widget.icon, size: 16, color: isEnabled ? accent : CyberpunkColors.textFaint),
                      const SizedBox(width: 8),
                    ],
                    Text(
                      widget.text.toUpperCase(),
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 1.1,
                        color: isEnabled ? accent : CyberpunkColors.textFaint,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
