import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/data/models/companion_glance.dart';
import 'package:nixy_mobile/data/services/mergen_api_service.dart';

void main() {
  group('MergenApiService & CompanionGlance Tests', () {
    test('parses summary payload into CompanionGlance model', () {
      final summaryJson = {
        'mood': 'work',
        'activeTask': 'Refactoring Nixy mobile core',
        'media': {
          'title': 'Cyberpunk Ambient Stream',
          'artist': 'Synthwave Collective',
          'playing': true,
        },
        'today': {
          'workflowsRun': 14,
          'toolCalls': 88,
          'errors': 0,
          'contentReady': 3,
        },
        'approvals': {
          'pending': 2,
        },
        'killSwitch': false,
        'uptimeSec': 14200,
      };

      final glance = CompanionGlance.fromJson(summaryJson);

      expect(glance.agentMood, 'work');
      expect(glance.activeTask, 'Refactoring Nixy mobile core');
      expect(glance.mediaTitle, 'Cyberpunk Ambient Stream');
      expect(glance.mediaPlaying, true);
      expect(glance.workflowsRunToday, 14);
      expect(glance.toolCallsToday, 88);
      expect(glance.errorsToday, 0);
      expect(glance.pendingApprovalsCount, 2);
      expect(glance.killSwitch, false);
      expect(glance.uptimeSec, 14200);
    });

    test('MergenApiService initializes and configures base URL', () {
      final service = MergenApiService();
      expect(service.baseUrl, 'http://127.0.0.1:3000');

      service.configure(
        host: '192.168.1.100',
        port: 8080,
        cookie: 'mergen_session=abc123xyz',
        csrfToken: 'csrf-secret-999',
      );
      expect(service.baseUrl, 'http://192.168.1.100:8080');
      expect(service.sessionCookie, 'mergen_session=abc123xyz');
      expect(service.csrfToken, 'csrf-secret-999');
    });
  });
}
