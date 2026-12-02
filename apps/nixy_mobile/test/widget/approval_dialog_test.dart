import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/data/models/approval_item.dart';
import 'package:nixy_mobile/data/services/biometric_service.dart';
import 'package:nixy_mobile/ui/features/approvals/approval_dialog.dart';

class MockBiometricService extends BiometricService {
  @override
  Future<bool> isBiometricsAvailable() async => true;

  @override
  Future<bool> authenticate({String reason = ''}) async => true;
}

void main() {
  group('ApprovalDialog Widget Tests', () {
    testWidgets('renders tool name, reason, diff, and action buttons', (tester) async {
      const item = ApprovalItem(
        id: '12',
        tool: 'git commit -m "feat: core"',
        reason: 'Commit changes to repo',
        diff: '--- a/main.dart\n+++ b/main.dart\n@@ -1 +1 @@\n-old\n+new',
        riskTier: ApprovalRiskTier.write,
      );

      final biometric = MockBiometricService();
      bool? decision;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ApprovalDialog(
              item: item,
              biometricService: biometric,
              onDecision: (approved) async {
                decision = approved;
              },
            ),
          ),
        ),
      );

      expect(find.text('#12'), findsOneWidget);
      expect(find.text('git commit -m "feat: core"'), findsOneWidget);
      expect(find.text('Commit changes to repo'), findsOneWidget);
      expect(find.text('REDDET'), findsOneWidget);
      expect(find.text('ONAYLA'), findsOneWidget);

      await tester.tap(find.text('ONAYLA'));
      await tester.pumpAndSettle();

      expect(decision, true);
    });
  });
}
