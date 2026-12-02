import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../data/repositories/companion_repository.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_button.dart';
import '../../core/widgets/cyber_card.dart';

/// Hizli eylemler (masaustu Nixy centigiyle ayni islevler): not al, hatirlatici ekle, yapilacak ekle ve medya tuslari.
/// Her sey bilgisayardaki Mergen'e gider (/api/mobile/*); kill switch ve test modu sunucuda denetlenir.
class QuickActionsSheet extends StatefulWidget {
  final CompanionRepository repo;
  const QuickActionsSheet({super.key, required this.repo});

  @override
  State<QuickActionsSheet> createState() => _QuickActionsSheetState();
}

enum _Kind { note, remind, todo }

class _QuickActionsSheetState extends State<QuickActionsSheet> {
  final _text = TextEditingController();
  _Kind _kind = _Kind.note;
  String _when = 'w_1h';
  bool _busy = false;
  String? _message;
  bool _messageOk = true;
  Map<String, dynamic> _glance = const {};

  static const _kindKey = {_Kind.note: 'note', _Kind.remind: 'remind', _Kind.todo: 'todo'};
  static const _kindLabel = {_Kind.note: 'Not', _Kind.remind: 'Hatırlatıcı', _Kind.todo: 'Yapılacak'};
  static const _whenLabel = {'w_1h': '1 saat sonra', 'w_eve': 'Bu akşam 20:00', 'w_tom': 'Yarın 09:00'};

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    final g = await widget.repo.getQuickGlance();
    if (mounted) setState(() => _glance = g);
  }

  Future<void> _save() async {
    final t = _text.text.trim();
    if (t.length < 2 || _busy) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    final err = await widget.repo.sendQuick(_kindKey[_kind]!, t, when: _kind == _Kind.remind ? _when : null);
    if (!mounted) return;
    HapticFeedback.mediumImpact();
    setState(() {
      _busy = false;
      _messageOk = err == null;
      _message = err ?? 'Kaydedildi.';
      if (err == null) _text.clear();
    });
    if (err == null) _refresh();
  }

  Future<void> _media(String action) async {
    HapticFeedback.selectionClick();
    final ok = await widget.repo.controlMedia(action);
    if (!mounted) return;
    if (!ok) {
      setState(() {
        _messageOk = false;
        _message = 'Medya komutu gönderilemedi.';
      });
    } else {
      Future.delayed(const Duration(milliseconds: 700), _refresh);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = _glance['media'];
    final reminders = (_glance['reminders'] as List?) ?? const [];
    final todos = (_glance['todos'] as List?) ?? const [];
    final mTitle = media is Map ? (media['title'] ?? '').toString() : '';
    final mArtist = media is Map ? (media['artist'] ?? '').toString() : '';
    final mPlaying = media is Map && media['playing'] == true;

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: Container(
        decoration: const BoxDecoration(
          color: CyberpunkColors.panelBg,
          border: Border(top: BorderSide(color: CyberpunkColors.cyberCyan, width: 1)),
        ),
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('HIZLI EYLEMLER',
                  style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.cyberCyan, fontSize: 12, letterSpacing: 2)),
              const SizedBox(height: 12),
              Row(
                children: [
                  for (final k in _Kind.values) ...[
                    ChoiceChip(
                      label: Text(_kindLabel[k]!),
                      selected: _kind == k,
                      onSelected: (_) => setState(() => _kind = k),
                    ),
                    const SizedBox(width: 8),
                  ],
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _text,
                minLines: 1,
                maxLines: 4,
                maxLength: 1000,
                onSubmitted: (_) => _save(),
                style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textPrimary, fontSize: 13),
                decoration: InputDecoration(
                  hintText: _kind == _Kind.note
                      ? 'Not yaz…'
                      : _kind == _Kind.remind
                          ? 'Neyi hatırlatayım…'
                          : 'Yapılacak iş…',
                  counterText: '',
                  filled: true,
                  fillColor: CyberpunkColors.rowBg,
                  border: const OutlineInputBorder(borderSide: BorderSide(color: CyberpunkColors.border)),
                ),
              ),
              if (_kind == _Kind.remind) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final e in _whenLabel.entries)
                      ChoiceChip(
                        label: Text(e.value),
                        selected: _when == e.key,
                        onSelected: (_) => setState(() => _when = e.key),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: CyberButton(text: 'KAYDET', icon: Icons.check, isLoading: _busy, onPressed: _save),
              ),
              if (_message != null) ...[
                const SizedBox(height: 8),
                Text(_message!,
                    style: GoogleFonts.jetBrainsMono(
                        color: _messageOk ? CyberpunkColors.cyberEmerald : CyberpunkColors.cyberCrimson, fontSize: 12)),
              ],
              const SizedBox(height: 16),
              CyberCard(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('MEDYA', style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textMuted, fontSize: 11, letterSpacing: 2)),
                      const SizedBox(height: 6),
                      Text(
                        mTitle.isEmpty ? 'Bilgisayarda çalan bir şey yok' : (mArtist.isEmpty ? mTitle : '$mTitle — $mArtist'),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textPrimary, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          IconButton(
                              iconSize: 32,
                              tooltip: 'Önceki',
                              icon: const Icon(Icons.skip_previous, color: CyberpunkColors.cyberCyan),
                              onPressed: () => _media('previous')),
                          const SizedBox(width: 12),
                          IconButton(
                              iconSize: 40,
                              tooltip: mPlaying ? 'Duraklat' : 'Oynat',
                              icon: Icon(mPlaying ? Icons.pause_circle : Icons.play_circle, color: CyberpunkColors.cyberCyan),
                              onPressed: () => _media('play_pause')),
                          const SizedBox(width: 12),
                          IconButton(
                              iconSize: 32,
                              tooltip: 'Sonraki',
                              icon: const Icon(Icons.skip_next, color: CyberpunkColors.cyberCyan),
                              onPressed: () => _media('next')),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              if (reminders.isNotEmpty || todos.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text('YAKINDA', style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textMuted, fontSize: 11, letterSpacing: 2)),
                const SizedBox(height: 4),
                for (final r in reminders)
                  if (r is Map)
                    Text('⏰ ${r['text']}  ${r['at'] ?? ''}',
                        style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.cyberAmber, fontSize: 12)),
                for (final t in todos)
                  Text('☐ $t', style: GoogleFonts.jetBrainsMono(color: CyberpunkColors.textPrimary, fontSize: 12)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
