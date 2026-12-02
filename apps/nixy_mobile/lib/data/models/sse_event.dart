import 'dart:convert';

class SseEvent {
  final String event;
  final Map<String, dynamic> data;
  final String raw;

  const SseEvent({
    required this.event,
    required this.data,
    required this.raw,
  });

  factory SseEvent.parse(String rawBlock) {
    String event = 'message';
    final StringBuffer dataBuffer = StringBuffer();

    final normalizedBlock = rawBlock.replaceAll('\r\n', '\n');
    for (final line in normalizedBlock.split('\n')) {
      final trimmed = line.trim();
      if (trimmed.startsWith('event:')) {
        event = trimmed.substring(6).trim();
      } else if (trimmed.startsWith('data:')) {
        if (dataBuffer.isNotEmpty) dataBuffer.write('\n');
        dataBuffer.write(trimmed.substring(5).trim());
      }
    }

    Map<String, dynamic> parsedData = {};
    final dataStr = dataBuffer.toString();
    if (dataStr.isNotEmpty) {
      try {
        final decoded = jsonDecode(dataStr);
        if (decoded is Map<String, dynamic>) {
          parsedData = decoded;
          // Mergen OS HUD /events envelope support: data: {"event": "...", "data": {...}}
          if (parsedData['event'] != null && event == 'message') {
            event = parsedData['event'].toString();
          } else if (parsedData['type'] != null && event == 'message') {
            event = parsedData['type'].toString();
          }
          if (parsedData['data'] is Map<String, dynamic>) {
            final inner = parsedData['data'] as Map<String, dynamic>;
            parsedData = {...parsedData, ...inner};
          }
        } else {
          parsedData = {'value': decoded};
        }
      } catch (_) {
        parsedData = {'text': dataStr};
      }
    }

    return SseEvent(
      event: event,
      data: parsedData,
      raw: rawBlock,
    );
  }
}
