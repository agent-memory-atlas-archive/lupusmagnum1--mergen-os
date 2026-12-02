import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/ui/core/chamfer_clipper.dart';

void main() {
  group('CyberChamferClipper Tests', () {
    test('calculates correct polygonal path with 45 degree cuts', () {
      const clipper = CyberChamferClipper(cutSize: 10.0);
      const testSize = Size(200.0, 100.0);

      final path = clipper.getClip(testSize);
      final bounds = path.getBounds();

      expect(bounds.left, 0.0);
      expect(bounds.top, 0.0);
      expect(bounds.width, 200.0);
      expect(bounds.height, 100.0);

      // Verify path contains interior points and excludes cut corners
      expect(path.contains(const Offset(100.0, 50.0)), true, reason: 'Center must be inside');
      expect(path.contains(const Offset(1.0, 1.0)), false, reason: 'Top-left cut corner must be outside');
      expect(path.contains(const Offset(199.0, 1.0)), false, reason: 'Top-right cut corner must be outside');
      expect(path.contains(const Offset(199.0, 99.0)), false, reason: 'Bottom-right cut corner must be outside');
      expect(path.contains(const Offset(1.0, 99.0)), false, reason: 'Bottom-left cut corner must be outside');
    });

    test('re-clip logic detects changes in cutSize', () {
      const clipper1 = CyberChamferClipper(cutSize: 8.0);
      const clipper2 = CyberChamferClipper(cutSize: 12.0);
      const clipper3 = CyberChamferClipper(cutSize: 8.0);

      expect(clipper1.shouldReclip(clipper2), true);
      expect(clipper1.shouldReclip(clipper3), false);
    });
  });
}
