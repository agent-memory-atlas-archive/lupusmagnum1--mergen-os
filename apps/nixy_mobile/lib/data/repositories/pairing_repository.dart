import '../models/pairing_payload.dart';
import '../services/mergen_api_service.dart';
import '../services/secure_storage_service.dart';

enum ConnectionStatus {
  disconnected,
  connecting,
  connected,
  unauthorized,
}

class PairingRepository {
  final MergenApiService _apiService;
  final SecureStorageService _storage;

  PairingRepository({
    required MergenApiService apiService,
    required SecureStorageService storage,
  })  : _apiService = apiService,
        _storage = storage;

  Future<PairingPayload?> getSavedSession() async {
    final host = await _storage.getHost();
    final port = await _storage.getPort();
    final deviceName = await _storage.getDeviceName();
    if (host == null) return null;
    return PairingPayload(
      code: '',
      host: host,
      port: port,
      deviceName: deviceName,
    );
  }

  Future<bool> pairWithQr(String qrData, {String? customHost, int? customPort}) async {
    final payload = PairingPayload.parse(
      qrData,
      defaultHost: customHost ?? '127.0.0.1',
      defaultPort: customPort ?? 3000,
    );
    if (payload.code.isEmpty || !PairingPayload.isLocalHost(payload.host)) return false;
    return await _apiService.login(payload);
  }

  Future<bool> pairWithCode({
    required String code,
    required String host,
    int port = 3000,
    String? deviceName,
  }) async {
    final payload = PairingPayload(
      code: code.trim().toUpperCase(),
      host: host.trim(),
      port: port,
      deviceName: deviceName ?? 'Nixy Mobile',
      trustDevice: true,
    );
    if (!PairingPayload.isLocalHost(payload.host)) return false;
    return await _apiService.login(payload);
  }

  Future<bool> verifyConnection() async {
    return await _apiService.checkAuthStatus();
  }

  Future<void> disconnect() async {
    await _storage.clearAll();
  }
}
