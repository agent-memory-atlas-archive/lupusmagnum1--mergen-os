import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:receive_sharing_intent/receive_sharing_intent.dart';
import 'data/repositories/approval_repository.dart';
import 'data/repositories/companion_repository.dart';
import 'data/repositories/pairing_repository.dart';
import 'data/services/audio_service.dart';
import 'data/services/biometric_service.dart';
import 'data/services/mergen_api_service.dart';
import 'data/services/secure_storage_service.dart';
import 'ui/core/theme.dart';
import 'ui/features/home/home_view.dart';
import 'ui/features/media/media_share_sheet.dart';
import 'ui/features/pairing/pairing_view.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Cyberpunk dark system chrome
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: CyberpunkColors.deepSpace,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  // Initialize service locator / singletons
  final secureStorage = SecureStorageService();
  final apiService = MergenApiService(storage: secureStorage);
  await apiService.initFromStorage();

  final pairingRepo = PairingRepository(
    apiService: apiService,
    storage: secureStorage,
  );

  final approvalRepo = ApprovalRepository(apiService: apiService);
  final companionRepo = CompanionRepository(
    apiService: apiService,
    approvalRepo: approvalRepo,
  );

  final biometricService = BiometricService();
  final audioService = AudioService();

  runApp(NixyMobileApp(
    apiService: apiService,
    pairingRepo: pairingRepo,
    approvalRepo: approvalRepo,
    companionRepo: companionRepo,
    biometricService: biometricService,
    audioService: audioService,
  ));
}

class NixyMobileApp extends StatefulWidget {
  final MergenApiService apiService;
  final PairingRepository pairingRepo;
  final ApprovalRepository approvalRepo;
  final CompanionRepository companionRepo;
  final BiometricService biometricService;
  final AudioService audioService;

  const NixyMobileApp({
    super.key,
    required this.apiService,
    required this.pairingRepo,
    required this.approvalRepo,
    required this.companionRepo,
    required this.biometricService,
    required this.audioService,
  });

  @override
  State<NixyMobileApp> createState() => _NixyMobileAppState();
}

class _NixyMobileAppState extends State<NixyMobileApp> {
  bool _isCheckingAuth = true;
  bool _isAuthenticated = false;
  StreamSubscription? _intentSub;
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    _checkInitialAuth();
    _initSharingIntent();
  }

  Future<void> _checkInitialAuth() async {
    final session = await widget.pairingRepo.getSavedSession();
    if (session != null) {
      final isAuth = await widget.pairingRepo.verifyConnection();
      if (mounted) {
        setState(() {
          _isAuthenticated = isAuth;
          _isCheckingAuth = false;
        });
      }
    } else {
      if (mounted) {
        setState(() {
          _isAuthenticated = false;
          _isCheckingAuth = false;
        });
      }
    }
  }

  void _initSharingIntent() {
    // Listen to media shared while app is in memory
    _intentSub = ReceiveSharingIntent.instance.getMediaStream().listen((files) {
      if (files.isNotEmpty) {
        _handleSharedFiles(files.map((f) => f.path).toList());
      }
    });

    // Handle media shared to closed app
    ReceiveSharingIntent.instance.getInitialMedia().then((files) {
      if (files.isNotEmpty) {
        _handleSharedFiles(files.map((f) => f.path).toList());
      }
    });
  }

  void _handleSharedFiles(List<String> paths) {
    final context = _navigatorKey.currentContext;
    if (context != null) {
      showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => MediaShareSheet(
          filePaths: paths,
          onUpload: (uploadPaths) => widget.companionRepo.uploadSharedFiles(uploadPaths),
          onTriggerAction: (actionChip, files) => widget.companionRepo.triggerAttachmentAction(actionChip, files),
        ),
      );
    }
  }

  @override
  void dispose() {
    _intentSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _navigatorKey,
      title: 'Nixy - MERGEN OS Companion',
      debugShowCheckedModeBanner: false,
      theme: CyberpunkTheme.darkTheme,
      home: _isCheckingAuth
          ? const Scaffold(
              backgroundColor: CyberpunkColors.deepSpace,
              body: Center(
                child: CircularProgressIndicator(color: CyberpunkColors.cyberCyan),
              ),
            )
          : (_isAuthenticated
              ? HomeView(
                  companionRepo: widget.companionRepo,
                  approvalRepo: widget.approvalRepo,
                  pairingRepo: widget.pairingRepo,
                  biometricService: widget.biometricService,
                  audioService: widget.audioService,
                  onDisconnect: () async {
                    await widget.pairingRepo.disconnect();
                    setState(() => _isAuthenticated = false);
                  },
                )
              : PairingView(
                  pairingRepo: widget.pairingRepo,
                  onPairedSuccess: () {
                    setState(() => _isAuthenticated = true);
                  },
                )),
    );
  }
}
