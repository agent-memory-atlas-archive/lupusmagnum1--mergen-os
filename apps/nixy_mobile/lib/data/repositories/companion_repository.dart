import 'dart:async';
import '../models/approval_item.dart';
import '../models/chat_message.dart';
import '../models/companion_glance.dart';
import '../models/sse_event.dart';
import '../services/mergen_api_service.dart';
import '../services/sse_client.dart';
import 'approval_repository.dart';

class CompanionRepository {
  final MergenApiService _apiService;
  final ApprovalRepository _approvalRepo;
  SseClient? _sseClient;
  StreamSubscription<SseEvent>? _sseSub;

  final StreamController<CompanionGlance> _glanceController = StreamController<CompanionGlance>.broadcast();
  final StreamController<int?> _pingController = StreamController<int?>.broadcast();
  final StreamController<String> _statusMessageController = StreamController<String>.broadcast();

  CompanionGlance _currentGlance = const CompanionGlance();
  Timer? _heartbeatTimer;

  CompanionRepository({
    required MergenApiService apiService,
    required ApprovalRepository approvalRepo,
  })  : _apiService = apiService,
        _approvalRepo = approvalRepo;

  Stream<CompanionGlance> get glanceStream => _glanceController.stream;
  Stream<int?> get pingStream => _pingController.stream;
  Stream<String> get statusMessages => _statusMessageController.stream;
  CompanionGlance get currentGlance => _currentGlance;

  void startMonitoring() {
    _refreshGlance();
    _startSse();

    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 4), (_) async {
      final ping = await _apiService.getPingMs();
      _pingController.add(ping);
      _refreshGlance();
    });
  }

  void _startSse() {
    _sseSub?.cancel();
    _sseClient?.dispose();

    _sseClient = SseClient(
      baseUrl: _apiService.baseUrl,
      cookie: _apiService.sessionCookie,
    );
    _sseClient!.connect();

    _sseSub = _sseClient!.eventStream.listen((event) {
      _handleSseEvent(event);
    });
  }

  void _handleSseEvent(SseEvent event) {
    switch (event.event) {
      case 'approval:new':
      case 'approval':
        if (event.data.isNotEmpty) {
          final item = ApprovalItem.fromJson(event.data);
          _approvalRepo.onNewApproval(item);
          _statusMessageController.add('Yeni Onay İsteği: ${item.tool}');
        }
        break;
      case 'approval:resolved':
        final id = event.data['id']?.toString();
        if (id != null) {
          _approvalRepo.onApprovalResolved(id);
        }
        break;
      case 'agent:mood':
      case 'agent:status':
        final mood = event.data['mood']?.toString() ?? 'idle';
        final task = event.data['task']?.toString();
        _currentGlance = CompanionGlance(
          agentMood: mood,
          activeTask: task ?? _currentGlance.activeTask,
          mediaTitle: _currentGlance.mediaTitle,
          mediaArtist: _currentGlance.mediaArtist,
          mediaPlaying: _currentGlance.mediaPlaying,
          pendingApprovalsCount: _approvalRepo.currentApprovals.length,
        );
        _glanceController.add(_currentGlance);
        break;
      default:
        break;
    }
  }

  Future<void> _refreshGlance() async {
    final glance = await _apiService.getGlance();
    final approvals = await _approvalRepo.fetchApprovals();
    _currentGlance = CompanionGlance(
      agentMood: glance.agentMood,
      activeTask: glance.activeTask,
      mediaTitle: glance.mediaTitle,
      mediaArtist: glance.mediaArtist,
      mediaPlaying: glance.mediaPlaying,
      pendingApprovalsCount: approvals.length,
      workflowsRunToday: glance.workflowsRunToday,
      toolCallsToday: glance.toolCallsToday,
      errorsToday: glance.errorsToday,
      contentReadyToday: glance.contentReadyToday,
      killSwitch: glance.killSwitch,
      uptimeSec: glance.uptimeSec,
    );
    _glanceController.add(_currentGlance);
  }

  Future<Map<String, dynamic>> sendVoicePrompt(String prompt, {bool isVoice = true}) async {
    return await _apiService.sendCommand(prompt, isVoice: isVoice);
  }

  Future<List<ChatMessage>> fetchChatHistory({int limit = 50}) async {
    return await _apiService.getMessages(limit: limit);
  }

  Future<Map<String, dynamic>> sendChatMessage(String message) async {
    return await _apiService.sendCommand(message, isVoice: false);
  }

  Future<Map<String, dynamic>> transcribeVoice(String filePath) async {
    return await _apiService.transcribeAudio(filePath);
  }

  Future<String?> synthesizeSpeech(String text, {String lang = 'tr'}) async {
    return await _apiService.synthesizeSpeech(text, lang: lang);
  }

  Future<String?> sendQuick(String kind, String text, {String? when}) => _apiService.sendQuick(kind, text, when: when);

  Future<Map<String, dynamic>> getQuickGlance() => _apiService.getQuickGlance();

  Future<bool> controlMedia(String action) async {
    return await _apiService.sendMediaAction(action);
  }

  Future<Map<String, dynamic>> uploadSharedFiles(List<String> paths) async {
    return await _apiService.uploadAttachment(paths);
  }

  Future<Map<String, dynamic>> triggerAttachmentAction(
    String actionChip,
    List<Map<String, dynamic>> files,
  ) async {
    final tokens = files.map((f) => f['token']?.toString() ?? '').where((t) => t.isNotEmpty).join(' ');
    final cmd = tokens.isNotEmpty ? '$tokens $actionChip' : actionChip;
    return await _apiService.sendCommand(cmd);
  }

  void stopMonitoring() {
    _heartbeatTimer?.cancel();
    _sseSub?.cancel();
    _sseClient?.dispose();
  }

  void dispose() {
    stopMonitoring();
    _glanceController.close();
    _pingController.close();
    _statusMessageController.close();
  }
}
