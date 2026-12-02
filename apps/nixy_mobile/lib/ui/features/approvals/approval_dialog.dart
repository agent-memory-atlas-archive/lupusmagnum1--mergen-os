import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_badge.dart';
import '../../core/widgets/cyber_button.dart';
import '../../core/widgets/cyber_card.dart';
import '../../core/widgets/diff_viewer.dart';
import '../../../data/models/approval_item.dart';
import '../../../data/services/biometric_service.dart';

class ApprovalDialog extends StatefulWidget {
  final ApprovalItem item;
  final BiometricService biometricService;
  final Future<void> Function(bool approved) onDecision;

  const ApprovalDialog({
    super.key,
    required this.item,
    required this.biometricService,
    required this.onDecision,
  });

  @override
  State<ApprovalDialog> createState() => _ApprovalDialogState();
}

class _ApprovalDialogState extends State<ApprovalDialog> {
  bool _isProcessing = false;
  bool _armedForTwoStep = false;

  CyberBadgeType get _riskBadgeType {
    switch (widget.item.riskTier) {
      case ApprovalRiskTier.critical:
        return CyberBadgeType.danger;
      case ApprovalRiskTier.write:
        return CyberBadgeType.warning;
      case ApprovalRiskTier.internal:
        return CyberBadgeType.info;
      case ApprovalRiskTier.read:
        return CyberBadgeType.success;
    }
  }

  Future<void> _handleApprove() async {
    if (widget.item.twoStep && !_armedForTwoStep) {
      // Step 1: Arm or prompt biometric
      final hasBiometrics = await widget.biometricService.isBiometricsAvailable();
      if (hasBiometrics) {
        final authenticated = await widget.biometricService.authenticate(
          reason: 'Bu kritik eylemi onaylamak için kimliğinizi doğrulayın',
        );
        if (!mounted) return;
        if (!authenticated) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Biyometrik doğrulama başarısız.')),
          );
          return;
        }
      } else {
        // Arm 2nd tap
        setState(() => _armedForTwoStep = true);
        HapticFeedback.mediumImpact();
        return;
      }
    }

    setState(() => _isProcessing = true);
    HapticFeedback.heavyImpact();
    await widget.onDecision(true);
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _handleReject() async {
    setState(() => _isProcessing = true);
    HapticFeedback.mediumImpact();
    await widget.onDecision(false);
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;

    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      child: CyberCard(
        borderColor: item.riskTier == ApprovalRiskTier.critical
            ? CyberpunkColors.cyberCrimson
            : CyberpunkColors.cyberCyan,
        hasGlow: true,
        padding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header Row: Tool and Risk Tier
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            '#${item.id}',
                            style: GoogleFonts.jetBrainsMono(
                              fontSize: 13,
                              fontWeight: FontWeight.bold,
                              color: CyberpunkColors.cyberCyan,
                            ),
                          ),
                          const SizedBox(width: 8),
                          CyberBadge(
                            label: item.riskTier.name.toUpperCase(),
                            type: _riskBadgeType,
                            isPulsing: item.riskTier == ApprovalRiskTier.critical,
                          ),
                          if (item.twoStep) ...[
                            const SizedBox(width: 6),
                            const CyberBadge(
                              label: '2-STEP',
                              type: CyberBadgeType.warning,
                              hasDot: false,
                              icon: Icons.fingerprint,
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        item.tool,
                        style: GoogleFonts.jetBrainsMono(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                          color: CyberpunkColors.textPrimary,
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
            const SizedBox(height: 12),

            // Reason Section
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: CyberpunkColors.surfaceDark,
                borderRadius: BorderRadius.circular(4),
                border: Border.all(color: CyberpunkColors.border),
              ),
              child: Text(
                item.reason.isNotEmpty ? item.reason : 'İşlem için onay talep ediliyor.',
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: CyberpunkColors.textPrimary,
                  height: 1.35,
                ),
              ),
            ),

            // Diff Viewer if diff is available
            if (item.diff != null && item.diff!.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text(
                'FARK VE DEĞİŞİKLİK // DIFF',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: CyberpunkColors.textMuted,
                  letterSpacing: 0.8,
                ),
              ),
              const SizedBox(height: 6),
              DiffViewer(diffContent: item.diff!, maxHeight: 220),
            ],

            const SizedBox(height: 20),

            // Action Buttons
            Row(
              children: [
                Expanded(
                  child: CyberButton(
                    text: 'REDDET',
                    icon: Icons.close,
                    variant: CyberButtonVariant.danger,
                    isLoading: _isProcessing,
                    onPressed: _handleReject,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: CyberButton(
                    text: _armedForTwoStep ? 'ONAYLA (EMİNİM)' : 'ONAYLA',
                    icon: item.twoStep ? Icons.fingerprint : Icons.check,
                    variant: _armedForTwoStep ? CyberButtonVariant.danger : CyberButtonVariant.success,
                    isLoading: _isProcessing,
                    onPressed: _handleApprove,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
