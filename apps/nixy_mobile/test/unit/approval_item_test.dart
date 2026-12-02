import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/data/models/approval_item.dart';

void main() {
  group('ApprovalItem Tests', () {
    test('parses critical approval item correctly', () {
      final json = {
        'id': '42',
        'tool': 'git:push --force',
        'reason': 'Production release branch overwrite',
        'diff': '- old code\n+ new code',
        'status': 'pending',
        'twoStep': true,
        'riskTier': 'critical',
      };

      final item = ApprovalItem.fromJson(json);

      expect(item.id, '42');
      expect(item.tool, 'git:push --force');
      expect(item.riskTier, ApprovalRiskTier.critical);
      expect(item.twoStep, true);
      expect(item.status, 'pending');
      expect(item.diff, contains('+ new code'));
    });

    test('deduces risk tier from dangerous tool commands when tier is omitted', () {
      final json = {
        'id': '99',
        'tool': 'bash:rm -rf /tmp/cache',
        'reason': 'Clear cache directory',
        'status': 'pending',
      };

      final item = ApprovalItem.fromJson(json);

      expect(item.riskTier, ApprovalRiskTier.critical);
      expect(item.twoStep, true, reason: 'Critical tier commands default to two-step confirmation');
    });

    test('parses read-only tool commands as read risk tier', () {
      final json = {
        'id': '101',
        'tool': 'read_file /var/log/syslog',
        'reason': 'Inspect system logs',
        'status': 'pending',
      };

      final item = ApprovalItem.fromJson(json);

      expect(item.riskTier, ApprovalRiskTier.read);
      expect(item.twoStep, false);
    });

    test('serializes to JSON correctly', () {
      const item = ApprovalItem(
        id: '77',
        tool: 'docker_compose_up',
        reason: 'Start database container',
        status: 'pending',
        twoStep: false,
        riskTier: ApprovalRiskTier.write,
      );

      final json = item.toJson();

      expect(json['id'], '77');
      expect(json['tool'], 'docker_compose_up');
      expect(json['riskTier'], 'write');
    });
  });
}
