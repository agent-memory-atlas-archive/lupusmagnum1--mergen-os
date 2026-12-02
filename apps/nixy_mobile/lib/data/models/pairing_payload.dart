import 'dart:convert';

class PairingPayload {
  final String code;
  final String host;
  final int port;
  final String? deviceName;
  final bool trustDevice;
  final DateTime? expiresAt;

  const PairingPayload({
    required this.code,
    required this.host,
    this.port = 3000,
    this.deviceName,
    this.trustDevice = true,
    this.expiresAt,
  });

  String get baseUrl => 'http://$host:$port';

  // Sifresiz HTTP yalniz yerel ag (RFC 1918), bu cihaz ve Tailscale (100.64/10, *.ts.net) adreslerine gider.
  static bool isLocalHost(String host) {
    final h = host.trim().toLowerCase();
    if (h == 'localhost' || h == '127.0.0.1' || h.endsWith('.ts.net')) return true;
    return RegExp(r'^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$').hasMatch(h);
  }

  factory PairingPayload.parse(String rawInput, {String defaultHost = '127.0.0.1', int defaultPort = 3000}) {
    final trimmed = rawInput.trim();

    // 1. JSON Format
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        final Map<String, dynamic> data = jsonDecode(trimmed);
        return PairingPayload(
          code: data['code']?.toString().toUpperCase() ?? '',
          host: data['host']?.toString() ?? defaultHost,
          port: data['port'] != null ? int.tryParse(data['port'].toString()) ?? defaultPort : defaultPort,
          deviceName: data['deviceName']?.toString(),
          trustDevice: data['trust'] ?? data['trustDevice'] ?? true,
        );
      } catch (_) {}
    }

    // 2. URI Format (e.g. mergen://pair?host=... or http://192.168.1.100:3000/login?code=...)
    final uri = Uri.tryParse(trimmed);
    if (uri != null && uri.hasScheme) {
      final codeParam = uri.queryParameters['code'] ?? '';
      final hostParam = uri.queryParameters['host'] ?? (uri.host.isNotEmpty && uri.host != 'pair' ? uri.host : defaultHost);
      final portParam = uri.queryParameters['port'] != null
          ? int.tryParse(uri.queryParameters['port']!) ?? defaultPort
          : (uri.hasPort ? uri.port : defaultPort);
      final trustParam = uri.queryParameters['trust'] == 'true' || uri.queryParameters['trustDevice'] == 'true';

      if (codeParam.isNotEmpty) {
        return PairingPayload(
          code: codeParam.toUpperCase(),
          host: hostParam,
          port: portParam,
          trustDevice: trustParam,
        );
      }
    }

    // 3. Raw Code (8 characters alphanumeric uppercase, e.g. ABC2D4EF)
    final cleanCode = trimmed.replaceAll(RegExp(r'[^A-Za-z0-9]'), '').toUpperCase();
    return PairingPayload(
      code: cleanCode,
      host: defaultHost,
      port: defaultPort,
      trustDevice: true,
    );
  }

  Map<String, dynamic> toJson() => {
    'code': code,
    'host': host,
    'port': port,
    'deviceName': deviceName,
    'trustDevice': trustDevice,
    'expiresAt': expiresAt?.toIso8601String(),
  };
}
