import 'package:flutter/material.dart';
import '../theme.dart';

/// Yazisiz, siberpunk cizgi simgeli kesik koseli tus. Simgeler vektor olarak cizilir (Material dolgulu simgeler degil):
/// ince hat, keskin kose, duz uc. Genislik ne olursa olsun yazi tasmasi olmaz.
enum CyberGlyph { shield, chat, mic, bolt, share }

class CyberIconKey extends StatelessWidget {
  final CyberGlyph glyph;
  final Color color;
  final String tooltip;
  final VoidCallback? onPressed;
  final int badge;
  final double height;

  const CyberIconKey({
    super.key,
    required this.glyph,
    required this.tooltip,
    this.onPressed,
    this.color = CyberpunkColors.cyberCyan,
    this.badge = 0,
    this.height = 52,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: badge > 0 ? '$tooltip, $badge bekliyor' : tooltip,
      child: Tooltip(
        message: tooltip,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onPressed,
          child: SizedBox(
            height: height,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned.fill(child: CustomPaint(painter: _KeyPainter(glyph, color))),
                if (badge > 0)
                  Positioned(
                    right: -2,
                    top: -6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                      decoration: BoxDecoration(color: CyberpunkColors.cyberCrimson, borderRadius: BorderRadius.circular(2)),
                      child: Text('$badge',
                          style: const TextStyle(color: Color(0xFF010305), fontSize: 11, fontWeight: FontWeight.w800)),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _KeyPainter extends CustomPainter {
  final CyberGlyph glyph;
  final Color color;
  _KeyPainter(this.glyph, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    const c = 9.0;
    final frame = Path()
      ..moveTo(c, 0)
      ..lineTo(w, 0)
      ..lineTo(w, h - c)
      ..lineTo(w - c, h)
      ..lineTo(0, h)
      ..lineTo(0, c)
      ..close();
    canvas.drawPath(frame, Paint()..color = color.withOpacity(0.10));
    canvas.drawPath(
        frame,
        Paint()
          ..color = color.withOpacity(0.85)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4);

    // 24x24 izgara, ortada
    final s = (h * 0.46) / 24;
    canvas.save();
    canvas.translate(w / 2 - 12 * s, h / 2 - 12 * s);
    canvas.scale(s);
    final p = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.square
      ..strokeJoin = StrokeJoin.miter;
    p.strokeWidth = 2.0 / s;
    canvas.drawPath(_glyphPath(), p);
    canvas.restore();
  }

  Path _glyphPath() {
    final p = Path();
    switch (glyph) {
      case CyberGlyph.shield:
        p
          ..moveTo(12, 2)
          ..lineTo(20, 5)
          ..lineTo(20, 12)
          ..lineTo(12, 22)
          ..lineTo(4, 12)
          ..lineTo(4, 5)
          ..close()
          ..moveTo(8.5, 11.5)
          ..lineTo(11, 14)
          ..lineTo(15.5, 9);
        break;
      case CyberGlyph.chat:
        p
          ..moveTo(3, 4)
          ..lineTo(21, 4)
          ..lineTo(21, 16)
          ..lineTo(12, 16)
          ..lineTo(7, 21)
          ..lineTo(7, 16)
          ..lineTo(3, 16)
          ..close()
          ..moveTo(8, 10)
          ..lineTo(16, 10);
        break;
      case CyberGlyph.mic:
        p
          ..moveTo(9, 3)
          ..lineTo(15, 3)
          ..lineTo(15, 12)
          ..lineTo(13, 14)
          ..lineTo(11, 14)
          ..lineTo(9, 12)
          ..close()
          ..moveTo(5, 10)
          ..lineTo(5, 13)
          ..lineTo(9, 17)
          ..lineTo(15, 17)
          ..lineTo(19, 13)
          ..lineTo(19, 10)
          ..moveTo(12, 17)
          ..lineTo(12, 21)
          ..moveTo(8, 21)
          ..lineTo(16, 21);
        break;
      case CyberGlyph.bolt:
        p
          ..moveTo(13, 2)
          ..lineTo(5, 13)
          ..lineTo(11, 13)
          ..lineTo(10, 22)
          ..lineTo(19, 10)
          ..lineTo(13, 10)
          ..close();
        break;
      case CyberGlyph.share:
        p
          ..addRect(const Rect.fromLTWH(3, 9.5, 5, 5))
          ..addRect(const Rect.fromLTWH(16, 2.5, 5, 5))
          ..addRect(const Rect.fromLTWH(16, 16.5, 5, 5))
          ..moveTo(8, 11)
          ..lineTo(16, 6.5)
          ..moveTo(8, 13)
          ..lineTo(16, 17.5);
        break;
    }
    return p;
  }

  @override
  bool shouldRepaint(covariant _KeyPainter old) => old.glyph != glyph || old.color != color;
}
