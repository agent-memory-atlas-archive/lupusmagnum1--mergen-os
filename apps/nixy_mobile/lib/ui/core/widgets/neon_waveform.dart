import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme.dart';

class NeonWaveform extends StatefulWidget {
  final bool isRecording;
  final double height;
  final int barCount;
  final Color? color;

  const NeonWaveform({
    super.key,
    required this.isRecording,
    this.height = 48.0,
    this.barCount = 28,
    this.color,
  });

  @override
  State<NeonWaveform> createState() => _NeonWaveformState();
}

class _NeonWaveformState extends State<NeonWaveform> with SingleTickerProviderStateMixin {
  late AnimationController _animController;

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    );
    if (widget.isRecording) {
      _animController.repeat();
    }
  }

  @override
  void didUpdateWidget(covariant NeonWaveform oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isRecording && !_animController.isAnimating) {
      _animController.repeat();
    } else if (!widget.isRecording && _animController.isAnimating) {
      _animController.stop();
      _animController.value = 0.0;
    }
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final waveColor = widget.color ?? CyberpunkColors.cyberEmerald;

    return AnimatedBuilder(
      animation: _animController,
      builder: (context, child) {
        return CustomPaint(
          size: Size(double.infinity, widget.height),
          painter: _WaveformPainter(
            animationValue: _animController.value,
            isRecording: widget.isRecording,
            barCount: widget.barCount,
            color: waveColor,
          ),
        );
      },
    );
  }
}

class _WaveformPainter extends CustomPainter {
  final double animationValue;
  final bool isRecording;
  final int barCount;
  final Color color;

  _WaveformPainter({
    required this.animationValue,
    required this.isRecording,
    required this.barCount,
    required this.color,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final width = size.width;
    final height = size.height;
    final barWidth = width / (barCount * 1.6);
    final spacing = (width - (barCount * barWidth)) / (barCount - 1);

    final glowPaint = Paint()
      ..color = color.withOpacity(0.35)
      ..style = PaintingStyle.fill
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.0);

    final barPaint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;

    for (int i = 0; i < barCount; i++) {
      double scale = 0.15;
      if (isRecording) {
        // dynamic harmonic wave
        final t = animationValue * 2 * math.pi;
        final phase = (i / barCount) * 4 * math.pi;
        final wave1 = math.sin(t + phase).abs();
        final wave2 = math.cos(t * 1.5 - phase * 0.7).abs();
        scale = 0.2 + 0.8 * (0.6 * wave1 + 0.4 * wave2);
      }

      final barH = height * scale;
      final x = i * (barWidth + spacing);
      final y = (height - barH) / 2;

      final rect = RRect.fromRectAndRadius(
        Rect.fromLTWH(x, y, barWidth, barH),
        const Radius.circular(2),
      );

      if (isRecording) {
        canvas.drawRRect(rect, glowPaint);
      }
      canvas.drawRRect(rect, barPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _WaveformPainter oldDelegate) {
    return oldDelegate.animationValue != animationValue ||
        oldDelegate.isRecording != isRecording;
  }
}
