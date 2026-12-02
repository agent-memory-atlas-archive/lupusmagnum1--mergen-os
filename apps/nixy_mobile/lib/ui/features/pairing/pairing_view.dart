import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../core/theme.dart';
import '../../core/widgets/cyber_button.dart';
import '../../core/widgets/cyber_card.dart';
import '../../../data/repositories/pairing_repository.dart';

class PairingView extends StatefulWidget {
  final PairingRepository pairingRepo;
  final VoidCallback onPairedSuccess;

  const PairingView({
    super.key,
    required this.pairingRepo,
    required this.onPairedSuccess,
  });

  @override
  State<PairingView> createState() => _PairingViewState();
}

class _PairingViewState extends State<PairingView> with SingleTickerProviderStateMixin {
  bool _isManual = false;
  bool _isLoading = false;
  String? _errorMessage;
  final MobileScannerController _scannerController = MobileScannerController();

  final _codeController = TextEditingController();
  final _hostController = TextEditingController();
  final _portController = TextEditingController(text: '3000');
  final _deviceController = TextEditingController(text: 'Nixy Mobile');

  late AnimationController _scanLineController;

  @override
  void initState() {
    super.initState();
    _scanLineController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _scannerController.dispose();
    _scanLineController.dispose();
    _codeController.dispose();
    _hostController.dispose();
    _portController.dispose();
    _deviceController.dispose();
    super.dispose();
  }

  Future<void> _handleBarcode(BarcodeCapture capture) async {
    if (_isLoading) return;
    final barcodes = capture.barcodes;
    if (barcodes.isEmpty) return;

    final rawValue = barcodes.first.rawValue;
    if (rawValue == null || rawValue.isEmpty) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    HapticFeedback.heavyImpact();

    final success = await widget.pairingRepo.pairWithQr(rawValue);
    if (mounted) {
      if (success) {
        widget.onPairedSuccess();
      } else {
        setState(() {
          _isLoading = false;
          _errorMessage = "Eşleştirme başarısız. Telefon ve bilgisayarın aynı ağda (Wi-Fi veya Tailscale) olduğunu ve Mergen'in açık olduğunu kontrol edin.";
        });
      }
    }
  }

  Future<void> _handleManualPair() async {
    final code = _codeController.text.trim();
    final host = _hostController.text.trim();
    final port = int.tryParse(_portController.text.trim()) ?? 3000;

    if (code.isEmpty || host.isEmpty) {
      setState(() => _errorMessage = 'Lütfen eşleştirme kodunu ve sunucu IP adresini girin.');
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    final success = await widget.pairingRepo.pairWithCode(
      code: code,
      host: host,
      port: port,
      deviceName: _deviceController.text.trim(),
    );

    if (mounted) {
      if (success) {
        widget.onPairedSuccess();
      } else {
        setState(() {
          _isLoading = false;
          _errorMessage = 'Bağlantı kurulamadı ($host:$port). Kod süresi dolmuş veya IP ulaşılamıyor olabilir.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: CyberpunkColors.deepSpace,
      appBar: AppBar(
        title: Text(
          'EŞLEŞTİRME // PAIRING',
          style: GoogleFonts.jetBrainsMono(
            fontSize: 14,
            fontWeight: FontWeight.bold,
            letterSpacing: 1.2,
            color: CyberpunkColors.cyberCyan,
          ),
        ),
        actions: [
          IconButton(
            icon: Icon(
              _isManual ? Icons.qr_code_scanner : Icons.keyboard,
              color: CyberpunkColors.cyberCyan,
            ),
            tooltip: _isManual ? 'QR Tara' : 'Manuel Giriş',
            onPressed: () => setState(() => _isManual = !_isManual),
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'MERGEN OS UZAK HUD BAĞLANTISI',
                style: GoogleFonts.jetBrainsMono(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  color: CyberpunkColors.textMuted,
                  letterSpacing: 1.0,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Masaüstünde /remote sayfasını açın veya çentiğe sağ tıklayıp "Telefondan Erişim (QR)" seçin.',
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: CyberpunkColors.textPrimary,
                ),
              ),
              const SizedBox(height: 20),

              if (_errorMessage != null) ...[
                CyberCard(
                  borderColor: CyberpunkColors.cyberCrimson,
                  backgroundColor: CyberpunkColors.cyberCrimson.withOpacity(0.12),
                  padding: const EdgeInsets.all(12),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline, color: CyberpunkColors.cyberCrimson, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _errorMessage!,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            color: CyberpunkColors.cyberCrimson,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],

              Expanded(
                child: _isManual ? _buildManualForm() : _buildScannerView(),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildScannerView() {
    return Center(
      child: AspectRatio(
        aspectRatio: 1.0,
        child: CyberCard(
          borderColor: CyberpunkColors.cyberCyan,
          padding: EdgeInsets.zero,
          hasGlow: true,
          child: Stack(
            fit: StackFit.expand,
            children: [
              MobileScanner(
                controller: _scannerController,
                onDetect: _handleBarcode,
              ),

              // Cyber Viewfinder Grid & Corner Accents
              CustomPaint(
                painter: _ViewfinderOverlayPainter(),
              ),

              // Animated Scanning Line
              AnimatedBuilder(
                animation: _scanLineController,
                builder: (context, child) {
                  return FractionallySizedBox(
                    alignment: Alignment(0, -1.0 + (_scanLineController.value * 2.0)),
                    heightFactor: 0.04,
                    widthFactor: 0.88,
                    child: Container(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [
                            CyberpunkColors.cyberCyan.withOpacity(0.0),
                            CyberpunkColors.cyberCyan,
                            CyberpunkColors.cyberCyan.withOpacity(0.0),
                          ],
                        ),
                        boxShadow: CyberpunkColors.cyanGlow(radius: 8),
                      ),
                    ),
                  );
                },
              ),

              if (_isLoading)
                Container(
                  color: CyberpunkColors.deepSpace.withOpacity(0.85),
                  child: const Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CircularProgressIndicator(color: CyberpunkColors.cyberCyan),
                        SizedBox(height: 16),
                        Text(
                          'KOD DOĞRULANIYOR...',
                          style: TextStyle(
                            fontFamily: 'JetBrains Mono',
                            fontSize: 12,
                            color: CyberpunkColors.cyberCyan,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildManualForm() {
    return SingleChildScrollView(
      child: CyberCard(
        borderColor: CyberpunkColors.border,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _buildTextField(
              controller: _codeController,
              label: 'EŞLEŞTİRME KODU (8 KARAKTER)',
              hint: 'Örn: A8K2M9X1',
              textAllCaps: true,
              prefixIcon: Icons.key,
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  flex: 3,
                  child: _buildTextField(
                    controller: _hostController,
                    label: 'SUNUCU IP / HOST',
                    hint: 'Örn: 192.168.111.2',
                    prefixIcon: Icons.lan,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: _buildTextField(
                    controller: _portController,
                    label: 'PORT',
                    hint: '3000',
                    prefixIcon: Icons.numbers,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            _buildTextField(
              controller: _deviceController,
              label: 'CİHAZ ADI',
              hint: 'Nixy Mobile',
              prefixIcon: Icons.phone_android,
            ),
            const SizedBox(height: 24),
            CyberButton(
              text: 'BAĞLANTIYI BAŞLAT',
              icon: Icons.link,
              variant: CyberButtonVariant.primary,
              isLoading: _isLoading,
              onPressed: _handleManualPair,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTextField({
    required TextEditingController controller,
    required String label,
    required String hint,
    IconData? prefixIcon,
    bool textAllCaps = false,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: GoogleFonts.jetBrainsMono(
            fontSize: 10,
            fontWeight: FontWeight.bold,
            color: CyberpunkColors.textMuted,
            letterSpacing: 0.8,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          textCapitalization: textAllCaps ? TextCapitalization.characters : TextCapitalization.none,
          style: GoogleFonts.jetBrainsMono(
            fontSize: 13,
            color: CyberpunkColors.textPrimary,
          ),
          decoration: InputDecoration(
            isDense: true,
            hintText: hint,
            hintStyle: GoogleFonts.jetBrainsMono(
              fontSize: 12,
              color: CyberpunkColors.textFaint,
            ),
            prefixIcon: prefixIcon != null ? Icon(prefixIcon, size: 16, color: CyberpunkColors.cyberCyan) : null,
            filled: true,
            fillColor: CyberpunkColors.surfaceDark,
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
      ],
    );
  }
}

class _ViewfinderOverlayPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = CyberpunkColors.cyberCyan
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5;

    const cornerLength = 24.0;
    const margin = 16.0;
    final w = size.width - margin;
    final h = size.height - margin;

    // Top-Left
    canvas.drawLine(const Offset(margin, margin), const Offset(margin + cornerLength, margin), paint);
    canvas.drawLine(const Offset(margin, margin), const Offset(margin, margin + cornerLength), paint);

    // Top-Right
    canvas.drawLine(Offset(w, margin), Offset(w - cornerLength, margin), paint);
    canvas.drawLine(Offset(w, margin), Offset(w, margin + cornerLength), paint);

    // Bottom-Left
    canvas.drawLine(Offset(margin, h), Offset(margin + cornerLength, h), paint);
    canvas.drawLine(Offset(margin, h), Offset(margin, h - cornerLength), paint);

    // Bottom-Right
    canvas.drawLine(Offset(w, h), Offset(w - cornerLength, h), paint);
    canvas.drawLine(Offset(w, h), Offset(w, h - cornerLength), paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
