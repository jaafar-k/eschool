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
  final _submissionNoteCtrl = TextEditingController();
  bool _savingNote = false;
  final Map<String, String> _selectedOptions = {};
  bool _submittingQuiz = false;
  /// Student started a retake after seeing results (while retries remain).
  bool _retryingQuiz = false;

  bool get isStudentLike =>
      widget.role == 'STUDENT' || widget.role == 'PARENT';

  bool get isTeacherLike =>
      widget.role == 'TEACHER' ||
      widget.role == 'ADMIN' ||
      widget.role == 'ORG_ADMIN';

  bool get isGradedAssignment {
    final mode = assignment?['gradingMode'] as String? ?? 'NONE';
    return mode == 'MANUAL' || mode == 'MIXED' || mode == 'AUTO';
  }

  bool get isAutoQuiz {
    final mode = assignment?['gradingMode'] as String? ?? 'NONE';
    return mode == 'AUTO' || mode == 'MIXED';
  }

  bool get isManualGraded {
    final mode = assignment?['gradingMode'] as String? ?? 'NONE';
    return mode == 'MANUAL' || mode == 'MIXED';
  }

  @override
  void dispose() {
    _submissionNoteCtrl.dispose();
    super.dispose();
  }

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
      final note = assignment?['submissionText'] as String? ?? '';
      if (_submissionNoteCtrl.text != note) {
        _submissionNoteCtrl.text = note;
      }
      // Prefill selected options from prior answers (after submit), unless retrying
      if (!_retryingQuiz) {
        final answers =
            ((assignment?['quizAnswers'] as List?) ?? []).cast<Map>();
        if (answers.isNotEmpty) {
          _selectedOptions
            ..clear()
            ..addEntries(
              answers
                  .where((a) => a['optionId'] != null)
                  .map(
                    (a) => MapEntry(
                      a['questionId'] as String,
                      a['optionId'] as String,
                    ),
                  ),
            );
        }
      }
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

  Future<void> _saveSubmissionNote() async {
    final a = assignment!;
    setState(() => _savingNote = true);
    try {
      final body = <String, dynamic>{
        'submissionText': _submissionNoteCtrl.text.trim(),
      };
      if (widget.childId != null) body['studentId'] = widget.childId;
      await api.patch('/assignments/${a['id']}/completion', body);
      await _load();
      widget.onChanged?.call();
    } finally {
      if (mounted) setState(() => _savingNote = false);
    }
  }

  Future<void> _addQuizQuestion(String type) async {
    final l10n = AppLocalizations.of(context)!;
    final a = assignment!;
    final promptCtrl = TextEditingController();
    final pointsCtrl = TextEditingController(text: '1');
    final optionCtrls = type == 'TRUE_FALSE'
        ? [
            TextEditingController(text: l10n.trueLabel),
            TextEditingController(text: l10n.falseLabel),
          ]
        : List.generate(4, (_) => TextEditingController());
    var correctIndex = 0;

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModal) {
            return AlertDialog(
              title: Text(
                type == 'TRUE_FALSE' ? l10n.addTrueFalse : l10n.addMcq,
              ),
              content: SizedBox(
                width: 460,
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      TextField(
                        controller: promptCtrl,
                        maxLines: 3,
                        decoration:
                            InputDecoration(labelText: l10n.questionPrompt),
                      ),
                      const SizedBox(height: AppSpace.sm),
                      TextField(
                        controller: pointsCtrl,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(labelText: l10n.points),
                      ),
                      const SizedBox(height: AppSpace.md),
                      Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: Text(
                          l10n.correctOption,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                      ...List.generate(optionCtrls.length, (i) {
                        final selected = correctIndex == i;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            children: [
                              IconButton(
                                onPressed: () =>
                                    setModal(() => correctIndex = i),
                                icon: Icon(
                                  selected
                                      ? Icons.check_circle
                                      : Icons.circle_outlined,
                                  color: selected ? AppColors.leaf : null,
                                ),
                              ),
                              Expanded(
                                child: TextField(
                                  controller: optionCtrls[i],
                                  decoration: InputDecoration(
                                    labelText: l10n.optionLabel(i + 1),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                    ],
                  ),
                ),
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
            );
          },
        );
      },
    );
    if (ok != true || promptCtrl.text.trim().isEmpty) return;
    final options = <Map<String, dynamic>>[];
    for (var i = 0; i < optionCtrls.length; i++) {
      final label = optionCtrls[i].text.trim();
      if (label.isEmpty) continue;
      options.add({
        'label': label,
        'isCorrect': i == correctIndex,
        'sortOrder': i,
      });
    }
    if (options.length < 2) return;
    if (!options.any((o) => o['isCorrect'] == true)) {
      options[0]['isCorrect'] = true;
    }
    await api.post('/assignments/${a['id']}/questions', {
      'type': type,
      'prompt': promptCtrl.text.trim(),
      'points': double.tryParse(pointsCtrl.text.trim()) ?? 1,
      'options': options,
    });
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _deleteQuestion(String questionId) async {
    await api.delete('/assignments/questions/$questionId');
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _submitQuiz() async {
    final l10n = AppLocalizations.of(context)!;
    final a = assignment!;
    final questions =
        ((a['questions'] as List?) ?? []).cast<Map<String, dynamic>>();
    if (questions.isEmpty) return;
    for (final q in questions) {
      if (!_selectedOptions.containsKey(q['id'])) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('${l10n.submitQuiz}: ${q['prompt']}')),
        );
        return;
      }
    }
    setState(() => _submittingQuiz = true);
    try {
      final body = <String, dynamic>{
        'answers': questions
            .map(
              (q) => {
                'questionId': q['id'],
                'optionId': _selectedOptions[q['id']],
              },
            )
            .toList(),
      };
      if (widget.childId != null) body['childId'] = widget.childId;
      await api.post('/assignments/${a['id']}/quiz/submit', body);
      if (mounted) setState(() => _retryingQuiz = false);
      await _load();
      widget.onChanged?.call();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.quizSubmitted)),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().replaceFirst('Exception: ', '')),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _submittingQuiz = false);
    }
  }

  Future<void> _gradeStudent(Map<String, dynamic> row) async {
    final l10n = AppLocalizations.of(context)!;
    final a = assignment!;
    final s = row['student'] as Map<String, dynamic>;
    final maxScore = a['maxScore'];
    final scoreCtrl = TextEditingController(
      text: row['score'] != null ? '${row['score']}' : '',
    );
    final feedbackCtrl = TextEditingController(
      text: row['feedback'] as String? ?? '',
    );
    final submissionText = row['submissionText'] as String?;

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Text(
            '${l10n.gradeStudent}: ${s['firstName']} ${s['lastName']}',
          ),
          content: SizedBox(
            width: 420,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (submissionText != null && submissionText.isNotEmpty) ...[
                    Text(
                      l10n.submissionNote,
                      style: TextStyle(
                        fontSize: 12,
                        color: Theme.of(ctx).colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(submissionText, style: const TextStyle(fontSize: 13.5)),
                    const SizedBox(height: AppSpace.md),
                  ],
                  TextField(
                    controller: scoreCtrl,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: InputDecoration(
                      labelText: l10n.scoreLabel,
                      hintText: maxScore != null
                          ? l10n.maxScoreLabel('$maxScore')
                          : null,
                    ),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  TextField(
                    controller: feedbackCtrl,
                    maxLines: 3,
                    decoration: InputDecoration(labelText: l10n.feedbackLabel),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(l10n.saveGrade),
            ),
          ],
        );
      },
    );
    if (ok != true) return;
    final scoreTrim = scoreCtrl.text.trim();
    await api.patch('/assignments/${a['id']}/grade', {
      'studentId': s['id'],
      'score': scoreTrim.isEmpty ? null : double.tryParse(scoreTrim),
      'feedback': feedbackCtrl.text.trim().isEmpty
          ? null
          : feedbackCtrl.text.trim(),
    });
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
    final retriesCtrl = TextEditingController(
      text: '${a['maxRetries'] ?? 0}',
    );
    DateTime due = DateTime.tryParse(a['dueAt'] as String? ?? '')?.toLocal() ??
        DateTime.now().add(const Duration(days: 1));
    final autoQuiz = isAutoQuiz;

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
                    if (autoQuiz)
                      TextField(
                        controller: retriesCtrl,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(
                          labelText: l10n.quizMaxRetries,
                          helperText: l10n.quizMaxRetriesHint,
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
    final retries = int.tryParse(retriesCtrl.text.trim()) ?? 0;
    await api.patch('/assignments/${a['id']}', {
      'title': titleCtrl.text.trim(),
      'subject': subjectCtrl.text.trim(),
      'description': descCtrl.text.trim(),
      'dueAt': dueUtc.toIso8601String(),
      'expectedMinutes': mins != null && mins > 0 ? mins : null,
      if (autoQuiz) 'maxRetries': retries < 0 ? 0 : retries,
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
    final maxScore = a['maxScore'];
    final studentScore = a['score'];
    final studentFeedback = a['feedback'] as String?;
    final gradingBadge = isAutoQuiz
        ? l10n.autoGradedBadge
        : l10n.gradingManualBadge;
    final maxRetries = (a['maxRetries'] as num?)?.toInt() ?? 0;
    final attemptCount = (a['attemptCount'] as num?)?.toInt() ?? 0;
    final retriesRemaining = (a['retriesRemaining'] as num?)?.toInt() ??
        (isAutoQuiz
            ? ((maxRetries + 1) - attemptCount).clamp(0, maxRetries + 1)
            : 0);
    final quizLocked =
        isStudentLike && done && a['gradedAt'] != null && !_retryingQuiz;
    final canRetryQuiz = isStudentLike &&
        isAutoQuiz &&
        done &&
        a['gradedAt'] != null &&
        retriesRemaining > 0;
    var gradingBadgeText = maxScore != null
        ? '$gradingBadge · ${l10n.maxScoreLabel('$maxScore')}'
        : gradingBadge;
    if (isAutoQuiz && maxRetries > 0) {
      gradingBadgeText = '$gradingBadgeText · ${l10n.quizRetriesLabel(maxRetries)}';
    }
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
                if (isGradedAssignment) ...[
                  const SizedBox(height: AppSpace.sm),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      gradingBadgeText,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: color,
                      ),
                    ),
                  ),
                ],
                if (isStudentLike && isGradedAssignment) ...[
                  const SizedBox(height: AppSpace.md),
                  if (studentScore != null)
                    Text(
                      maxScore != null
                          ? l10n.yourScore(
                              l10n.scoreOutOf('$studentScore', '$maxScore'),
                            )
                          : l10n.yourScore('$studentScore'),
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    )
                  else
                    Text(
                      l10n.notGradedYet,
                      style: TextStyle(fontSize: 13, color: context.mutedInk),
                    ),
                  if (studentFeedback != null && studentFeedback.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      l10n.teacherFeedback,
                      style: TextStyle(
                        fontSize: 12,
                        color: context.mutedInk,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(studentFeedback,
                        style: const TextStyle(fontSize: 13.5, height: 1.35)),
                  ],
                ],
                if (isStudentLike && !isAutoQuiz) ...[
                  const SizedBox(height: AppSpace.md),
                  OutlinedButton.icon(
                    onPressed: _toggleDone,
                    icon: Icon(
                      done
                          ? Icons.check_circle_rounded
                          : Icons.radio_button_unchecked,
                    ),
                    label: Text(
                      done
                          ? l10n.done
                          : (isManualGraded
                              ? l10n.submitForGrading
                              : l10n.markDone),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (isAutoQuiz) ...[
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
                      l10n.quizQuestions,
                      count: ((a['questions'] as List?) ?? []).isEmpty
                          ? null
                          : ((a['questions'] as List?) ?? []).length,
                    ),
                  ),
                  if (widget.canEdit) ...[
                    TextButton(
                      onPressed: () => _addQuizQuestion('MC'),
                      child: Text(l10n.addMcq),
                    ),
                    TextButton(
                      onPressed: () => _addQuizQuestion('TRUE_FALSE'),
                      child: Text(l10n.addTrueFalse),
                    ),
                  ],
                ],
              ),
            ),
            if (((a['questions'] as List?) ?? []).isEmpty)
              EmptyHint(l10n.noQuestionsYet, icon: Icons.quiz_outlined)
            else
              ...(((a['questions'] as List?) ?? [])
                      .cast<Map<String, dynamic>>())
                  .asMap()
                  .entries
                  .map((e) {
                final qi = e.key;
                final q = e.value;
                final opts =
                    ((q['options'] as List?) ?? []).cast<Map<String, dynamic>>();
                final answers = ((a['quizAnswers'] as List?) ?? [])
                    .cast<Map<String, dynamic>>();
                Map<String, dynamic>? ans;
                for (final x in answers) {
                  if (x['questionId'] == q['id']) {
                    ans = x;
                    break;
                  }
                }
                final locked = quizLocked;
                return Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpace.page,
                    AppSpace.sm,
                    AppSpace.page,
                    AppSpace.sm,
                  ),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpace.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Text(
                                  '${qi + 1}. ${q['prompt']}',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                    fontSize: 14,
                                    height: 1.35,
                                  ),
                                ),
                              ),
                              Text(
                                '${q['points']} pt',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: context.mutedInk,
                                ),
                              ),
                              if (widget.canEdit)
                                IconButton(
                                  icon: const Icon(Icons.delete_outline,
                                      size: 18),
                                  color: AppColors.coral,
                                  onPressed: () =>
                                      _deleteQuestion(q['id'] as String),
                                ),
                            ],
                          ),
                          ...opts.map((o) {
                            final selected =
                                _selectedOptions[q['id'] as String] == o['id'];
                            final showCorrect = locked && o['isCorrect'] == true;
                            final showWrong = locked &&
                                selected &&
                                o['isCorrect'] != true;
                            return ListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              leading: Icon(
                                showCorrect
                                    ? Icons.check_circle
                                    : showWrong
                                        ? Icons.cancel
                                        : selected
                                            ? Icons.radio_button_checked
                                            : Icons.radio_button_off,
                                color: showCorrect
                                    ? AppColors.leaf
                                    : showWrong
                                        ? AppColors.coral
                                        : selected
                                            ? Theme.of(context).colorScheme.primary
                                            : context.mutedInk,
                                size: 22,
                              ),
                              title: Text(
                                o['label'] as String? ?? '',
                                style: TextStyle(
                                  color: showCorrect
                                      ? AppColors.leaf
                                      : showWrong
                                          ? AppColors.coral
                                          : null,
                                  fontWeight: showCorrect || showWrong
                                      ? FontWeight.w600
                                      : null,
                                ),
                              ),
                              onTap: (!isStudentLike || locked)
                                  ? null
                                  : () {
                                      setState(() {
                                        _selectedOptions[q['id'] as String] =
                                            o['id'] as String;
                                      });
                                    },
                            );
                          }),
                          if (locked && ans != null)
                            Text(
                              ans['isCorrect'] == true
                                  ? l10n.correctAnswer
                                  : l10n.incorrectAnswer,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: ans['isCorrect'] == true
                                    ? AppColors.leaf
                                    : AppColors.coral,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                );
              }),
            if (isStudentLike &&
                ((a['questions'] as List?) ?? []).isNotEmpty) ...[
              Padding(
                padding: const EdgeInsets.all(AppSpace.page),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (attemptCount > 0)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpace.sm),
                        child: Text(
                          l10n.quizAttemptStatus(
                            attemptCount,
                            maxRetries + 1,
                          ),
                          style: TextStyle(
                            fontSize: 13,
                            color: context.mutedInk,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    FilledButton.icon(
                      onPressed: quizLocked || _submittingQuiz
                          ? null
                          : _submitQuiz,
                      icon: const Icon(Icons.quiz_outlined),
                      label: Text(
                        quizLocked
                            ? l10n.quizSubmitted
                            : (_submittingQuiz
                                ? l10n.pleaseWait
                                : (_retryingQuiz
                                    ? l10n.submitRetry
                                    : l10n.submitQuiz)),
                      ),
                    ),
                    if (canRetryQuiz) ...[
                      const SizedBox(height: AppSpace.sm),
                      OutlinedButton.icon(
                        onPressed: _submittingQuiz
                            ? null
                            : () {
                                setState(() {
                                  _retryingQuiz = true;
                                  _selectedOptions.clear();
                                });
                              },
                        icon: const Icon(Icons.refresh),
                        label: Text(
                          l10n.retryQuiz(retriesRemaining),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],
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
          if (isStudentLike && !isAutoQuiz) ...[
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
            if (isManualGraded)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpace.page,
                  AppSpace.sm,
                  AppSpace.page,
                  AppSpace.sm,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    TextField(
                      controller: _submissionNoteCtrl,
                      maxLines: 4,
                      decoration: InputDecoration(
                        labelText: l10n.submissionNote,
                        hintText: l10n.submissionNoteHint,
                      ),
                    ),
                    const SizedBox(height: AppSpace.sm),
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: FilledButton.tonal(
                        onPressed: _savingNote ? null : _saveSubmissionNote,
                        child: Text(
                          _savingNote ? l10n.pleaseWait : l10n.saveSubmissionNote,
                        ),
                      ),
                    ),
                  ],
                ),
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
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                AppSpace.sm,
              ),
              child: ListSearchBar(
                value: studentQuery,
                onChanged: (v) => setState(() => studentQuery = v),
                hint: l10n.searchStudents,
              ),
            ),
            if (filteredStatuses.isEmpty)
              EmptyHint(l10n.noStudents, icon: Icons.people_outline)
            else
              ...filteredStatuses.map((row) {
                final s = row['student'] as Map<String, dynamic>;
                final name = '${s['firstName']} ${s['lastName']}';
                final isDone = row['done'] == true;
                final score = row['score'];
                return DenseListRow(
                  onTap: isManualGraded ? () => _gradeStudent(row) : null,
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
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              name,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            if (isGradedAssignment)
                              Text(
                                score != null
                                    ? (maxScore != null
                                        ? l10n.scoreOutOf(
                                            '$score',
                                            '$maxScore',
                                          )
                                        : '$score')
                                    : l10n.notGradedYet,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: score != null
                                      ? AppColors.leaf
                                      : context.mutedInk,
                                ),
                              ),
                          ],
                        ),
                      ),
                      Text(
                        isDone ? l10n.done : l10n.notDone,
                        style: TextStyle(
                          fontSize: 12,
                          color: isDone ? AppColors.leaf : context.mutedInk,
                        ),
                      ),
                      if (isManualGraded) ...[
                        const SizedBox(width: 8),
                        TextButton(
                          onPressed: () => _gradeStudent(row),
                          child: Text(l10n.gradeStudent),
                        ),
                      ],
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
