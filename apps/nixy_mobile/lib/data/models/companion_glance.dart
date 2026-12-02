class CompanionGlance {
  final String agentMood; // 'idle', 'listen', 'work', 'happy', 'alert'
  final String? activeTask;
  final String? mediaTitle;
  final String? mediaArtist;
  final bool mediaPlaying;
  final int pendingApprovalsCount;
  final int workflowsRunToday;
  final int toolCallsToday;
  final int errorsToday;
  final int contentReadyToday;
  final bool killSwitch;
  final int? uptimeSec;

  const CompanionGlance({
    this.agentMood = 'idle',
    this.activeTask,
    this.mediaTitle,
    this.mediaArtist,
    this.mediaPlaying = false,
    this.pendingApprovalsCount = 0,
    this.workflowsRunToday = 0,
    this.toolCallsToday = 0,
    this.errorsToday = 0,
    this.contentReadyToday = 0,
    this.killSwitch = false,
    this.uptimeSec,
  });

  factory CompanionGlance.fromJson(Map<String, dynamic> json) {
    final today = json['today'] as Map<String, dynamic>? ?? {};
    final approvals = json['approvals'] as Map<String, dynamic>? ?? {};
    final media = json['media'] as Map<String, dynamic>? ?? {};

    int parseCount(dynamic val) {
      if (val is num) return val.toInt();
      if (val is String) return int.tryParse(val) ?? 0;
      return 0;
    }

    return CompanionGlance(
      agentMood: json['mood']?.toString() ?? json['agentMood']?.toString() ?? 'idle',
      activeTask: json['activeTask']?.toString() ?? json['task']?.toString(),
      mediaTitle: media['title']?.toString() ?? json['mediaTitle']?.toString(),
      mediaArtist: media['artist']?.toString() ?? json['mediaArtist']?.toString(),
      mediaPlaying: media['playing'] == true || json['mediaPlaying'] == true,
      pendingApprovalsCount: parseCount(approvals['pending'] ?? json['pendingApprovals']),
      workflowsRunToday: parseCount(today['workflowsRun']),
      toolCallsToday: parseCount(today['toolCalls']),
      errorsToday: parseCount(today['errors']),
      contentReadyToday: parseCount(today['contentReady']),
      killSwitch: json['killSwitch'] == true,
      uptimeSec: json['uptimeSec'] is num ? (json['uptimeSec'] as num).toInt() : (int.tryParse(json['uptimeSec']?.toString() ?? '')),
    );
  }

  Map<String, dynamic> toJson() => {
    'mood': agentMood,
    'activeTask': activeTask,
    'mediaTitle': mediaTitle,
    'mediaArtist': mediaArtist,
    'mediaPlaying': mediaPlaying,
    'pendingApprovalsCount': pendingApprovalsCount,
    'workflowsRunToday': workflowsRunToday,
    'toolCallsToday': toolCallsToday,
    'errorsToday': errorsToday,
    'contentReadyToday': contentReadyToday,
    'killSwitch': killSwitch,
    'uptimeSec': uptimeSec,
  };
}
