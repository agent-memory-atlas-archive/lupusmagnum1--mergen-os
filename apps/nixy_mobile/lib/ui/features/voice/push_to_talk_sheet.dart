import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_button.dart';
import '../../core/widgets/neon_waveform.dart';
import '../../../data/services/audio_service.dart';

class PushToTalkSheet extends StatefulWidget {
  final AudioService audioService;
  final Future<Map<String, dynamic>> Function(String filePath)? onTranscribeVoice;
  final Future<Map<String, dynamic>> Function(String prompt) onSendPrompt;
  final Future<String?> Function(String replyText)? onSynthesizeSpeech;

  const PushToTalkSheet({
    super.key,
    required this.audioService,
    this.onTranscribeVoice,
    required this.onSendPrompt,
    this.onSynthesizeSpeech,
  });

  @override
  State<PushToTalkSheet> createState() => _PushToTalkSheetState();
}

class _PushToTalkSheetState extends State<PushToTalkSheet> {
  bool _isRecording = false;
  bool _isSending = false;
  String _transcriptPreview = '';
  final TextEditingController _textController = TextEditingController();

  Future<void> _startRecording() async {
    HapticFeedback.heavyImpact();
    final path = await widget.audioService.startRecording();
    if (path != null) {
      setState(() {
        _isRecording = true;
        _transcriptPreview = 'Dinleniyor... (Konuşun)';
      });
    }
  }

  Future<void> _stopAndSendRecording() async {
    if (!_isRecording && _textController.text.trim().isEmpty) return;
    HapticFeedback.mediumImpact();
    String? recordedPath;
    if (_isRecording) {
      recordedPath = await widget.audioService.stopRecording();
    }

    setState(() {
      _isRecording = false;
      _isSending = true;
      _transcriptPreview = 'İşleniyor (Faster-Whisper / Gemini)...';
    });

    String prompt = _textController.text.trim();
    if (prompt.isEmpty && recordedPath != null && widget.onTranscribeVoice != null) {
      final sttRes = await widget.onTranscribeVoice!(recordedPath);
      final text = sttRes['text']?.toString() ?? '';
      if (text.isNotEmpty) {
        prompt = text;
        if (mounted) {
          setState(() => _transcriptPreview = 'Deşifre: "$prompt"');
        }
      } else {
        // Ses cozulemediyse anlamsiz bir komut GONDERILMEZ.
        if (mounted) {
          setState(() {
            _isSending = false;
            _transcriptPreview = sttRes['error'] != null ? 'Ses işlenemedi: ${sttRes['error']}' : 'Ses anlaşılamadı, tekrar deneyin.';
          });
        }
        return;
      }
    }

    if (prompt.isNotEmpty) {
      final res = await widget.onSendPrompt(prompt);
      final reply = res['reply']?.toString() ?? '';
      if (reply.isEmpty && res['success'] != true && res['ok'] != true && mounted) {
        setState(() {
          _isSending = false;
          _transcriptPreview = 'Gönderilemedi: ${res['error'] ?? 'bilgisayara ulaşılamadı'}';
        });
        return;
      }
      if (reply.isNotEmpty) {
        if (mounted) {
          setState(() => _transcriptPreview = 'Mergen: $reply');
        }
        if (widget.onSynthesizeSpeech != null) {
          final wavPath = await widget.onSynthesizeSpeech!(reply);
          if (wavPath != null) {
            await widget.audioService.playAudio(wavPath);
          }
        }
        await Future.delayed(const Duration(milliseconds: 1400));
      }
    }

    if (mounted) {
      Navigator.of(context).pop();
    }
  }

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      decoration: const BoxDecoration(
        color: CyberpunkColors.surfaceDark,
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
        border: Border(top: BorderSide(color: CyberpunkColors.cyberEmerald, width: 2)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text(
                'BAS-KONUŞ // PUSH-TO-TALK',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: CyberpunkColors.cyberEmerald,
                ),
              ),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.close, color: CyberpunkColors.textMuted, size: 20),
                onPressed: () => Navigator.of(context).pop(),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Neon Waveform Visualizer
          NeonWaveform(
            isRecording: _isRecording,
            height: 56,
            color: _isRecording ? CyberpunkColors.cyberEmerald : CyberpunkColors.textFaint,
          ),
          const SizedBox(height: 16),

          // Transcript Preview / Status
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: CyberpunkColors.cardBg,
              borderRadius: BorderRadius.circular(4),
              border: Border.all(
                color: _isRecording ? CyberpunkColors.cyberEmerald : CyberpunkColors.border,
              ),
            ),
            child: Text(
              _transcriptPreview.isNotEmpty
                  ? _transcriptPreview
                  : 'Düğmeye basılı tutun ve konuşun ya da aşağıya yazın.',
              textAlign: TextAlign.center,
              style: GoogleFonts.jetBrainsMono(
                fontSize: 12,
                color: _isRecording ? CyberpunkColors.cyberEmerald : CyberpunkColors.textMuted,
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Optional Text Input fallback
          TextField(
            controller: _textController,
            style: GoogleFonts.inter(fontSize: 13, color: CyberpunkColors.textPrimary),
            decoration: InputDecoration(
              hintText: 'Veya komutu doğrudan buraya yazın...',
              hintStyle: GoogleFonts.inter(fontSize: 12, color: CyberpunkColors.textFaint),
              filled: true,
              fillColor: CyberpunkColors.cardBg,
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(4),
                borderSide: const BorderSide(color: CyberpunkColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(4),
                borderSide: const BorderSide(color: CyberpunkColors.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(4),
                borderSide: const BorderSide(color: CyberpunkColors.cyberEmerald),
              ),
            ),
          ),
          const SizedBox(height: 20),

          // Large Hold-to-Speak Cyber Button
          GestureDetector(
            onLongPressStart: (_) => _startRecording(),
            onLongPressEnd: (_) => _stopAndSendRecording(),
            child: CyberButton(
              text: _isSending
                  ? 'GÖNDERİLİYOR...'
                  : (_isRecording ? 'DİNLENİYOR (BIRAKINCA GÖNDER)' : 'BASILI TUT VE KONUŞ'),
              icon: _isRecording ? Icons.mic : Icons.mic_none,
              variant: _isRecording ? CyberButtonVariant.success : CyberButtonVariant.primary,
              isLoading: _isSending,
              onPressed: () {
                // Single tap toggle
                if (_isRecording) {
                  _stopAndSendRecording();
                } else if (_textController.text.trim().isNotEmpty) {
                  _stopAndSendRecording();
                } else {
                  _startRecording();
                }
              },
            ),
          ),
        ],
      ),
    );
  }
}
