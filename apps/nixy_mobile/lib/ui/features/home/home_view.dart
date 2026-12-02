import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_badge.dart';
import '../../core/widgets/cyber_card.dart';
import '../approvals/approvals_list_sheet.dart';
import '../chat/chat_sheet.dart';
import '../mascot/nixy_canvas.dart';
import '../mascot/nixy_mascot_widget.dart';
import '../media/media_share_sheet.dart';
import '../quick/quick_actions_sheet.dart';
import '../../core/widgets/cyber_icon_key.dart';
import '../voice/push_to_talk_sheet.dart';
import '../../../data/models/companion_glance.dart';
import '../../../data/repositories/approval_repository.dart';
import '../../../data/repositories/companion_repository.dart';
import '../../../data/repositories/pairing_repository.dart';
import '../../../data/services/audio_service.dart';
import '../../../data/services/biometric_service.dart';
import '../../../data/services/notch_service.dart';

class HomeView extends StatefulWidget {
  final CompanionRepository companionRepo;
  final ApprovalRepository approvalRepo;
  final PairingRepository pairingRepo;
  final BiometricService biometricService;
  final AudioService audioService;
  final VoidCallback onDisconnect;

  const HomeView({
    super.key,
    required this.companionRepo,
    required this.approvalRepo,
    required this.pairingRepo,
    required this.biometricService,
    required this.audioService,
    required this.onDisconnect,
  });

  @override
  State<HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<HomeView> {
  NixyMood _currentMood = NixyMood.idle;
  int? _currentPingMs;
  CompanionGlance _glance = const CompanionGlance();
  final TextEditingController _promptController = TextEditingController();
  final NotchService _notchService = NotchService();
  bool _isNotchEnabled = false;

  @override
  void initState() {
    super.initState();
    widget.companionRepo.startMonitoring();

    _notchService.syncAuth();
    _notchService.isRunning().then((running) {
      if (mounted) setState(() => _isNotchEnabled = running);
    });

    _notchService.onActionReceived = (action, data) async {
      if (action == 'approve') {
        final id = data['id'];
        if (id != null) {
          await widget.approvalRepo.decide(id.toString(), true);
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('Masaüstü eylemi (#$id) çentikten onaylandı!')),
            );
          }
        }
      }
    };

    widget.companionRepo.glanceStream.listen((glance) {
      if (mounted) {
        setState(() {
          _glance = glance;
          _currentMood = _parseMood(glance.agentMood);
        });
        _syncNotch();
      }
    });

    widget.companionRepo.pingStream.listen((ping) {
      if (mounted) {
        setState(() => _currentPingMs = ping);
      }
    });

    // If there are pending approvals, alert mood takes priority
    widget.approvalRepo.approvalsStream.listen((list) {
      if (mounted) {
        setState(() {
          if (list.isNotEmpty) {
            _currentMood = NixyMood.alert;
          } else {
            _currentMood = _parseMood(_glance.agentMood);
          }
        });
        _syncNotch();
      }
    });
  }

  void _syncNotch() {
    if (!_isNotchEnabled) return;
    final top = widget.approvalRepo.currentApprovals.isNotEmpty ? widget.approvalRepo.currentApprovals.first : null;
    _notchService.updateState(
      mood: _currentMood.name,
      task: _glance.activeTask,
      pendingApprovals: widget.approvalRepo.currentApprovals.length,
      approvalId: top?.id != null ? int.tryParse(top!.id) : null,
      approvalTool: top != null ? '${top.tool}: ${top.reason}' : null,
    );
  }

  NixyMood _parseMood(String moodStr) {
    switch (moodStr.toLowerCase()) {
      case 'listen':
      case 'listening':
        return NixyMood.listen;
      case 'work':
      case 'working':
        return NixyMood.work;
      case 'happy':
        return NixyMood.happy;
      case 'alert':
        return NixyMood.alert;
      case 'idle':
      default:
        return NixyMood.idle;
    }
  }

  void _onMascotTap() {
    HapticFeedback.lightImpact();
    // Mascot tap directly opens the two-way live chat dialog!
    _openChatSheet();
  }

  void _openChatSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => ChatSheet(
        companionRepo: widget.companionRepo,
        audioService: widget.audioService,
      ),
    );
  }

  void _openApprovalsSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => ApprovalsListSheet(
        approvals: widget.approvalRepo.currentApprovals,
        biometricService: widget.biometricService,
        onDecision: (id, approved) async {
          await widget.approvalRepo.decide(id, approved);
          _syncNotch();
        },
      ),
    );
  }

  void _openPushToTalk() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => PushToTalkSheet(
        audioService: widget.audioService,
        onTranscribeVoice: (filePath) => widget.companionRepo.transcribeVoice(filePath),
        onSendPrompt: (prompt) => widget.companionRepo.sendVoicePrompt(prompt),
        onSynthesizeSpeech: (replyText) => widget.companionRepo.synthesizeSpeech(replyText),
      ),
    );
  }

  void _openQuickActions() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => QuickActionsSheet(repo: widget.companionRepo),
    );
  }

  void _openMediaShare() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => MediaShareSheet(
        filePaths: const ['/storage/emulated/0/DCIM/sample.jpg'], // Example/demo list
        onUpload: (paths) => widget.companionRepo.uploadSharedFiles(paths),
        onTriggerAction: (actionChip, files) => widget.companionRepo.triggerAttachmentAction(actionChip, files),
      ),
    );
  }

  Future<void> _toggleNotch() async {
    HapticFeedback.mediumImpact();
    if (_isNotchEnabled) {
      await _notchService.stopNotch();
      if (mounted) setState(() => _isNotchEnabled = false);
      return;
    }

    final hasPerm = await _notchService.hasPermission();
    if (!hasPerm) {
      if (!mounted) return;
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: CyberpunkColors.deepSpace,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
            side: const BorderSide(color: CyberpunkColors.cyberCyan),
          ),
          title: Row(
            children: [
              const Icon(Icons.circle, color: CyberpunkColors.cyberCyan, size: 16),
              const SizedBox(width: 8),
              Text(
                'MOBİL ÇENTİK // DYNAMIC NOTCH',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  color: CyberpunkColors.cyberCyan,
                ),
              ),
            ],
          ),
          content: Text(
            'Nixy\'nin Redmi Note 14 Pro kamera deliğinde veya ekranın üstünde yüzen canlı bir çentik olarak kalabilmesi için "Diğer uygulamaların üzerinde görüntüleme" izni gereklidir.\n\nHyperOS Island ile çakışmaması için kamera deliğinin hemen altına konumlandırılır ve istediğiniz yere sürüklenebilir.',
            style: GoogleFonts.inter(
              fontSize: 12,
              color: CyberpunkColors.textPrimary,
              height: 1.45,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(
                'İPTAL',
                style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textMuted),
              ),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: CyberpunkColors.cyberCyan,
                foregroundColor: CyberpunkColors.deepSpace,
              ),
              onPressed: () {
                Navigator.pop(ctx);
                _notchService.requestPermission();
              },
              child: Text(
                'İZNİ AÇ',
                style: GoogleFonts.jetBrainsMono(fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
      );
      return;
    }

    final ok = await _notchService.startNotch();
    if (mounted) {
      setState(() => _isNotchEnabled = ok);
      if (ok) {
        await _notchService.setPreset('redmi_hyperos');
        _syncNotch();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Nixy Çentik aktif! Kamera deliğinin yanında belirdi.')),
          );
        }
      }
    }
  }

  Future<void> _sendTextCommand() async {
    final text = _promptController.text.trim();
    if (text.isEmpty) return;
    _promptController.clear();
    FocusScope.of(context).unfocus();

    HapticFeedback.mediumImpact();
    setState(() => _currentMood = NixyMood.work);
    final res = await widget.companionRepo.sendChatMessage(text);
    if (!mounted) return;

    final reply = res['reply']?.toString();
    if (reply != null && reply.isNotEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Mergen: $reply'),
          action: SnackBarAction(
            label: 'Sohbeti Aç',
            onPressed: _openChatSheet,
          ),
        ),
      );
    }
  }

  @override
  void dispose() {
    _promptController.dispose();
    widget.companionRepo.stopMonitoring();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final pendingCount = widget.approvalRepo.currentApprovals.length;

    return Scaffold(
      backgroundColor: CyberpunkColors.deepSpace,
      appBar: AppBar(
        titleSpacing: 16,
        title: Row(
          children: [
            Container(
              width: 8,
              height: 8,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: _currentPingMs != null ? CyberpunkColors.cyberEmerald : CyberpunkColors.cyberCrimson,
                boxShadow: _currentPingMs != null
                    ? CyberpunkColors.emeraldGlow(radius: 6)
                    : CyberpunkColors.crimsonGlow(radius: 6),
              ),
            ),
            const SizedBox(width: 8),
            Text(
              'NIXY // MERGEN OS',
              style: GoogleFonts.jetBrainsMono(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                letterSpacing: 1.1,
                color: CyberpunkColors.textPrimary,
              ),
            ),
            const SizedBox(width: 8),
            if (_currentPingMs != null)
              CyberBadge(
                label: '${_currentPingMs}MS',
                type: _currentPingMs! < 50 ? CyberBadgeType.success : CyberBadgeType.warning,
                hasDot: false,
              )
            else
              const CyberBadge(
                label: 'KOPUK',
                type: CyberBadgeType.danger,
                hasDot: false,
              ),
          ],
        ),
        actions: [
          // Dynamic Floating Notch Toggle Button
          IconButton(
            icon: Icon(
              _isNotchEnabled ? Icons.lens : Icons.panorama_fish_eye,
              color: _isNotchEnabled ? CyberpunkColors.cyberCyan : CyberpunkColors.textMuted,
              size: 20,
            ),
            tooltip: _isNotchEnabled ? 'Yüzen Çentiği Kapat' : 'Yüzen Çentiği Aç (Redmi/HyperOS Çentik)',
            onPressed: _toggleNotch,
          ),
          IconButton(
            icon: const Icon(Icons.power_settings_new, color: CyberpunkColors.cyberCrimson),
            tooltip: 'Bağlantıyı Kes',
            onPressed: () {
              widget.onDisconnect();
            },
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Center Stage: Vector Mascot Engine
            Expanded(
              flex: 5,
              child: Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    NixyMascotWidget(
                      mood: _currentMood,
                      size: 240,
                      onTap: _onMascotTap,
                    ),
                    const SizedBox(height: 10),
                    GestureDetector(
                      onTap: _openChatSheet,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          CyberBadge(
                            label: _currentMood.name.toUpperCase(),
                            type: _currentMood == NixyMood.alert
                                ? CyberBadgeType.danger
                                : (_currentMood == NixyMood.work
                                    ? CyberBadgeType.warning
                                    : (_currentMood == NixyMood.listen
                                        ? CyberBadgeType.success
                                        : CyberBadgeType.info)),
                            isPulsing: _currentMood == NixyMood.alert || _currentMood == NixyMood.work,
                          ),
                          const SizedBox(width: 8),
                          Text(
                            '💬 Sohbet için dokunun',
                            style: GoogleFonts.inter(
                              fontSize: 11,
                              color: CyberpunkColors.textFaint,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Glance Card: Active task & quick controls
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: CyberCard(
                borderColor: CyberpunkColors.border,
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'MASAÜSTÜ AKTİVİTESİ // GLANCE',
                          style: GoogleFonts.jetBrainsMono(
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 0.8,
                            color: CyberpunkColors.cyberCyan,
                          ),
                        ),
                        if (_isNotchEnabled)
                          Text(
                            'ÇENTİK AKTİF',
                            style: GoogleFonts.jetBrainsMono(
                              fontSize: 9,
                              fontWeight: FontWeight.bold,
                              color: CyberpunkColors.cyberEmerald,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _glance.activeTask ?? 'Beklemede (Görev yok)',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: CyberpunkColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Bottom Cockpit Controls Dock
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              decoration: const BoxDecoration(
                color: CyberpunkColors.surfaceDark,
                border: Border(top: BorderSide(color: CyberpunkColors.border)),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Yazisiz simge tuslari: tasma olmaz, ekran okuyucu icin etiketli
                  Row(
                    children: [
                      Expanded(
                        child: CyberIconKey(
                          glyph: CyberGlyph.shield,
                          color: CyberpunkColors.cyberCrimson,
                          tooltip: 'Onaylar',
                          badge: pendingCount,
                          onPressed: _openApprovalsSheet,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: CyberIconKey(
                          glyph: CyberGlyph.chat,
                          tooltip: 'Sohbet',
                          onPressed: _openChatSheet,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: CyberIconKey(
                          glyph: CyberGlyph.mic,
                          color: CyberpunkColors.cyberEmerald,
                          tooltip: 'Bas ve konuş',
                          onPressed: _openPushToTalk,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: CyberIconKey(
                          glyph: CyberGlyph.bolt,
                          color: CyberpunkColors.cyberAmber,
                          tooltip: 'Hızlı eylemler',
                          onPressed: _openQuickActions,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: CyberIconKey(
                          glyph: CyberGlyph.share,
                          color: CyberpunkColors.cyberPurple,
                          tooltip: 'Medya aktar',
                          onPressed: _openMediaShare,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),

                  // Quick Command Input Row
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _promptController,
                          onSubmitted: (_) => _sendTextCommand(),
                          style: GoogleFonts.jetBrainsMono(
                            fontSize: 12,
                            color: CyberpunkColors.textPrimary,
                          ),
                          decoration: InputDecoration(
                            isDense: true,
                            hintText: 'Komut ver veya soru sor...',
                            hintStyle: GoogleFonts.jetBrainsMono(
                              fontSize: 11,
                              color: CyberpunkColors.textFaint,
                            ),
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
                              borderSide: const BorderSide(color: CyberpunkColors.cyberCyan),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        style: IconButton.styleFrom(
                          backgroundColor: CyberpunkColors.cyberCyan.withOpacity(0.15),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(4),
                            side: const BorderSide(color: CyberpunkColors.cyberCyan),
                          ),
                        ),
                        icon: const Icon(Icons.send, color: CyberpunkColors.cyberCyan, size: 18),
                        onPressed: _sendTextCommand,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
