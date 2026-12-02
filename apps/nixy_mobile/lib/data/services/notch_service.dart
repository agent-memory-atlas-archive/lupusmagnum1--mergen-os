import 'dart:io';
import 'package:flutter/services.dart';
import 'secure_storage_service.dart';

typedef NotchActionCallback = void Function(String action, Map<String, dynamic> data);

class NotchService {
  static const MethodChannel _channel = MethodChannel('ai.mergen.nixy/notch');

  NotchActionCallback? onActionReceived;

  NotchService() {
    _channel.setMethodCallHandler(_handleNativeCall);
  }

  Future<void> _handleNativeCall(MethodCall call) async {
    if (call.method == 'onNotchAction') {
      final args = call.arguments as Map<dynamic, dynamic>? ?? {};
      final action = args['action']?.toString() ?? '';
      final rawData = args['data'] as Map<dynamic, dynamic>? ?? {};
      final data = rawData.map((k, v) => MapEntry(k.toString(), v));

      onActionReceived?.call(action, data);
    }
  }

  bool get isSupported => Platform.isAndroid;

  Future<bool> hasPermission() async {
    if (!isSupported) return false;
    try {
      final res = await _channel.invokeMethod<bool>('hasOverlayPermission');
      return res ?? false;
    } catch (_) {
      return false;
    }
  }

  Future<void> requestPermission() async {
    if (!isSupported) return;
    try {
      await _channel.invokeMethod('requestOverlayPermission');
    } catch (_) {}
  }

  /// Cenik uzun basma paneli Flutter motoru kapaliyken de calissin diye eslesme bilgisini (adres, cerez, CSRF)
  /// yerel kaplamanin ozel alanina aktarir. Yalniz bu cihazda, uygulamanin kendi sandbox'inda tutulur.
  Future<void> syncAuth({SecureStorageService? storage}) async {
    if (!isSupported) return;
    try {
      final s = storage ?? SecureStorageService();
      final host = await s.getHost();
      if (host == null || host.isEmpty) return;
      await _channel.invokeMethod('saveNotchAuth', {
        'host': host,
        'port': await s.getPort(),
        'cookie': await s.getSessionCookie(),
        'csrf': await s.getCsrfToken(),
      });
    } catch (_) {}
  }

  Future<bool> startNotch() async {
    await syncAuth();
    if (!isSupported) return false;
    try {
      final res = await _channel.invokeMethod<bool>('startNotch');
      return res ?? false;
    } catch (_) {
      return false;
    }
  }

  Future<bool> stopNotch() async {
    if (!isSupported) return false;
    try {
      final res = await _channel.invokeMethod<bool>('stopNotch');
      return res ?? false;
    } catch (_) {
      return false;
    }
  }

  Future<bool> isRunning() async {
    if (!isSupported) return false;
    try {
      final res = await _channel.invokeMethod<bool>('isNotchRunning');
      return res ?? false;
    } catch (_) {
      return false;
    }
  }

  Future<void> setPreset(String preset) async {
    if (!isSupported) return;
    try {
      await _channel.invokeMethod('setNotchPreset', {'preset': preset});
    } catch (_) {}
  }

  Future<void> updateState({
    String mood = 'idle',
    String? task,
    int pendingApprovals = 0,
    int? approvalId,
    String? approvalTool,
  }) async {
    if (!isSupported) return;
    try {
      await _channel.invokeMethod('updateNotchState', {
        'mood': mood,
        'task': task,
        'pendingApprovals': pendingApprovals,
        'approvalId': approvalId,
        'approvalTool': approvalTool,
      });
    } catch (_) {}
  }
}
