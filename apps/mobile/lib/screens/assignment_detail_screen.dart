import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/assignment_due_meta.dart';
import '../widgets/attachments_panel.dart';
import '../widgets/comments_panel.dart';
import '../widgets/list_search_bar.dart';

class AssignmentDetailScreen extends StatefulWidget {
  const AssignmentDetailScreen({
    super.key,
    required this.assignmentId,
    required this.role,
    this.userId,
    this.childId,
    this.canEdit = false,
    this.onChanged,
  });

  final String assignmentId;
  final String role;
  final String? userId;
  final String? childId;
  final bool canEdit;
  final VoidCallback? onChanged;

  @override
  State<AssignmentDetailScreen> createState() => _AssignmentDetailScreenState();
}

class _AssignmentDetailScreenState extends State<AssignmentDetailScreen> {
  Map<String, dynamic>? assignment;
  List<Map<String, dynamic>> studentStatuses = [];
  bool loading = true;
  String? error;
  String studentQuery = '';

  bool get isStudentLike =>
      widget.role == 'STUDENT' || widget.role == 'PARENT';

  bool get isTeacherLike =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final q = widget.childId != null ? '?childId=${widget.childId}' : '';
      assignment = await api.get('/assignments/${widget.assignmentId}$q')
          as Map<String, dynamic>;
      if (isTeacherLike) {
        final list = await api.get(
          '/assignments/${widget.assignmentId}/students',
        ) as List<dynamic>;
        studentStatuses = list.cast<Map<String, dynamic>>();
      }
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _toggleDone() async {
    final a = assignment!;
    final done = !(a['done'] == true);
    final body = <String, dynamic>{'done': done};
    if (widget.childId != null) body['studentId'] = widget.childId;
    await api.patch('/assignments/${a['id']}/completion', body);
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _edit() async {
    final l10n = AppLocalizations.of(context)!;
    final a = assignment!;
    final titleCtrl = TextEditingController(text: a['title'] as String? ?? '');
    final descCtrl =
        TextEditingController(text: a['description'] as String? ?? '');
    final subjectCtrl =
        TextEditingController(text: a['subject'] as String? ?? '');
    final minsCtrl = TextEditingController(
      text: a['expectedMinutes'] != null ? '${a['expectedMinutes']}' : '',
    );
    DateTime due = DateTime.tryParse(a['dueAt'] as String? ?? '')?.toLocal() ??
        DateTime.now().add(const Duration(days: 1));

    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) {
        return Padding(
          padding: EdgeInsets.only(
            left: AppSpace.section,
            right: AppSpace.section,
            top: AppSpace.section,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + AppSpace.section,
          ),
          child: StatefulBuilder(
            builder: (context, setModal) {
              return SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(l10n.editAssignment,
                        style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: AppSpace.md),
                    TextField(
                      controller: titleCtrl,
                      decoration: InputDecoration(labelText: l10n.title),
                    ),
                    TextField(
                      controller: subjectCtrl,
                      decoration: InputDecoration(labelText: l10n.subject),
                    ),
                    TextField(
                      controller: descCtrl,
                      decoration:
                          InputDecoration(labelText: l10n.descriptionLabel),
                      maxLines: 2,
                    ),
                    TextField(
                      controller: minsCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: l10n.expectedMinutes,
                        hintText: l10n.expectedMinutesHint,
                      ),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(l10n.dueDate),
                      subtitle: Text(formatDue(due.toUtc().toIso8601String())),
                      trailing: const Icon(Icons.calendar_today_outlined),
                      onTap: () async {
                        final picked = await showDatePicker(
                          context: context,
                          initialDate: due,
                          firstDate: DateTime(2020),
                          lastDate: DateTime(2100),
                        );
                        if (picked != null) {
                          setModal(() => due = picked);
                        }
                      },
                    ),
                    FilledButton(
                      onPressed: () => Navigator.pop(ctx, true),
                      child: Text(l10n.save),
                    ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );
    if (ok != true) return;
    final dueUtc = DateTime.utc(due.year, due.month, due.day, 12);
    final mins = int.tryParse(minsCtrl.text.trim());
    await api.patch('/assignments/${a['id']}', {
      'title': titleCtrl.text.trim(),
      'subject': subjectCtrl.text.trim(),
      'description': descCtrl.text.trim(),
      'dueAt': dueUtc.toIso8601String(),
      'expectedMinutes': mins != null && mins > 0 ? mins : null,
    });
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _addStep() async {
    final l10n = AppLocalizations.of(context)!;
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.addStep),
        content: TextField(
          controller: ctrl,
          decoration: InputDecoration(hintText: l10n.stepHint),
          maxLines: 3,
          autofocus: true,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;
    await api.post('/assignments/${widget.assignmentId}/steps', {
      'body': ctrl.text.trim(),
    });
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _editStep(Map<String, dynamic> step) async {
    final l10n = AppLocalizations.of(context)!;
    final ctrl = TextEditingController(text: step['body'] as String? ?? '');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.editStep),
        content: TextField(
          controller: ctrl,
          decoration: InputDecoration(hintText: l10n.stepHint),
          maxLines: 3,
          autofocus: true,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;
    await api.patch('/assignments/steps/${step['id']}', {
      'body': ctrl.text.trim(),
    });
    await _load();
  }

  Future<void> _deleteStep(String id) async {
    await api.delete('/assignments/steps/$id');
    await _load();
    widget.onChanged?.call();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (loading) {
      return Scaffold(
        appBar: AppBar(title: Text(l10n.assignment)),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (error != null || assignment == null) {
      return Scaffold(
        appBar: AppBar(title: Text(l10n.assignment)),
        body: Center(
          child: Text(error ?? l10n.nothingToShow,
              style: const TextStyle(color: AppColors.coral)),
        ),
      );
    }

    final a = assignment!;
    final done = a['done'] == true;
    final submissionId = a['submissionId'] as String?;
    final color = AppColors.forSubject(a['subject'] as String? ?? '');
    final expected = a['expectedMinutes'] as int?;
    final steps =
        ((a['steps'] as List?) ?? []).cast<Map<String, dynamic>>();
    final finished = studentStatuses.where((s) => s['done'] == true).length;
    final filteredStatuses = studentStatuses.where((row) {
      final s = row['student'] as Map?;
      final name = '${s?['firstName'] ?? ''} ${s?['lastName'] ?? ''}';
      return matchesSearch(studentQuery, [name, s?['email'] as String?]);
    }).toList();

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: Text(a['title'] as String? ?? l10n.assignment),
        actions: [
          if (widget.canEdit)
            IconButton(
              icon: const Icon(Icons.edit_outlined),
              onPressed: _edit,
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: AppSpace.lg),
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  a['subject'] as String? ?? '',
                  style: TextStyle(
                    color: color,
                    fontWeight: FontWeight.w600,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                AssignmentDueMeta(
                  dueAt: a['dueAt'] as String,
                  style: TextStyle(fontSize: 13, color: context.mutedInk),
                ),
                if (expected != null && expected > 0) ...[
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(Icons.schedule_outlined,
                          size: 16, color: context.mutedInk),
                      const SizedBox(width: 6),
                      Text(
                        l10n.expectedTimeLabel(
                          formatExpectedMinutes(expected),
                        ),
                        style: TextStyle(
                          fontSize: 13,
                          color: context.mutedInk,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ],
                if ((a['description'] as String?)?.isNotEmpty == true) ...[
                  const SizedBox(height: AppSpace.md),
                  Text(
                    a['description'] as String,
                    style: const TextStyle(fontSize: 13.5, height: 1.4),
                  ),
                ],
                if (isStudentLike) ...[
                  const SizedBox(height: AppSpace.md),
                  OutlinedButton.icon(
                    onPressed: _toggleDone,
                    icon: Icon(
                      done
                          ? Icons.check_circle_rounded
                          : Icons.radio_button_unchecked,
                    ),
                    label: Text(done ? l10n.done : l10n.markDone),
                  ),
                ],
              ],
            ),
          ),
          if (widget.canEdit || steps.isNotEmpty) ...[
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                0,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: SectionHeader(
                      l10n.steps,
                      count: steps.isEmpty ? null : steps.length,
                    ),
                  ),
                  if (widget.canEdit)
                    TextButton.icon(
                      onPressed: _addStep,
                      icon: const Icon(Icons.add, size: 18),
                      label: Text(l10n.addStep),
                    ),
                ],
              ),
            ),
            if (steps.isEmpty)
              EmptyHint(l10n.noSteps, icon: Icons.format_list_numbered)
            else
              ...steps.asMap().entries.map((e) {
                final i = e.key;
                final step = e.value;
                final atts = ((step['attachments'] as List?) ?? [])
                    .cast<Map<String, dynamic>>();
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpace.sm),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      DenseListRow(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            CircleAvatar(
                              radius: 12,
                              backgroundColor: Theme.of(context)
                                  .colorScheme
                                  .primary
                                  .withValues(alpha: 0.15),
                              child: Text(
                                '${i + 1}',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: Theme.of(context).colorScheme.primary,
                                ),
                              ),
                            ),
                            const SizedBox(width: AppSpace.md),
                            Expanded(
                              child: Text(
                                step['body'] as String? ?? '',
                                style: const TextStyle(
                                  fontSize: 14,
                                  height: 1.35,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ),
                            if (widget.canEdit) ...[
                              IconButton(
                                icon: const Icon(Icons.edit_outlined, size: 18),
                                onPressed: () => _editStep(step),
                              ),
                              IconButton(
                                icon: const Icon(Icons.delete_outline, size: 18),
                                color: AppColors.coral,
                                onPressed: () =>
                                    _deleteStep(step['id'] as String),
                              ),
                            ],
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsetsDirectional.only(start: 12),
                        child: AttachmentsPanel(
                          key: ValueKey('step-${step['id']}-${atts.length}'),
                          targetType: 'STEP',
                          targetId: step['id'] as String,
                          canUpload: widget.canEdit,
                          canDelete: widget.canEdit,
                          compact: true,
                          initialItems: atts,
                          onUploaded: _load,
                        ),
                      ),
                    ],
                  ),
                );
              }),
          ],
          AttachmentsPanel(
            targetType: 'ASSIGNMENT',
            targetId: a['id'] as String,
            canUpload: widget.canEdit,
            canDelete: widget.canEdit,
            hideWhenEmpty: !widget.canEdit,
            showTopDivider: true,
          ),
          if (isStudentLike) ...[
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(l10n.mySubmission),
            ),
            AttachmentsPanel(
              key: ValueKey(submissionId ?? 'new-sub'),
              targetType: 'SUBMISSION',
              targetId: submissionId,
              assignmentId: a['id'] as String,
              studentId: widget.childId,
              canUpload: true,
              canDelete: true,
              onUploaded: _load,
            ),
          ],
          if (isTeacherLike) ...[
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                0,
              ),
              child: SectionHeader(
                l10n.studentStatus,
                count: studentStatuses.isEmpty ? null : finished,
              ),
            ),
            if (studentStatuses.isNotEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
                child: Text(
                  l10n.finishedOfTotal(finished, studentStatuses.length),
                  style: TextStyle(fontSize: 12, color: context.mutedInk),
                ),
              ),
            ListSearchBar(
              value: studentQuery,
              onChanged: (v) => setState(() => studentQuery = v),
              hint: l10n.searchStudents,
            ),
            if (filteredStatuses.isEmpty)
              EmptyHint(l10n.noStudents, icon: Icons.people_outline)
            else
              ...filteredStatuses.map((row) {
                final s = row['student'] as Map<String, dynamic>;
                final name = '${s['firstName']} ${s['lastName']}';
                final isDone = row['done'] == true;
                return DenseListRow(
                  child: Row(
                    children: [
                      Icon(
                        isDone
                            ? Icons.check_circle_rounded
                            : Icons.radio_button_unchecked,
                        size: 22,
                        color: isDone ? AppColors.leaf : context.mutedInk,
                      ),
                      const SizedBox(width: AppSpace.md),
                      Expanded(
                        child: Text(
                          name,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      Text(
                        isDone ? l10n.done : l10n.notDone,
                        style: TextStyle(
                          fontSize: 12,
                          color: isDone ? AppColors.leaf : context.mutedInk,
                        ),
                      ),
                    ],
                  ),
                );
              }),
          ],
          CommentsPanel(
            targetType: 'ASSIGNMENT',
            targetId: a['id'] as String,
            canComment: true,
            currentUserId: widget.userId,
          ),
        ],
      ),
    );
  }
}
