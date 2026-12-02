import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

class SecureStorageService {
  static const _kHost = 'mergen_host';
  static const _kPort = 'mergen_port';
  static const _kCookie = 'mergen_session_cookie';
  static const _kCsrfToken = 'mergen_csrf_token';
  static const _kTrustedDeviceToken = 'mergen_trusted_token';
  static const _kDeviceName = 'mergen_device_name';
  static const _kBiometricsEnabled = 'mergen_biometrics_enabled';

  final FlutterSecureStorage _secureStorage;

  SecureStorageService({FlutterSecureStorage? secureStorage})
      : _secureStorage = secureStorage ?? const FlutterSecureStorage();

  Future<void> savePairingSession({
    required String host,
    required int port,
    String? sessionCookie,
    String? csrfToken,
    String? trustedToken,
    String? deviceName,
  }) async {
    await _secureStorage.write(key: _kHost, value: host);
    await _secureStorage.write(key: _kPort, value: port.toString());
    if (sessionCookie != null) {
      await _secureStorage.write(key: _kCookie, value: sessionCookie);
    }
    if (csrfToken != null) {
      await _secureStorage.write(key: _kCsrfToken, value: csrfToken);
    }
    if (trustedToken != null) {
      await _secureStorage.write(key: _kTrustedDeviceToken, value: trustedToken);
    }
    if (deviceName != null) {
      await _secureStorage.write(key: _kDeviceName, value: deviceName);
    }
  }

  Future<String?> getHost() async => await _secureStorage.read(key: _kHost);

  Future<int> getPort() async {
    final val = await _secureStorage.read(key: _kPort);
    return val != null ? int.tryParse(val) ?? 3000 : 3000;
  }

  Future<String?> getSessionCookie() async => await _secureStorage.read(key: _kCookie);

  Future<String?> getCsrfToken() async => await _secureStorage.read(key: _kCsrfToken);

  Future<void> saveCsrfToken(String token) async => await _secureStorage.write(key: _kCsrfToken, value: token);

  Future<String?> getTrustedToken() async => await _secureStorage.read(key: _kTrustedDeviceToken);

  Future<String> getDeviceName() async {
    return await _secureStorage.read(key: _kDeviceName) ?? 'Nixy Mobile';
  }

  Future<bool> isBiometricsEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_kBiometricsEnabled) ?? true;
  }

  Future<void> setBiometricsEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kBiometricsEnabled, enabled);
  }

  Future<void> clearAll() async {
    await _secureStorage.deleteAll();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kBiometricsEnabled);
  }
}
