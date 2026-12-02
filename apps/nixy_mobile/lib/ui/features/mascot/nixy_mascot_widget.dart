import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'nixy_canvas.dart';

class NixyMascotWidget extends StatefulWidget {
  final NixyMood mood;
  final double size;
  final VoidCallback? onTap;

  const NixyMascotWidget({
    super.key,
    this.mood = NixyMood.idle,
    this.size = 220.0,
    this.onTap,
  });

  @override
  State<NixyMascotWidget> createState() => _NixyMascotWidgetState();
}

class _NixyMascotWidgetState extends State<NixyMascotWidget> with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  Offset _lookDirection = Offset.zero;
  Offset _targetLook = Offset.zero;
  final List<CyberParticle> _particles = [];
  final math.Random _random = math.Random();
  DateTime _startTime = DateTime.now();

  @override
  void initState() {
    super.initState();
    _startTime = DateTime.now();

    // Initialize ambient cyber particles
    for (int i = 0; i < 20; i++) {
      _particles.add(CyberParticle(
        x: _random.nextDouble(),
        y: _random.nextDouble(),
        speed: 0.002 + _random.nextDouble() * 0.004,
        radius: 0.8 + _random.nextDouble() * 1.5,
        opacity: 0.15 + _random.nextDouble() * 0.45,
      ));
    }

    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 10),
    )..addListener(_onTick);
    _controller.repeat();
  }

  void _onTick() {
    // 1. Smooth eye interpolation towards target
    _lookDirection = Offset(
      _lookDirection.dx + (_targetLook.dx - _lookDirection.dx) * 0.15,
      _lookDirection.dy + (_targetLook.dy - _lookDirection.dy) * 0.15,
    );

    // 2. Drift ambient particles upwards
    for (final p in _particles) {
      p.y -= p.speed;
      if (p.y < 0.0) {
        p.y = 1.0;
        p.x = _random.nextDouble();
      }
    }

    if (mounted) {
      setState(() {});
    }
  }

  void _handlePanUpdate(DragUpdateDetails details, Size widgetSize) {
    final localPos = details.localPosition;
    final center = Offset(widgetSize.width / 2, widgetSize.height / 2);
    final dx = ((localPos.dx - center.dx) / (widgetSize.width / 2)).clamp(-1.0, 1.0);
    final dy = ((localPos.dy - center.dy) / (widgetSize.height / 2)).clamp(-1.0, 1.0);
    _targetLook = Offset(dx, dy);
  }

  void _handlePanEnd() {
    // Ease back towards center
    _targetLook = Offset.zero;
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final elapsedSec = DateTime.now().difference(_startTime).inMilliseconds / 1000.0;
    final widgetSize = Size(widget.size, widget.size * (NixyCanvasPainter.baseHeight / NixyCanvasPainter.baseWidth));

    return GestureDetector(
      onTap: () {
        HapticFeedback.mediumImpact();
        widget.onTap?.call();
      },
      onPanDown: (details) {
        final center = Offset(widgetSize.width / 2, widgetSize.height / 2);
        final dx = ((details.localPosition.dx - center.dx) / (widgetSize.width / 2)).clamp(-1.0, 1.0);
        final dy = ((details.localPosition.dy - center.dy) / (widgetSize.height / 2)).clamp(-1.0, 1.0);
        _targetLook = Offset(dx, dy);
      },
      onPanUpdate: (details) => _handlePanUpdate(details, widgetSize),
      onPanEnd: (_) => _handlePanEnd(),
      onPanCancel: () => _handlePanEnd(),
      child: SizedBox(
        width: widgetSize.width,
        height: widgetSize.height,
        child: CustomPaint(
          painter: NixyCanvasPainter(
            mood: widget.mood,
            animationTime: elapsedSec,
            lookDirection: _lookDirection,
            particles: _particles,
          ),
        ),
      ),
    );
  }
}
