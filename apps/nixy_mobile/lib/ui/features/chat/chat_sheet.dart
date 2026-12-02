import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../../data/models/chat_message.dart';
import '../../../data/repositories/companion_repository.dart';
import '../../../data/services/audio_service.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_badge.dart';
import '../mascot/nixy_canvas.dart';
import '../mascot/nixy_mascot_widget.dart';

class ChatSheet extends StatefulWidget {
  final CompanionRepository companionRepo;
  final AudioService audioService;

  const ChatSheet({
    super.key,
    required this.companionRepo,
    required this.audioService,
  });

  @override
  State<ChatSheet> createState() => _ChatSheetState();
}

class _ChatSheetState extends State<ChatSheet> {
  final List<ChatMessage> _messages = [];
  final TextEditingController _textController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  bool _isLoading = true;
  bool _isSending = false;
  String? _currentlyPlayingMsgId;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    final history = await widget.companionRepo.fetchChatHistory(limit: 40);
    if (mounted) {
      setState(() {
        _messages.clear();
        _messages.addAll(history);
        _isLoading = false;
      });
      _scrollToBottom();
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _sendMessage() async {
    final text = _textController.text.trim();
    if (text.isEmpty || _isSending) return;

    _textController.clear();
    HapticFeedback.lightImpact();

    final userMsg = ChatMessage(
      id: DateTime.now().millisecondsSinceEpoch,
      role: 'user',
      content: text,
      ts: _formatTime(DateTime.now()),
    );

    setState(() {
      _messages.add(userMsg);
      _isSending = true;
    });
    _scrollToBottom();

    final response = await widget.companionRepo.sendChatMessage(text);
    if (!mounted) return;

    final failed = response['success'] != true && response['ok'] != true && response['reply'] == null;
    final reply = failed
        ? 'Gönderilemedi: ${response['error'] ?? 'bilgisayara ulaşılamadı'}'
        : (response['reply']?.toString() ?? 'Komut alındı ve işleniyor.');
    final provider = response['provider']?.toString();

    final assistantMsg = ChatMessage(
      id: DateTime.now().millisecondsSinceEpoch + 1,
      role: 'assistant',
      content: reply,
      provider: provider,
      ts: _formatTime(DateTime.now()),
    );

    setState(() {
      _messages.add(assistantMsg);
      _isSending = false;
    });
    _scrollToBottom();
  }

  Future<void> _playVoice(ChatMessage msg) async {
    if (_currentlyPlayingMsgId == msg.id.toString()) {
      await widget.audioService.stopPlayback();
      setState(() => _currentlyPlayingMsgId = null);
      return;
    }

    setState(() => _currentlyPlayingMsgId = msg.id.toString());
    final audioBase64 = await widget.companionRepo.synthesizeSpeech(msg.content);
    if (!mounted) return;

    if (audioBase64 != null && audioBase64.isNotEmpty) {
      await widget.audioService.playBase64(
        audioBase64,
        onComplete: () {
          if (mounted) setState(() => _currentlyPlayingMsgId = null);
        },
      );
    } else {
      setState(() => _currentlyPlayingMsgId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ses üretilemedi.')),
      );
    }
  }

  String _formatTime(DateTime dt) {
    return '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
  }

  @override
  void dispose() {
    _textController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: MediaQuery.of(context).size.height * 0.88,
      decoration: const BoxDecoration(
        color: CyberpunkColors.deepSpace,
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
        border: Border(
          top: BorderSide(color: CyberpunkColors.cyberCyan, width: 1.5),
        ),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          children: [
            // Header
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  const NixyMascotWidget(
                    mood: NixyMood.idle,
                    size: 32,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'MERGEN OS // CANLI SOHBET',
                          style: GoogleFonts.jetBrainsMono(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 1.0,
                            color: CyberpunkColors.cyberCyan,
                          ),
                        ),
                        Text(
                          'Masaüstü ajanı ile iki yönlü doğrudan iletişim',
                          style: GoogleFonts.inter(
                            fontSize: 11,
                            color: CyberpunkColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, color: CyberpunkColors.textMuted, size: 20),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            const Divider(color: CyberpunkColors.border, height: 1),

            // Message Area
            Expanded(
              child: _isLoading
                  ? const Center(
                      child: CircularProgressIndicator(color: CyberpunkColors.cyberCyan),
                    )
                  : _messages.isEmpty
                      ? Center(
                          child: Padding(
                            padding: const EdgeInsets.all(32.0),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.forum_outlined, size: 48, color: CyberpunkColors.textFaint),
                                const SizedBox(height: 12),
                                Text(
                                  'Mergen OS ile doğrudan konuşun.\nSorularınızı yazın veya bilgisayarda görev başlatın.',
                                  textAlign: TextAlign.center,
                                  style: GoogleFonts.inter(
                                    fontSize: 13,
                                    color: CyberpunkColors.textMuted,
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                      : ListView.builder(
                          controller: _scrollController,
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                          itemCount: _messages.length + (_isSending ? 1 : 0),
                          itemBuilder: (context, index) {
                            if (index == _messages.length && _isSending) {
                              return _buildThinkingBubble();
                            }
                            return _buildMessageBubble(_messages[index]);
                          },
                        ),
            ),

            // Bottom Input
            Container(
              padding: EdgeInsets.only(
                left: 12,
                right: 12,
                top: 8,
                bottom: MediaQuery.of(context).viewInsets.bottom + 8,
              ),
              decoration: const BoxDecoration(
                color: CyberpunkColors.surfaceDark,
                border: Border(
                  top: BorderSide(color: CyberpunkColors.border),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _textController,
                      onSubmitted: (_) => _sendMessage(),
                      style: GoogleFonts.inter(
                        fontSize: 13,
                        color: CyberpunkColors.textPrimary,
                      ),
                      decoration: InputDecoration(
                        isDense: true,
                        hintText: 'Mergen\'e mesaj yazın...',
                        hintStyle: GoogleFonts.inter(
                          fontSize: 13,
                          color: CyberpunkColors.textFaint,
                        ),
                        filled: true,
                        fillColor: CyberpunkColors.cardBg,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(20),
                          borderSide: const BorderSide(color: CyberpunkColors.border),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(20),
                          borderSide: const BorderSide(color: CyberpunkColors.border),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(20),
                          borderSide: const BorderSide(color: CyberpunkColors.cyberCyan),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: CyberpunkColors.cyberCyan.withOpacity(0.18),
                      border: Border.all(color: CyberpunkColors.cyberCyan),
                    ),
                    child: IconButton(
                      icon: const Icon(Icons.send_rounded, color: CyberpunkColors.cyberCyan, size: 18),
                      onPressed: _sendMessage,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildThinkingBubble() {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const NixyMascotWidget(
            mood: NixyMood.work,
            size: 26,
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: CyberpunkColors.cardBg,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: CyberpunkColors.cyberAmber.withOpacity(0.5)),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const SizedBox(
                  width: 12,
                  height: 12,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: CyberpunkColors.cyberAmber,
                  ),
                ),
                const SizedBox(width: 10),
                Text(
                  'Mergen düşünüyor...',
                  style: GoogleFonts.jetBrainsMono(
                    fontSize: 11,
                    color: CyberpunkColors.cyberAmber,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMessageBubble(ChatMessage msg) {
    final isUser = msg.isUser;
    final isPlaying = _currentlyPlayingMsgId == msg.id.toString();

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: isUser ? MainAxisAlignment.end : MainAxisAlignment.start,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (!isUser) ...[
                const NixyMascotWidget(
                  mood: NixyMood.idle,
                  size: 24,
                ),
                const SizedBox(width: 6),
              ],
              Flexible(
                child: Container(
                  constraints: BoxConstraints(
                    maxWidth: MediaQuery.of(context).size.width * 0.78,
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: isUser ? CyberpunkColors.cyberCyan.withOpacity(0.12) : CyberpunkColors.cardBg,
                    borderRadius: BorderRadius.only(
                      topLeft: const Radius.circular(12),
                      topRight: const Radius.circular(12),
                      bottomLeft: isUser ? const Radius.circular(12) : const Radius.circular(2),
                      bottomRight: isUser ? const Radius.circular(2) : const Radius.circular(12),
                    ),
                    border: Border.all(
                      color: isUser
                          ? CyberpunkColors.cyberCyan.withOpacity(0.5)
                          : CyberpunkColors.border,
                      width: 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        msg.content,
                        style: GoogleFonts.inter(
                          fontSize: 13,
                          color: CyberpunkColors.textPrimary,
                          height: 1.35,
                        ),
                      ),
                      if (!isUser) ...[
                        const SizedBox(height: 8),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (msg.provider != null) ...[
                              CyberBadge(
                                label: msg.provider!.split(':').last.toUpperCase(),
                                type: CyberBadgeType.info,
                                hasDot: false,
                              ),
                              const SizedBox(width: 8),
                            ],
                            GestureDetector(
                              onTap: () {
                                Clipboard.setData(ClipboardData(text: msg.content));
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('Metin kopyalandı.')),
                                );
                              },
                              child: const Icon(
                                Icons.copy_rounded,
                                size: 14,
                                color: CyberpunkColors.textFaint,
                              ),
                            ),
                            const SizedBox(width: 10),
                            GestureDetector(
                              onTap: () => _playVoice(msg),
                              child: Icon(
                                isPlaying ? Icons.stop_circle_outlined : Icons.volume_up_outlined,
                                size: 16,
                                color: isPlaying ? CyberpunkColors.cyberEmerald : CyberpunkColors.cyberCyan,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
          if (msg.ts != null)
            Padding(
              padding: EdgeInsets.only(top: 4, left: isUser ? 0 : 30, right: isUser ? 4 : 0),
              child: Text(
                msg.ts!,
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 9,
                  color: CyberpunkColors.textFaint,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
