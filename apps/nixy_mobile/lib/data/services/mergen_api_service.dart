import 'dart:io';
import 'package:dio/dio.dart';
import '../models/approval_item.dart';
import '../models/chat_message.dart';
import '../models/companion_glance.dart';
import '../models/pairing_payload.dart';
import 'secure_storage_service.dart';

class MergenApiService {
  final Dio _dio;
  final SecureStorageService _storage;
  String _baseUrl = 'http://127.0.0.1:3000';
  String? _sessionCookie;
  String? _csrfToken;
  String _host = '';
  int _port = 3000;
  bool _needsRefresh = true;   // uygulama acilisinda ilk yazmadan once oturumu/CSRF'yi tazele
  bool _refreshing = false;

  MergenApiService({
    Dio? dio,
    SecureStorageService? storage,
  })  : _dio = dio ?? Dio(),
        _storage = storage ?? SecureStorageService() {
    _dio.options.connectTimeout = const Duration(seconds: 6);
    _dio.options.receiveTimeout = const Duration(seconds: 15);
    _dio.options.validateStatus = (status) => status != null && status < 500;
    // Sunucu yeniden basladiginda guvenilir cihaz cerezi yeni oturum acar ve CSRF anahtari degisir; eski anahtarla her yazma
    // (komut, ses, onay) 403 alirdi, okumalar calistigi icin baglanti saglam gorunurdu. Yazmadan once oturum tazelenir.
    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final isWrite = options.method != 'GET' && options.method != 'HEAD' && !options.path.contains('/auth/');
        if (isWrite && _needsRefresh && _sessionCookie != null && _sessionCookie!.isNotEmpty) await _refreshSession();
        if (isWrite && _sessionCookie != null && _sessionCookie!.isNotEmpty) {
          options.headers['Cookie'] = _sessionCookie!;
          if (_csrfToken != null && _csrfToken!.isNotEmpty) options.headers['X-CSRF-Token'] = _csrfToken!;
        }
        handler.next(options);
      },
      onResponse: (response, handler) {
        _mergeSetCookies(response.headers['set-cookie']);
        if (response.requestOptions.method != 'GET' && (response.statusCode == 401 || response.statusCode == 403)) _needsRefresh = true;
        handler.next(response);
      },
    ));
  }

  String get baseUrl => _baseUrl;
  String? get sessionCookie => _sessionCookie;
  String? get csrfToken => _csrfToken;

  void configure({
    required String host,
    required int port,
    String? cookie,
    String? csrfToken,
  }) {
    _baseUrl = 'http://$host:$port';
    _host = host;
    _port = port;
    _sessionCookie = cookie;
    _csrfToken = csrfToken;
  }

  Future<void> initFromStorage() async {
    final host = await _storage.getHost();
    final port = await _storage.getPort();
    final cookie = await _storage.getSessionCookie();
    final csrf = await _storage.getCsrfToken();
    if (host != null) {
      configure(host: host, port: port, cookie: cookie, csrfToken: csrf);
    }
  }

  /// Sunucu yeni cerez/CSRF verdiyse (Set-Cookie) kayitli degerlerle birlestirir ve kalici depoya yazar.
  void _mergeSetCookies(List<String>? setCookies) {
    if (setCookies == null || setCookies.isEmpty) return;
    final jar = <String, String>{};
    for (final p in (_sessionCookie ?? '').split(';')) {
      final i = p.indexOf('=');
      if (i > 0) jar[p.substring(0, i).trim()] = p.substring(i + 1).trim();
    }
    for (final c in setCookies) {
      final kv = c.split(';')[0];
      final i = kv.indexOf('=');
      if (i <= 0) continue;
      final k = kv.substring(0, i).trim();
      final v = kv.substring(i + 1).trim();
      if (v.isEmpty) {
        jar.remove(k);
      } else {
        jar[k] = v;
      }
    }
    _sessionCookie = jar.entries.map((e) => '${e.key}=${e.value}').join('; ');
    final csrf = jar['mergen_csrf'];
    if (csrf != null) {
      try {
        _csrfToken = Uri.decodeComponent(csrf);
      } catch (_) {
        _csrfToken = csrf;
      }
    }
    if (_host.isNotEmpty) {
      _storage.savePairingSession(host: _host, port: _port, sessionCookie: _sessionCookie, csrfToken: _csrfToken, deviceName: 'Nixy Mobile');
    }
  }

  Future<void> _refreshSession() async {
    if (_refreshing) return;
    _refreshing = true;
    try {
      final res = await _dio.get('$_baseUrl/auth/status',
          options: Options(headers: {'Cookie': _sessionCookie ?? '', 'X-Requested-With': 'NixyMobile'}, sendTimeout: const Duration(seconds: 4), receiveTimeout: const Duration(seconds: 5)));
      if (res.statusCode == 200) _needsRefresh = false;
    } catch (_) {
      // ag yoksa bir sonraki yazmada yeniden denenir
    } finally {
      _refreshing = false;
    }
  }

  Map<String, String> _buildHeaders({bool isMutation = false}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-Requested-With': 'NixyMobile',
    };
    if (_sessionCookie != null && _sessionCookie!.isNotEmpty) {
      headers['Cookie'] = _sessionCookie!;
    }
    // Remote sessions strictly enforce CSRF on all state-changing requests
    if (isMutation && _csrfToken != null && _csrfToken!.isNotEmpty) {
      headers['X-CSRF-Token'] = _csrfToken!;
    }
    return headers;
  }

  /// Measures connection latency to the host in milliseconds.
  Future<int?> getPingMs() async {
    final stopwatch = Stopwatch()..start();
    try {
      final res = await _dio.get(
        '$_baseUrl/auth/status',
        options: Options(
          headers: _buildHeaders(),
          sendTimeout: const Duration(seconds: 3),
          receiveTimeout: const Duration(seconds: 3),
        ),
      );
      stopwatch.stop();
      if (res.statusCode == 200 || res.statusCode == 401 || res.statusCode == 302) {
        return stopwatch.elapsedMilliseconds;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Performs device pairing and authentication using pairing code.
  Future<bool> login(PairingPayload payload) async {
    configure(host: payload.host, port: payload.port);
    try {
      final res = await _dio.post(
        '$_baseUrl/auth/login',
        data: {
          'code': payload.code,
          'trust': payload.trustDevice,
          'deviceName': payload.deviceName ?? 'Nixy Mobile',
        },
        options: Options(headers: _buildHeaders(isMutation: false)),
      );

      if (res.statusCode == 200) {
        // Parse set-cookie header array to format clean Cookie pairs and extract CSRF token
        final setCookies = res.headers['set-cookie'];
        final cookiePairs = <String>[];
        String? extractedCsrf;

        if (setCookies != null && setCookies.isNotEmpty) {
          for (final c in setCookies) {
            final firstPart = c.split(';')[0].trim();
            if (firstPart.isNotEmpty && !cookiePairs.contains(firstPart)) {
              cookiePairs.add(firstPart);
            }
            final match = RegExp(r'mergen_csrf=([^;]+)').firstMatch(c);
            if (match != null) {
              try {
                extractedCsrf = Uri.decodeComponent(match.group(1)!);
              } catch (_) {
                extractedCsrf = match.group(1);
              }
            }
          }
          _sessionCookie = cookiePairs.join('; ');
          _csrfToken = extractedCsrf;
        }

        await _storage.savePairingSession(
          host: payload.host,
          port: payload.port,
          sessionCookie: _sessionCookie,
          csrfToken: _csrfToken,
          deviceName: payload.deviceName,
        );
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  /// Verifies if current session is active and authenticated.
  Future<bool> checkAuthStatus() async {
    try {
      final res = await _dio.get(
        '$_baseUrl/auth/status',
        options: Options(headers: _buildHeaders()),
      );
      if (res.statusCode == 200 && res.data is Map) {
        return res.data['authenticated'] == true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  /// Fetches pending approval queue.
  Future<List<ApprovalItem>> getApprovals() async {
    try {
      final res = await _dio.get(
        '$_baseUrl/api/approvals',
        options: Options(headers: _buildHeaders()),
      );
      if (res.statusCode == 200 && res.data is List) {
        return (res.data as List)
            .whereType<Map<String, dynamic>>()
            .map((item) => ApprovalItem.fromJson(item))
            .where((item) => item.status == 'pending')
            .toList();
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  /// Submits human decision for an approval item ('approve' or 'reject').
  Future<bool> decideApproval(String id, String action) async {
    try {
      final res = await _dio.post(
        '$_baseUrl/api/approvals/$id/$action',
        data: {},
        options: Options(headers: _buildHeaders(isMutation: true)),
      );
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  /// Fetches companion glance and desktop status summary.
  Future<CompanionGlance> getGlance() async {
    try {
      final res = await _dio.get(
        '$_baseUrl/api/summary',
        options: Options(headers: _buildHeaders()),
      );
      if (res.statusCode == 200 && res.data is Map<String, dynamic>) {
        return CompanionGlance.fromJson(res.data as Map<String, dynamic>);
      }
    } catch (_) {}
    return const CompanionGlance();
  }

  /// Sends a command to desktop agent matching hud-server.js /command requirements.
  Future<Map<String, dynamic>> sendCommand(String prompt, {bool isVoice = false}) async {
    try {
      final res = await _dio.post(
        '$_baseUrl/command',
        data: {
          'command': prompt,
          'prompt': prompt,
          'client': 'nixy_mobile',
          'voice': isVoice,
        },
        options: Options(headers: _buildHeaders(isMutation: true), receiveTimeout: const Duration(seconds: 150)),
      );
      if (res.data is Map<String, dynamic>) {
        return res.data as Map<String, dynamic>;
      }
      return {'ok': res.statusCode == 200, 'reply': res.data?.toString()};
    } catch (e) {
      return {'ok': false, 'error': e.toString()};
    }
  }

  /// Retrieves chat message history from desktop agent.
  Future<List<ChatMessage>> getMessages({int limit = 50, int since = 0}) async {
    try {
      final query = since > 0 ? '?channel=hud&since=$since' : '?channel=hud&limit=$limit';
      final res = await _dio.get(
        '$_baseUrl/api/messages$query',
        options: Options(headers: _buildHeaders()),
      );
      if (res.statusCode == 200 && res.data is List) {
        return (res.data as List)
            .whereType<Map<String, dynamic>>()
            .map((item) => ChatMessage.fromJson(item))
            .toList();
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  /// Transcribes spoken audio file using Mergen OS local Faster-Whisper / Gemini pipeline.
  Future<Map<String, dynamic>> transcribeAudio(String filePath) async {
    try {
      final file = File(filePath);
      if (!await file.exists()) {
        return {'ok': false, 'text': '', 'error': 'Dosya bulunamadı'};
      }
      final bytes = await file.readAsBytes();
      final mime = filePath.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/webm';

      final res = await _dio.post(
        '$_baseUrl/api/stt',
        data: Stream.fromIterable([bytes]),
        options: Options(
          headers: {
            ..._buildHeaders(isMutation: true),
            'Content-Type': mime,
            'Content-Length': bytes.length.toString(),
          },
          receiveTimeout: const Duration(seconds: 60),
        ),
      );

      if (res.statusCode == 200 && res.data is Map<String, dynamic>) {
        return {
          'ok': true,
          'text': res.data['text']?.toString() ?? '',
          'lang': res.data['lang']?.toString() ?? 'tr',
        };
      }
      return {'ok': false, 'text': ''};
    } catch (e) {
      return {'ok': false, 'text': '', 'error': e.toString()};
    }
  }

  /// Synthesizes speech response using Mergen OS voice pipeline (/api/voice-tr/speak).
  Future<String?> synthesizeSpeech(String text, {String lang = 'tr'}) async {
    try {
      final res = await _dio.post(
        '$_baseUrl/api/voice-tr/speak',
        data: {'text': text, 'lang': lang},
        options: Options(
          headers: _buildHeaders(isMutation: true),
          responseType: ResponseType.bytes,
        ),
      );

      if (res.statusCode == 200 && res.data != null) {
        final tempPath = '${Directory.systemTemp.path}/nixy_reply_${DateTime.now().millisecondsSinceEpoch}.wav';
        final file = File(tempPath);
        await file.writeAsBytes(res.data as List<int>);
        return tempPath;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Hizli kayit: kind = note | remind | todo; when (yalniz remind) = w_1h | w_eve | w_tom. Basarida null, hatada kullaniciya gosterilecek ileti doner.
  Future<String?> sendQuick(String kind, String text, {String? when}) async {
    try {
      final res = await _dio.post(
        '$_baseUrl/api/mobile/quick',
        data: {'kind': kind, 'text': text, if (when != null) 'when': when},
        options: Options(headers: _buildHeaders(isMutation: true), validateStatus: (_) => true),
      );
      if (res.statusCode == 200) return null;
      final d = res.data;
      return d is Map && d['error'] != null ? d['error'].toString() : 'Kaydedilemedi (${res.statusCode})';
    } catch (_) {
      return 'Bilgisayara ulasilamadi';
    }
  }

  /// Gozatma ozeti: calan medya, yakin hatirlaticilar, acik yapilacaklar (salt-okunur).
  Future<Map<String, dynamic>> getQuickGlance() async {
    try {
      final res = await _dio.get(
        '$_baseUrl/api/mobile/glance',
        options: Options(headers: _buildHeaders()),
      );
      if (res.statusCode == 200 && res.data is Map) return Map<String, dynamic>.from(res.data as Map);
    } catch (_) {}
    return <String, dynamic>{};
  }

  /// Masaustu dil ve tema ayari (salt-okunur): {lang, theme, easy}. Ulasilamazsa bos harita.
  Future<Map<String, dynamic>> getDesktopPrefs() async {
    final out = <String, dynamic>{};
    for (final k in ['lang', 'theme']) {
      try {
        final res = await _dio.get('$_baseUrl/api/mobile/$k', options: Options(headers: _buildHeaders()));
        if (res.statusCode == 200 && res.data is Map) out.addAll(Map<String, dynamic>.from(res.data as Map)..remove('langs'));
      } catch (_) {}
    }
    return out;
  }

  /// Controls desktop media playback: 'play_pause', 'next', 'previous'.
  Future<bool> sendMediaAction(String action) async {
    try {
      final res = await _dio.post(
        '$_baseUrl/api/mobile/media',
        data: {'action': action},
        options: Options(headers: _buildHeaders(isMutation: true)),
      );
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  /// Uploads media files directly to Mergen OS /api/attach binary pipeline.
  Future<Map<String, dynamic>> uploadAttachment(List<String> filePaths) async {
    try {
      final uploadedFiles = <Map<String, dynamic>>[];

      for (final path in filePaths) {
        final file = File(path);
        if (await file.exists()) {
          final fileName = path.split(Platform.pathSeparator).last.split('/').last;
          final bytes = await file.readAsBytes();

          final res = await _dio.post(
            '$_baseUrl/api/attach',
            data: Stream.fromIterable([bytes]),
            options: Options(
              headers: {
                ..._buildHeaders(isMutation: true),
                'Content-Type': 'application/octet-stream',
                'X-File-Name': Uri.encodeComponent(fileName),
                'Content-Length': bytes.length.toString(),
              },
            ),
          );

          if (res.statusCode == 200 && res.data is Map<String, dynamic>) {
            final data = res.data as Map<String, dynamic>;
            final id = data['id']?.toString() ?? '';
            final name = data['name']?.toString() ?? fileName;
            final token = '[ek:$id $name]';
            uploadedFiles.add({
              'id': id,
              'name': name,
              'token': token,
              'kind': data['kind'],
            });
          }
        }
      }

      return {
        'ok': uploadedFiles.isNotEmpty,
        'files': uploadedFiles,
        'tokens': uploadedFiles.map((f) => f['token'] as String).join(' '),
      };
    } catch (e) {
      return {'ok': false, 'error': e.toString(), 'files': []};
    }
  }
}
