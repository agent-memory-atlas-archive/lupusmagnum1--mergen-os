class ChatMessage {
  final int id;
  final String role;
  final String content;
  final String? ts;
  final String? provider;
  final bool isStreaming;

  const ChatMessage({
    required this.id,
    required this.role,
    required this.content,
    this.ts,
    this.provider,
    this.isStreaming = false,
  });

  bool get isUser => role == 'user';
  bool get isAssistant => role == 'assistant';

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      id: json['id'] is int ? json['id'] as int : int.tryParse(json['id']?.toString() ?? '0') ?? 0,
      role: json['role']?.toString() ?? 'assistant',
      content: json['content']?.toString() ?? '',
      ts: json['ts']?.toString(),
      provider: json['provider']?.toString(),
      isStreaming: json['isStreaming'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'role': role,
    'content': content,
    'ts': ts,
    'provider': provider,
  };

  ChatMessage copyWith({
    int? id,
    String? role,
    String? content,
    String? ts,
    String? provider,
    bool? isStreaming,
  }) {
    return ChatMessage(
      id: id ?? this.id,
      role: role ?? this.role,
      content: content ?? this.content,
      ts: ts ?? this.ts,
      provider: provider ?? this.provider,
      isStreaming: isStreaming ?? this.isStreaming,
    );
  }
}
