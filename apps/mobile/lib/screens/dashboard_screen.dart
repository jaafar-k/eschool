import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/assignment_due_meta.dart';
import 'assignment_detail_screen.dart';

class StudentDashboard extends StatelessWidget {
  const StudentDashboard({
    super.key,
    required this.focus,
    required this.onToggle,
    required this.onRefresh,
    this.userId,
    this.childId,
    this.role = 'STUDENT',
  });

  final Map<String, dynamic>? focus;
  final Future<void> Function(Map<String, dynamic>) onToggle;
  final Future<void> Function() onRefresh;
  final String? userId;
  final String? childId;
  final String role;

  Future<void> _open(BuildContext context, Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: role,
          userId: userId,
          childId: childId,
          canEdit: false,
          onChanged: onRefresh,
        ),
      ),
    );
    await onRefresh();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (focus == null) {
      return Center(
        child: EmptyHint(l10n.nothingToShow, icon: Icons.inbox_outlined),
      );
    }
    final tomorrow =
        (focus!['tomorrow'] as List).cast<Map<String, dynamic>>();
    final thisWeek =
        (focus!['thisWeek'] as List).cast<Map<String, dynamic>>();
    final tests =
        (focus!['upcomingTests'] as List).cast<Map<String, dynamic>>();

    return RefreshIndicator(
      color: Theme.of(context).colorScheme.primary,
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(0, AppSpace.md, 0, AppSpace.lg),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
            child: SectionHeader(
              l10n.tomorrowHighlight,
              count: tomorrow.isEmpty ? null : tomorrow.length,
            ),
          ),
          if (tomorrow.isEmpty)
            EmptyHint(
              l10n.nothingDueTomorrow,
              icon: Icons.event_available_outlined,
            )
          else
            ...tomorrow.map(
              (item) => _AssignmentTile(
                item: item,
                onToggle: onToggle,
                onOpen: () => _open(context, item),
                showDone: true,
              ),
            ),
          if (thisWeek.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.section,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(l10n.thisWeek, count: thisWeek.length),
            ),
            ...thisWeek.take(5).map(
                  (item) => _AssignmentTile(
                    item: item,
                    onToggle: onToggle,
                    onOpen: () => _open(context, item),
                    showDone: true,
                  ),
                ),
          ],
          if (tests.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.section,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(l10n.upcomingTests, count: tests.length),
            ),
            ...tests.take(4).map(
                  (item) => _AssignmentTile(
                    item: item,
                    onToggle: onToggle,
                    onOpen: () => _open(context, item),
                    showDone: true,
                  ),
                ),
          ],
        ],
      ),
    );
  }
}

class TeacherDashboard extends StatelessWidget {
  const TeacherDashboard({
    super.key,
    required this.focus,
    required this.onRefresh,
    this.userId,
  });

  final Map<String, dynamic>? focus;
  final Future<void> Function() onRefresh;
  final String? userId;

  Future<void> _open(BuildContext context, Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: 'TEACHER',
          userId: userId,
          canEdit: true,
          onChanged: onRefresh,
        ),
      ),
    );
    await onRefresh();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final tomorrow = focus == null
        ? <Map<String, dynamic>>[]
        : (focus!['tomorrow'] as List).cast<Map<String, dynamic>>();
    final thisWeek = focus == null
        ? <Map<String, dynamic>>[]
        : (focus!['thisWeek'] as List).cast<Map<String, dynamic>>();
    final tests = focus == null
        ? <Map<String, dynamic>>[]
        : (focus!['upcomingTests'] as List).cast<Map<String, dynamic>>();

    return RefreshIndicator(
      color: Theme.of(context).colorScheme.primary,
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(0, AppSpace.md, 0, AppSpace.lg),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
            child: SectionHeader(
              l10n.tomorrowHighlight,
              count: tomorrow.isEmpty ? null : tomorrow.length,
            ),
          ),
          if (tomorrow.isEmpty)
            EmptyHint(
              l10n.nothingDueTomorrow,
              icon: Icons.event_available_outlined,
            )
          else
            ...tomorrow.map(
              (item) => _AssignmentTile(
                item: item,
                showDone: false,
                onOpen: () => _open(context, item),
              ),
            ),
          if (thisWeek.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.section,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(l10n.thisWeek, count: thisWeek.length),
            ),
            ...thisWeek.take(5).map(
                  (item) => _AssignmentTile(
                    item: item,
                    showDone: false,
                    onOpen: () => _open(context, item),
                  ),
                ),
          ],
          if (tests.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.section,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(l10n.upcomingTests, count: tests.length),
            ),
            ...tests.take(4).map(
                  (item) => _AssignmentTile(
                    item: item,
                    showDone: false,
                    onOpen: () => _open(context, item),
                  ),
                ),
          ],
        ],
      ),
    );
  }
}

class _AssignmentTile extends StatelessWidget {
  const _AssignmentTile({
    required this.item,
    this.onToggle,
    this.onOpen,
    this.showDone = false,
  });

  final Map<String, dynamic> item;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final VoidCallback? onOpen;
  final bool showDone;

  @override
  Widget build(BuildContext context) {
    final done = item['done'] == true;
    final subject = item['subject'] as String? ?? '';
    final color = AppColors.forSubject(subject);
    final isTest = (item['type'] as String?) == 'TEST';

    return DenseListRow(
      accent: color,
      onTap: onOpen,
      child: Row(
        children: [
          if (showDone)
            Padding(
              padding: const EdgeInsets.only(right: AppSpace.md),
              child: IconButton(
                visualDensity: VisualDensity.compact,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                icon: Icon(
                  done
                      ? Icons.check_circle_rounded
                      : Icons.radio_button_unchecked,
                  size: 22,
                  color: done ? AppColors.leaf : context.mutedInk,
                ),
                onPressed:
                    onToggle == null ? null : () => onToggle!(item),
              ),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        item['title'] as String,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w600,
                          decoration:
                              done ? TextDecoration.lineThrough : null,
                          color: done ? context.mutedInk : context.ink,
                        ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (isTest)
                      Padding(
                        padding: const EdgeInsets.only(left: AppSpace.sm),
                        child: Icon(
                          Icons.quiz_outlined,
                          size: 16,
                          color: context.mutedInk,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 2),
                AssignmentDueMeta(
                  dueAt: item['dueAt'] as String,
                  subject: subject,
                  style: TextStyle(
                    fontSize: 12,
                    color: context.mutedInk,
                    height: 1.25,
                  ),
                ),
              ],
            ),
          ),
          if (onOpen != null)
            Icon(Icons.chevron_right_rounded, size: 20, color: context.mutedInk),
        ],
      ),
    );
  }
}
