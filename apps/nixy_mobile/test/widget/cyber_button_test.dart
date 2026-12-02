import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/ui/core/widgets/cyber_button.dart';

void main() {
  group('CyberButton Widget Tests', () {
    testWidgets('triggers onPressed callback when tapped', (tester) async {
      bool tapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: CyberButton(
              text: 'ONAYLA',
              onPressed: () => tapped = true,
            ),
          ),
        ),
      );

      expect(find.text('ONAYLA'), findsOneWidget);
      await tester.tap(find.byType(CyberButton));
      await tester.pump();

      expect(tapped, true);
    });

    testWidgets('shows loading spinner when isLoading is true and ignores tap', (tester) async {
      bool tapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: CyberButton(
              text: 'GÖNDER',
              isLoading: true,
              onPressed: () => tapped = true,
            ),
          ),
        ),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      await tester.tap(find.byType(CyberButton));
      await tester.pump();

      expect(tapped, false);
    });
  });
}
