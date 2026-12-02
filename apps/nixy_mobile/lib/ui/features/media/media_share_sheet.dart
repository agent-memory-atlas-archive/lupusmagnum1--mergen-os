import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_badge.dart';
import '../../core/widgets/cyber_button.dart';
import '../../core/widgets/cyber_card.dart';

class MediaShareSheet extends StatefulWidget {
  final List<String> filePaths;
  final Future<Map<String, dynamic>> Function(List<String> paths) onUpload;
  final Future<void> Function(String actionChip, List<Map<String, dynamic>> files)? onTriggerAction;

  const MediaShareSheet({
    super.key,
    required this.filePaths,
    required this.onUpload,
    this.onTriggerAction,
  });

  @override
  State<MediaShareSheet> createState() => _MediaShareSheetState();
}

class _MediaShareSheetState extends State<MediaShareSheet> {
  bool _isUploading = false;
  String? _selectedActionChip;

  final List<String> _actionChips = [
    '🎵 Sesi Ayır',
    '📱 Shorts Kırp',
    'ğŸ§  Zihne Ekle',
    '⚡ Özetle',
  ];

  Future<void> _handleUpload() async {
    setState(() => _isUploading = true);
    final res = await widget.onUpload(widget.filePaths);
    final ok = res['ok'] == true;
    final files = (res['files'] as List<dynamic>? ?? []).whereType<Map<String, dynamic>>().toList();

    if (mounted) {
      setState(() {
        _isUploading = false;
      });
      if (ok && _selectedActionChip != null && widget.onTriggerAction != null) {
        await widget.onTriggerAction!(_selectedActionChip!, files);
        if (!mounted) return;
      }
      if (ok) {
        final actionNotice = _selectedActionChip != null ? ' ($_selectedActionChip başlatıldı)' : '';
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Dosyalar Mergen OS\'e aktarıldı$actionNotice.')),
        );
        Navigator.of(context).pop();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: const BoxDecoration(
        color: CyberpunkColors.surfaceDark,
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
        border: Border(top: BorderSide(color: CyberpunkColors.cyberCyan, width: 2)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text(
                'MEDYA VE DOSYA AKTARIMI // SHARE',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: CyberpunkColors.cyberCyan,
                ),
              ),
              const Spacer(),
              CyberBadge(
                label: '${widget.filePaths.length} DOSYA',
                type: CyberBadgeType.info,
              ),
            ],
          ),
          const SizedBox(height: 14),

          // File items preview
          ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 180),
            child: ListView.separated(
              shrinkWrap: true,
              itemCount: widget.filePaths.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final path = widget.filePaths[index];
                final fileName = path.split('/').last.split('\\').last;
                return CyberCard(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  borderColor: CyberpunkColors.border,
                  child: Row(
                    children: [
                      const Icon(Icons.insert_drive_file, color: CyberpunkColors.cyberCyan, size: 20),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          fileName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: GoogleFonts.jetBrainsMono(
                            fontSize: 12,
                            color: CyberpunkColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 16),

          // Action Chips Selection
          Text(
            'HIZLI İŞLEM ÇİPLERİ (OPSİYONEL)',
            style: GoogleFonts.jetBrainsMono(
              fontSize: 10,
              fontWeight: FontWeight.bold,
              color: CyberpunkColors.textMuted,
              letterSpacing: 0.8,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: _actionChips.map((chip) {
              final isSelected = _selectedActionChip == chip;
              return ChoiceChip(
                label: Text(chip),
                selected: isSelected,
                labelStyle: GoogleFonts.jetBrainsMono(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  color: isSelected ? CyberpunkColors.deepSpace : CyberpunkColors.textPrimary,
                ),
                selectedColor: CyberpunkColors.cyberCyan,
                backgroundColor: CyberpunkColors.cardBg,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(4),
                  side: BorderSide(
                    color: isSelected ? CyberpunkColors.cyberCyan : CyberpunkColors.border,
                  ),
                ),
                onSelected: (selected) {
                  setState(() {
                    _selectedActionChip = selected ? chip : null;
                  });
                },
              );
            }).toList(),
          ),
          const SizedBox(height: 20),

          // Upload Button
          CyberButton(
            text: _isUploading ? 'AKTARILIYOR (/API/ATTACH)...' : 'MERGEN\'E AKTAR',
            icon: Icons.upload,
            variant: CyberButtonVariant.primary,
            isLoading: _isUploading,
            onPressed: widget.filePaths.isEmpty ? null : _handleUpload,
          ),
        ],
      ),
    );
  }
}
