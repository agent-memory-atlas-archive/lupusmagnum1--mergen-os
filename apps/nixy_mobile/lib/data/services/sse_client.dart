import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/sse_event.dart';

class SseClient {
  final String baseUrl;
  final String? cookie;
  final StreamController<SseEvent> _controller = StreamController<SseEvent>.broadcast();
  http.Client? _httpClient;
  bool _isDisposed = false;
  int _retryCount = 0;

  SseClient({
    required this.baseUrl,
    this.cookie,
  });

  Stream<SseEvent> get eventStream => _controller.stream;

  void connect() {
    if (_isDisposed) return;
    _startStream();
  }

  Future<void> _startStream() async {
    _httpClient?.close();
    _httpClient = http.Client();

    try {
      final uri = Uri.parse('$baseUrl/events');
      final request = http.Request('GET', uri);
      request.headers['Accept'] = 'text/event-stream';
      request.headers['Cache-Control'] = 'no-cache';
      if (cookie != null && cookie!.isNotEmpty) {
        request.headers['Cookie'] = cookie!;
      }

      final response = await _httpClient!.send(request);
      if (response.statusCode == 200) {
        _retryCount = 0;
        final buffer = StringBuffer();

        await for (final chunk in response.stream.transform(utf8.decoder)) {
          if (_isDisposed) break;
          buffer.write(chunk);

          // SSE blocks are delimited by double newlines \n\n or \r\n\r\n
          final content = buffer.toString();
          if (content.contains('\n\n') || content.contains('\r\n\r\n')) {
            final normalized = content.replaceAll('\r\n', '\n');
            final blocks = normalized.split('\n\n');
            // Keep the last partial block in buffer
            buffer.clear();
            buffer.write(blocks.removeLast());

            for (final block in blocks) {
              if (block.trim().isNotEmpty) {
                final sse = SseEvent.parse(block);
                _controller.add(sse);
              }
            }
          }
        }
      }
    } catch (_) {
      // Stream error or network interrupted
    }

    if (!_isDisposed) {
      _retryConnection();
    }
  }

  void _retryConnection() {
    _retryCount++;
    // Exponential backoff capped at 10 seconds
    final delaySeconds = (_retryCount * 2).clamp(1, 10);
    Timer(Duration(seconds: delaySeconds), () {
      if (!_isDisposed) {
        _startStream();
      }
    });
  }

  void dispose() {
    _isDisposed = true;
    _httpClient?.close();
    _controller.close();
  }
}
