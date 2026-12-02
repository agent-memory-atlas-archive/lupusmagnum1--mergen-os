import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/ui/features/mascot/nixy_canvas.dart';

void main() {
  group('NixyCanvasPainter Widget Tests', () {
    testWidgets('renders CustomPaint with NixyCanvasPainter in all 5 mood states', (tester) async {
      for (final mood in NixyMood.values) {
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: Center(
                child: SizedBox(
                  width: 220,
                  height: 180,
                  child: CustomPaint(
                    painter: NixyCanvasPainter(
                      mood: mood,
                      animationTime: 1.25,
                      lookDirection: const Offset(0.3, -0.4),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );

        expect(find.byType(CustomPaint), findsWidgets);
        expect(tester.takeException(), isNull, reason: 'Mood ${mood.name} should render cleanly without throwing');
      }
    });

    test('shouldRepaint returns true when animation time or mood changes', () {
      final painter1 = NixyCanvasPainter(mood: NixyMood.idle, animationTime: 0.0);
      final painter2 = NixyCanvasPainter(mood: NixyMood.idle, animationTime: 0.1);
      final painter3 = NixyCanvasPainter(mood: NixyMood.happy, animationTime: 0.0);

      expect(painter1.shouldRepaint(painter2), true);
      expect(painter1.shouldRepaint(painter3), true);
    });
  });
}
