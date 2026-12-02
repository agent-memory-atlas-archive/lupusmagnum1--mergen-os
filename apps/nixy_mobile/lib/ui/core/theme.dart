import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Mergen Cyberpunk Theme & Design Tokens
/// Strict fidelity to the MERGEN OS HUD design system.
class CyberpunkColors {
  CyberpunkColors._();

  // Backgrounds & Surfaces
  static const Color deepSpace = Color(0xFF010305);
  static const Color surfaceDark = Color(0xFF07080C);
  static const Color panelBg = Color(0xF0080C13); // rgba(8, 12, 19, 0.94)
  static const Color cardBg = Color(0xFF0B0E14);
  static const Color rowBg = Color(0xFF12161F);
  static const Color hoverBg = Color(0xFF171C26);
  static const Color border = Color(0xFF1C222E);

  // Signature Neon Accents
  static const Color cyberCyan = Color(0xFFFF3056); // ad eski; deger Mergen kirmizisi (birincil vurgu)
  // Orijinal Nixy gozleri/parcaciklari (tema kirmiziya donse de degismez)
  static const Color nixyEye = Color(0xFF28D9EC);
  static const Color nixyAlertRed = Color(0xFFFF3056);
  static const Color cyberCrimson = Color(0xFFFF5A36); // tehlike/onay: marka kirmizisindan ayirt edilsin diye turuncuya yakin
  static const Color cyberEmerald = Color(0xFF35E0A1);
  static const Color cyberAmber = Color(0xFFFFB547);
  static const Color cyberPurple = Color(0xFFB98CFF);

  // Text Colors
  static const Color textPrimary = Color(0xFFF0F4F8);
  static const Color textMuted = Color(0xFF8292A4);
  static const Color textFaint = Color(0xFF5C6575);

  // Diff Colors
  static const Color diffAddBg = Color(0x2A35E0A1);
  static const Color diffAddText = Color(0xFF35E0A1);
  static const Color diffDelBg = Color(0x33FF3056);
  static const Color diffDelText = Color(0xFFFF3056);
  static const Color diffHeaderBg = Color(0xFF161F2E);

  // Mascot Specifics
  static const Color nixyFace = Color(0xFF07080C);
  static const Color nixyEdge = Color(0xFFA3263F);
  static const Color nixyGlint = Color(0xFFE8ECF2);
  static const Color nixyMark = Color(0xFFFF3056);
  static const Color nixyTongue = Color(0xFFF5859C);

  // Neon Glow BoxShadows
  static List<BoxShadow> cyanGlow({double radius = 12.0, double spread = 1.0}) => [
    BoxShadow(
      color: cyberCyan.withOpacity(0.40),
      blurRadius: radius,
      spreadRadius: spread,
    ),
  ];

  static List<BoxShadow> crimsonGlow({double radius = 12.0, double spread = 1.0}) => [
    BoxShadow(
      color: cyberCrimson.withOpacity(0.45),
      blurRadius: radius,
      spreadRadius: spread,
    ),
  ];

  static List<BoxShadow> emeraldGlow({double radius = 12.0, double spread = 1.0}) => [
    BoxShadow(
      color: cyberEmerald.withOpacity(0.35),
      blurRadius: radius,
      spreadRadius: spread,
    ),
  ];

  static List<BoxShadow> amberGlow({double radius = 12.0, double spread = 1.0}) => [
    BoxShadow(
      color: cyberAmber.withOpacity(0.35),
      blurRadius: radius,
      spreadRadius: spread,
    ),
  ];
}

class CyberpunkTheme {
  CyberpunkTheme._();

  static ThemeData get darkTheme {
    final textTheme = TextTheme(
      headlineLarge: GoogleFonts.jetBrainsMono(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        color: CyberpunkColors.textPrimary,
        letterSpacing: 0.5,
      ),
      headlineMedium: GoogleFonts.jetBrainsMono(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        color: CyberpunkColors.textPrimary,
        letterSpacing: 0.3,
      ),
      titleLarge: GoogleFonts.jetBrainsMono(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: CyberpunkColors.textPrimary,
      ),
      titleMedium: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w500,
        color: CyberpunkColors.textPrimary,
      ),
      bodyLarge: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.normal,
        color: CyberpunkColors.textPrimary,
      ),
      bodyMedium: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.normal,
        color: CyberpunkColors.textMuted,
      ),
      labelLarge: GoogleFonts.jetBrainsMono(
        fontSize: 12,
        fontWeight: FontWeight.bold,
        color: CyberpunkColors.cyberCyan,
        letterSpacing: 1.0,
      ),
      labelSmall: GoogleFonts.jetBrainsMono(
        fontSize: 10,
        fontWeight: FontWeight.w500,
        color: CyberpunkColors.textMuted,
      ),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: CyberpunkColors.deepSpace,
      primaryColor: CyberpunkColors.cyberCyan,
      canvasColor: CyberpunkColors.surfaceDark,
      cardColor: CyberpunkColors.cardBg,
      dividerColor: CyberpunkColors.border,
      textTheme: textTheme,
      colorScheme: const ColorScheme.dark(
        primary: CyberpunkColors.cyberCyan,
        secondary: CyberpunkColors.cyberEmerald,
        surface: CyberpunkColors.surfaceDark,
        error: CyberpunkColors.cyberCrimson,
        onPrimary: CyberpunkColors.deepSpace,
        onSecondary: CyberpunkColors.deepSpace,
        onSurface: CyberpunkColors.textPrimary,
        onError: Colors.white,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: CyberpunkColors.surfaceDark,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.jetBrainsMono(
          fontSize: 16,
          fontWeight: FontWeight.bold,
          color: CyberpunkColors.textPrimary,
          letterSpacing: 0.5,
        ),
        iconTheme: const IconThemeData(color: CyberpunkColors.cyberCyan),
      ),
      dialogTheme: const DialogTheme(
        backgroundColor: CyberpunkColors.panelBg,
        elevation: 8,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(4)),
        ),
      ),
    );
  }
}
