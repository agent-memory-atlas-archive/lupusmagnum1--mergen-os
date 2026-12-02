import 'package:flutter_test/flutter_test.dart';
import 'package:nixy_mobile/data/models/pairing_payload.dart';

void main() {
  group('PairingPayload Tests', () {
    test('parses URI scheme format correctly', () {
      const qrData = 'mergen://pair?host=192.168.1.120&port=8766&code=A9K2M3Z8&trust=true';
      final payload = PairingPayload.parse(qrData);

      expect(payload.code, 'A9K2M3Z8');
      expect(payload.host, '192.168.1.120');
      expect(payload.port, 8766);
      expect(payload.trustDevice, true);
      expect(payload.baseUrl, 'http://192.168.1.120:8766');
    });

    test('parses web URL format with code query parameter', () {
      const qrData = 'http://10.0.0.45:3000/login?code=C4D7E2F1';
      final payload = PairingPayload.parse(qrData);

      expect(payload.code, 'C4D7E2F1');
      expect(payload.host, '10.0.0.45');
      expect(payload.port, 3000);
    });

    test('parses JSON formatted pairing string', () {
      const qrData = '{"code":"T9X4B2A1","host":"100.80.20.10","port":3000,"deviceName":"Pixel 9"}';
      final payload = PairingPayload.parse(qrData);

      expect(payload.code, 'T9X4B2A1');
      expect(payload.host, '100.80.20.10');
      expect(payload.deviceName, 'Pixel 9');
    });

    test('parses raw 8-character pairing code with default host/port', () {
      const rawCode = '  k2m9x4b1  ';
      final payload = PairingPayload.parse(rawCode, defaultHost: '192.168.1.5', defaultPort: 3000);

      expect(payload.code, 'K2M9X4B1');
      expect(payload.host, '192.168.1.5');
      expect(payload.port, 3000);
    });
  });
}
