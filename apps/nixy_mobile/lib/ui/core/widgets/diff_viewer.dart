import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../theme.dart';

class DiffViewer extends StatelessWidget {
  final String diffContent;
  final double maxHeight;

  const DiffViewer({
    super.key,
    required this.diffContent,
    this.maxHeight = 320.0,
  });

  @override
  Widget build(BuildContext context) {
    final lines = diffContent.split('\n');

    return Container(
      constraints: BoxConstraints(maxHeight: maxHeight),
      decoration: BoxDecoration(
        color: CyberpunkColors.surfaceDark,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: CyberpunkColors.border),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(4),
        child: SingleChildScrollView(
          scrollDirection: Axis.vertical,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: lines.map((line) => _buildDiffLine(line)).toList(),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildDiffLine(String line) {
    Color bgColor = Colors.transparent;
    Color textColor = CyberpunkColors.textPrimary;
    FontWeight weight = FontWeight.normal;

    if (line.startsWith('+++') || line.startsWith('---')) {
      bgColor = CyberpunkColors.diffHeaderBg;
      textColor = CyberpunkColors.textMuted;
      weight = FontWeight.bold;
    } else if (line.startsWith('@@')) {
      bgColor = CyberpunkColors.cyberCyan.withOpacity(0.12);
      textColor = CyberpunkColors.cyberCyan;
      weight = FontWeight.w600;
    } else if (line.startsWith('+')) {
      bgColor = CyberpunkColors.diffAddBg;
      textColor = CyberpunkColors.diffAddText;
    } else if (line.startsWith('-')) {
      bgColor = CyberpunkColors.diffDelBg;
      textColor = CyberpunkColors.diffDelText;
    }

    return Container(
      width: 600, // min width for diff scroll
      color: bgColor,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
      child: Text(
        line.isEmpty ? ' ' : line,
        style: GoogleFonts.jetBrainsMono(
          fontSize: 11,
          height: 1.4,
          color: textColor,
          fontWeight: weight,
        ),
      ),
    );
  }
}
