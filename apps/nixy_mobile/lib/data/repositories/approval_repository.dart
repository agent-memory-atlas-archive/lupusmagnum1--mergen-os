import 'dart:async';
import '../models/approval_item.dart';
import '../services/mergen_api_service.dart';

class ApprovalRepository {
  final MergenApiService _apiService;
  final StreamController<List<ApprovalItem>> _approvalsController = StreamController<List<ApprovalItem>>.broadcast();
  List<ApprovalItem> _cachedApprovals = [];

  ApprovalRepository({required MergenApiService apiService})
      : _apiService = apiService;

  Stream<List<ApprovalItem>> get approvalsStream => _approvalsController.stream;
  List<ApprovalItem> get currentApprovals => List.unmodifiable(_cachedApprovals);

  Future<List<ApprovalItem>> fetchApprovals() async {
    final list = await _apiService.getApprovals();
    _cachedApprovals = list;
    _approvalsController.add(_cachedApprovals);
    return list;
  }

  Future<bool> decide(String id, bool approved) async {
    final action = approved ? 'approve' : 'reject';
    final success = await _apiService.decideApproval(id, action);
    if (success) {
      _cachedApprovals.removeWhere((item) => item.id == id);
      _approvalsController.add(_cachedApprovals);
    }
    return success;
  }

  void onNewApproval(ApprovalItem item) {
    if (!_cachedApprovals.any((a) => a.id == item.id)) {
      _cachedApprovals.insert(0, item);
      _approvalsController.add(_cachedApprovals);
    }
  }

  void onApprovalResolved(String id) {
    _cachedApprovals.removeWhere((item) => item.id == id);
    _approvalsController.add(_cachedApprovals);
  }

  void dispose() {
    _approvalsController.close();
  }
}
