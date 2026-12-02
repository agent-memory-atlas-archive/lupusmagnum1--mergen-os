import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_badge.dart';
import '../../core/widgets/cyber_card.dart';
import '../../../data/models/approval_item.dart';
import '../../../data/services/biometric_service.dart';
import 'approval_dialog.dart';

class ApprovalsListSheet extends StatelessWidget {
  final List<ApprovalItem> approvals;
  final BiometricService biometricService;
  final Future<void> Function(String id, bool approved) onDecision;

  const ApprovalsListSheet({
    super.key,
    required this.approvals,
    required this.biometricService,
    required this.onDecision,
  });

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
                'ONAY BEKLEYENLER // APPROVALS',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: CyberpunkColors.cyberCyan,
                ),
              ),
              const Spacer(),
              CyberBadge(
                label: '${approvals.length} BEKLEYEN',
                type: approvals.isEmpty ? CyberBadgeType.neutral : CyberBadgeType.danger,
                isPulsing: approvals.isNotEmpty,
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (approvals.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 32),
              child: Center(
                child: Text(
                  'Bekleyen onay bulunmuyor.',
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    color: CyberpunkColors.textMuted,
                  ),
                ),
              ),
            )
          else
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 400),
              child: ListView.separated(
                shrinkWrap: true,
                itemCount: approvals.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (context, index) {
                  final item = approvals[index];
                  return CyberCard(
                    padding: const EdgeInsets.all(12),
                    borderColor: item.riskTier == ApprovalRiskTier.critical
                        ? CyberpunkColors.cyberCrimson
                        : CyberpunkColors.border,
                    onTap: () {
                      showDialog(
                        context: context,
                        builder: (_) => ApprovalDialog(
                          item: item,
                          biometricService: biometricService,
                          onDecision: (approved) => onDecision(item.id, approved),
                        ),
                      );
                    },
                    child: Row(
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
                                      fontSize: 11,
                                      color: CyberpunkColors.cyberCyan,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    item.tool,
                                    style: GoogleFonts.jetBrainsMono(
                                      fontSize: 13,
                                      fontWeight: FontWeight.bold,
                                      color: CyberpunkColors.textPrimary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                item.reason,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: GoogleFonts.inter(
                                  fontSize: 12,
                                  color: CyberpunkColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Icon(
                          Icons.arrow_forward_ios,
                          size: 14,
                          color: CyberpunkColors.cyberCyan,
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}
