import 'package:flutter/material.dart';
import '../main.dart';
import '../theme.dart';

/// Subject · calendar icon + date (replaces localized "Due" / الاستحقاق text).
class AssignmentDueMeta extends StatelessWidget {
  const AssignmentDueMeta({
    super.key,
    required this.dueAt,
    this.subject,
    this.style,
  });

  final String dueAt;
  final String? subject;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final muted = context.mutedInk;
    final base = style ??
        TextStyle(
          fontSize: 12,
          color: muted,
          height: 1.25,
        );
    final date = formatDue(dueAt);
    final trimmed = subject?.trim();
    final hasSubject = trimmed != null && trimmed.isNotEmpty;
    final iconSize = (base.fontSize ?? 13) * 0.95;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        if (hasSubject) ...[
          Flexible(
            child: Text(
              trimmed,
              style: base,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          Text(' · ', style: base),
        ],
        Icon(Icons.calendar_today_rounded, size: iconSize, color: muted),
        const SizedBox(width: 4),
        Text(date, style: base, maxLines: 1),
      ],
    );
  }
}
