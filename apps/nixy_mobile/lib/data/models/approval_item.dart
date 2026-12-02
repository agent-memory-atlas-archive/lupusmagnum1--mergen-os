enum ApprovalRiskTier {
  read,
  internal,
  write,
  critical,
}

class ApprovalItem {
  final String id;
  final String tool;
  final String reason;
  final String? diff;
  final String status;
  final bool twoStep;
  final ApprovalRiskTier riskTier;
  final DateTime? timestamp;

  const ApprovalItem({
    required this.id,
    required this.tool,
    required this.reason,
    this.diff,
    this.status = 'pending',
    this.twoStep = false,
    this.riskTier = ApprovalRiskTier.write,
    this.timestamp,
  });

  factory ApprovalItem.fromJson(Map<String, dynamic> json) {
    // Deduce risk tier from tool name or explicit payload
    final toolStr = (json['tool'] ?? '').toString().toLowerCase();
    ApprovalRiskTier tier = ApprovalRiskTier.write;
    if (json['riskTier'] != null) {
      final r = json['riskTier'].toString().toLowerCase();
      if (r == 'critical' || r == 'crit') {
        tier = ApprovalRiskTier.critical;
      } else if (r == 'read') {
        tier = ApprovalRiskTier.read;
      } else if (r == 'internal') {
        tier = ApprovalRiskTier.internal;
      }
    } else {
      if (toolStr.contains('rm') || toolStr.contains('delete') || toolStr.contains('trade') || toolStr.contains('publish') || toolStr.contains('drop')) {
        tier = ApprovalRiskTier.critical;
      } else if (toolStr.contains('read') || toolStr.contains('get') || toolStr.contains('fetch')) {
        tier = ApprovalRiskTier.read;
      }
    }

    final two = json['twoStep'] == true || (json['two'] == true) || (json['twoStep'] != false && tier == ApprovalRiskTier.critical);

    DateTime? ts;
    if (json['ts'] != null) {
      if (json['ts'] is num) {
        ts = DateTime.fromMillisecondsSinceEpoch((json['ts'] as num).toInt());
      } else {
        ts = DateTime.tryParse(json['ts'].toString());
      }
    }

    return ApprovalItem(
      id: json['id']?.toString() ?? '',
      tool: json['tool']?.toString() ?? 'unknown_tool',
      reason: json['reason']?.toString() ?? '',
      diff: json['diff']?.toString() ?? json['details']?.toString(),
      status: json['status']?.toString() ?? 'pending',
      twoStep: two,
      riskTier: tier,
      timestamp: ts,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'tool': tool,
    'reason': reason,
    'diff': diff,
    'status': status,
    'twoStep': twoStep,
    'riskTier': riskTier.name,
    'ts': timestamp?.toIso8601String(),
  };

  ApprovalItem copyWith({
    String? id,
    String? tool,
    String? reason,
    String? diff,
    String? status,
    bool? twoStep,
    ApprovalRiskTier? riskTier,
    DateTime? timestamp,
  }) {
    return ApprovalItem(
      id: id ?? this.id,
      tool: tool ?? this.tool,
      reason: reason ?? this.reason,
      diff: diff ?? this.diff,
      status: status ?? this.status,
      twoStep: twoStep ?? this.twoStep,
      riskTier: riskTier ?? this.riskTier,
      timestamp: timestamp ?? this.timestamp,
    );
  }
}
