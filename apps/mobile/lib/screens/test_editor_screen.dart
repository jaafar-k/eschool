import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart' show formatDue;
import '../theme.dart';

/// Google Forms–style test / quiz builder for teachers.
/// Supports manually graded tests and auto-graded MC / true–false quizzes.
class TestEditorScreen extends StatefulWidget {
  const TestEditorScreen({
    super.key,
    this.courses = const [],
    this.assignmentId,
    this.userId,
    this.onChanged,
  });

  final List<Map<String, dynamic>> courses;
  final String? assignmentId;
  final String? userId;
  final VoidCallback? onChanged;

  @override
  State<TestEditorScreen> createState() => _TestEditorScreenState();
}

class _TestEditorScreenState extends State<TestEditorScreen> {
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _retriesCtrl = TextEditingController(text: '0');
  final _maxScoreCtrl = TextEditingController();

  String? _assignmentId;
  String? _courseId;
  DateTime _due = _defaultDue();
  /// AUTO = in-app quiz; MANUAL = teacher grades submissions.
  String _gradingMode = 'AUTO';
  final List<_DraftQuestion> _questions = [];
  final Set<String> _deletedQuestionIds = {};

  bool _loading = false;
  bool _saving = false;
  bool _dirty = false;
  String? _error;
  List<Map<String, dynamic>> _courses = [];

  void _markDirty() {
    if (_dirty || _loading || !mounted) return;
    setState(() => _dirty = true);
  }

  static DateTime _defaultDue() {
    final now = DateTime.now();
    final t =
        DateTime(now.year, now.month, now.day).add(const Duration(days: 1));
    return DateTime.utc(t.year, t.month, t.day, 12);
  }

  bool get _isEdit => _assignmentId != null;
  bool get _isAuto => _gradingMode == 'AUTO';

  Map<String, int> get _nameCounts {
    final counts = <String, int>{};
    for (final c in _courses) {
      final n = c['name'] as String? ?? '';
      counts[n] = (counts[n] ?? 0) + 1;
    }
    return counts;
  }

  String _courseClassName(Map<String, dynamic> course) {
    final cls = course['class'] as Map?;
    return (cls?['group']?['name'] as String?)?.trim() ?? '';
  }

  String _courseSectionName(Map<String, dynamic> course) {
    final cls = course['class'] as Map?;
    return (cls?['name'] as String?)?.trim() ?? '';
  }

  String _courseOptionLabel(Map<String, dynamic> course, bool disambiguate) {
    final name = course['name'] as String? ?? '';
    if (!disambiguate) return name;
    final parts = [
      name,
      if (_courseClassName(course).isNotEmpty) _courseClassName(course),
      if (_courseSectionName(course).isNotEmpty) _courseSectionName(course),
    ];
    return parts.join(' · ');
  }

  Map<String, dynamic>? get _selectedCourse {
    if (_courseId == null || _courses.isEmpty) return null;
    for (final c in _courses) {
      if (c['id'] == _courseId) return c;
    }
    return _courses.first;
  }

  @override
  void initState() {
    super.initState();
    _assignmentId = widget.assignmentId;
    _courses = List<Map<String, dynamic>>.from(widget.courses);
    if (_courses.isNotEmpty) {
      _courseId = _courses.first['id'] as String?;
    }
    if (_assignmentId == null) {
      _questions.add(_DraftQuestion.mc(null));
    }
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    if (_courses.isEmpty) {
      try {
        final list = (await api.getAllPages('/courses', itemsKey: 'courses'))
            .cast<Map<String, dynamic>>();
        if (!mounted) return;
        setState(() {
          _courses = list;
          if (_courses.isNotEmpty && _courseId == null) {
            _courseId = _courses.first['id'] as String?;
          }
        });
      } catch (_) {}
    }
    if (_assignmentId != null) {
      await _loadExisting();
    }
  }

  Future<void> _loadExisting() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final a = await api.get('/assignments/$_assignmentId')
          as Map<String, dynamic>;
      _titleCtrl.text = a['title'] as String? ?? '';
      _descCtrl.text = a['description'] as String? ?? '';
      _gradingMode = a['gradingMode'] as String? ?? 'AUTO';
      if (_gradingMode != 'AUTO' && _gradingMode != 'MANUAL') {
        _gradingMode = _gradingMode == 'MIXED' ? 'AUTO' : 'MANUAL';
      }
      _retriesCtrl.text = '${a['maxRetries'] ?? 0}';
      if (a['maxScore'] != null) _maxScoreCtrl.text = '${a['maxScore']}';
      final dueAt = a['dueAt'] as String?;
      if (dueAt != null) {
        final d = DateTime.parse(dueAt).toLocal();
        _due = DateTime.utc(d.year, d.month, d.day, 12);
      }
      final classId = a['classId'] as String?;
      final subject = a['subject'] as String?;
      Map<String, dynamic>? match;
      for (final c in _courses) {
        final cid = (c['classId'] as String?) ??
            (c['class'] as Map?)?['id'] as String?;
        if (cid == classId && (subject == null || c['name'] == subject)) {
          match = c;
          break;
        }
      }
      match ??= () {
        for (final c in _courses) {
          final cid = (c['classId'] as String?) ??
              (c['class'] as Map?)?['id'] as String?;
          if (cid == classId) return c;
        }
        return _courses.isEmpty ? null : _courses.first;
      }();
      if (match != null) _courseId = match['id'] as String?;

      if (!mounted) return;
      for (final q in _questions) {
        q.dispose();
      }
      _questions.clear();
      final raw = ((a['questions'] as List?) ?? []).cast<Map<String, dynamic>>();
      final l10n = AppLocalizations.of(context)!;
      for (final q in raw) {
        _questions.add(_DraftQuestion.fromJson(q, l10n));
      }
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _retriesCtrl.dispose();
    _maxScoreCtrl.dispose();
    for (final q in _questions) {
      q.dispose();
    }
    super.dispose();
  }

  void _addQuestion(String type) {
    final l10n = AppLocalizations.of(context)!;
    setState(() {
      _questions.add(
        type == 'TRUE_FALSE'
            ? _DraftQuestion.trueFalse(l10n)
            : _DraftQuestion.mc(l10n),
      );
      _dirty = true;
    });
  }

  void _removeQuestion(int index) {
    final q = _questions[index];
    if (q.id != null) _deletedQuestionIds.add(q.id!);
    setState(() {
      _questions.removeAt(index);
      q.dispose();
      _dirty = true;
    });
  }

  Future<void> _pickDue() async {
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 120)),
      initialDate: _due.toLocal(),
    );
    if (picked == null) return;
    setState(() {
      _due = DateTime.utc(picked.year, picked.month, picked.day, 12);
      _dirty = true;
    });
  }

  Future<void> _confirmLeave() async {
    final l10n = AppLocalizations.of(context)!;
    final action = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.unsavedChangesTitle),
        content: Text(l10n.unsavedChangesMessage),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, 'discard'),
            child: Text(l10n.discard),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, 'save'),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    if (!mounted) return;
    if (action == 'discard') {
      setState(() => _dirty = false);
      Navigator.of(context).pop();
    } else if (action == 'save') {
      await _save();
    }
  }

  String? _validate(AppLocalizations l10n) {
    if (_courseId == null) return l10n.courseLabel;
    if (_titleCtrl.text.trim().isEmpty) return l10n.needTestTitle;
    if (_isAuto) {
      if (_questions.isEmpty) return l10n.needQuizQuestions;
      for (var i = 0; i < _questions.length; i++) {
        final q = _questions[i];
        if (q.promptCtrl.text.trim().isEmpty) {
          return l10n.questionNeedsPrompt(i + 1);
        }
        final filled = q.options
            .where((o) => o.controller.text.trim().isNotEmpty)
            .toList();
        if (filled.length < 2) return l10n.needTwoOptions;
        if (!filled.any((o) => o.isCorrect)) {
          return l10n.needCorrectAnswer;
        }
      }
    }
    return null;
  }

  Future<bool> _save() async {
    final l10n = AppLocalizations.of(context)!;
    final err = _validate(l10n);
    if (err != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err)));
      return false;
    }
    final course = _selectedCourse!;
    final classId = (course['classId'] as String?) ??
        (course['class'] as Map?)?['id'] as String?;
    final subject = (course['name'] as String?)?.trim() ?? '';
    if (classId == null || classId.isEmpty || subject.isEmpty) return false;

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final retries = int.tryParse(_retriesCtrl.text.trim()) ?? 0;
      final maxScore = double.tryParse(_maxScoreCtrl.text.trim());
      final body = <String, dynamic>{
        'type': 'TEST',
        'title': _titleCtrl.text.trim(),
        'subject': subject,
        'classId': classId,
        'dueAt': _due.toIso8601String(),
        'description': _descCtrl.text.trim(),
        'gradingMode': _gradingMode,
        if (_isAuto) 'maxRetries': retries < 0 ? 0 : retries,
        if (!_isAuto && maxScore != null) 'maxScore': maxScore,
      };

      if (_assignmentId == null) {
        final created =
            await api.post('/assignments', body) as Map<String, dynamic>;
        _assignmentId = created['id'] as String?;
      } else {
        await api.patch('/assignments/$_assignmentId', {
          'title': body['title'],
          'subject': body['subject'],
          'dueAt': body['dueAt'],
          'description': body['description'],
          'gradingMode': body['gradingMode'],
          if (_isAuto) 'maxRetries': body['maxRetries'],
          if (!_isAuto && maxScore != null) 'maxScore': maxScore,
        });
      }

      if (_isAuto && _assignmentId != null) {
        for (final id in _deletedQuestionIds) {
          await api.delete('/assignments/questions/$id');
        }
        _deletedQuestionIds.clear();

        for (var i = 0; i < _questions.length; i++) {
          final q = _questions[i];
          final options = <Map<String, dynamic>>[];
          for (var oi = 0; oi < q.options.length; oi++) {
            final label = q.options[oi].controller.text.trim();
            if (label.isEmpty) continue;
            options.add({
              'label': label,
              'isCorrect': q.options[oi].isCorrect,
              'sortOrder': oi,
            });
          }
          // Ensure exactly one correct among filled options.
          if (!options.any((o) => o['isCorrect'] == true) && options.isNotEmpty) {
            options[0]['isCorrect'] = true;
          }
          final payload = {
            'type': q.type,
            'prompt': q.promptCtrl.text.trim(),
            'points': double.tryParse(q.pointsCtrl.text.trim()) ?? 1,
            'sortOrder': i,
            'options': options,
          };
          if (q.id == null) {
            final created = await api.post(
              '/assignments/$_assignmentId/questions',
              payload,
            ) as Map<String, dynamic>;
            q.id = created['id'] as String?;
          } else {
            await api.patch('/assignments/questions/${q.id}', payload);
          }
        }
      }

      widget.onChanged?.call();
      if (!mounted) return false;
      setState(() => _dirty = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.testSaved)),
      );
      Navigator.of(context).pop(_assignmentId);
      return true;
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString().replaceFirst('Exception: ', '');
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_error!)),
        );
      }
      return false;
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final ink = context.ink;
    final muted = context.mutedInk;

    // primary: false — shell already owns the status-bar inset (SchoolHomeHeader).
    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop || _saving) return;
        _confirmLeave();
      },
      child: Scaffold(
      primary: false,
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        // Compact action only — themed FilledButton (min height 48) overflowed
        // the toolbar and squeezed the title out next to back.
        title: Text(_isEdit ? l10n.editTest : l10n.addTest),
        actions: [
          TextButton(
            onPressed: _saving || _loading ? null : _save,
            child: _saving
                ? SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: brandFg(primary),
                    ),
                  )
                : Text(
                    l10n.save,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
          ),
        ],
      ),
      body: _loading
          ? Center(child: CircularProgressIndicator(color: brandFg(primary)))
          : ListView(
              padding: EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                MediaQuery.of(context).viewInsets.bottom + 96,
              ),
              children: [
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpace.md),
                    child: Text(
                      _error!,
                      style: const TextStyle(color: AppColors.danger),
                    ),
                  ),
                SoftCard(
                  padding: const EdgeInsets.all(AppSpace.page),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextField(
                        controller: _titleCtrl,
                        onChanged: (_) => _markDirty(),
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w700,
                          color: ink,
                        ),
                        decoration: InputDecoration(
                          hintText: l10n.testTitleHint,
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                        ),
                      ),
                      TextField(
                        controller: _descCtrl,
                        onChanged: (_) => _markDirty(),
                        maxLines: 2,
                        style: TextStyle(fontSize: 14, color: muted),
                        decoration: InputDecoration(
                          hintText: l10n.descriptionLabel,
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          isDense: true,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpace.md),
                SoftCard(
                  padding: const EdgeInsets.all(AppSpace.page),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_courses.length <= 1)
                        InputDecorator(
                          decoration: InputDecoration(
                            labelText: l10n.courseLabel,
                            prefixIcon:
                                const Icon(Icons.menu_book_outlined, size: 20),
                          ),
                          child: Text(
                            _courses.isEmpty
                                ? '-'
                                : (_courses.first['name'] as String? ?? ''),
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        )
                      else
                        DropdownButtonFormField<String>(
                          key: ValueKey(_courseId),
                          initialValue: _courseId,
                          decoration: InputDecoration(
                            labelText: l10n.courseLabel,
                            prefixIcon:
                                const Icon(Icons.menu_book_outlined, size: 20),
                          ),
                          items: _courses.map((c) {
                            final id = c['id'] as String;
                            final name = c['name'] as String? ?? '';
                            return DropdownMenuItem(
                              value: id,
                              child: Text(
                                _courseOptionLabel(
                                  c,
                                  (_nameCounts[name] ?? 0) > 1,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            );
                          }).toList(),
                          onChanged: (v) => setState(() {
                            _courseId = v;
                            _dirty = true;
                          }),
                        ),
                      if (_selectedCourse != null) ...[
                        const SizedBox(height: AppSpace.sm),
                        Text(
                          [
                            if (_courseClassName(_selectedCourse!).isNotEmpty)
                              _courseClassName(_selectedCourse!),
                            if (_courseSectionName(_selectedCourse!).isNotEmpty)
                              _courseSectionName(_selectedCourse!),
                          ].join(' · '),
                          style: TextStyle(fontSize: 12, color: muted),
                        ),
                      ],
                      const SizedBox(height: AppSpace.md),
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(Icons.event_outlined, color: muted),
                        title: Text(
                          '${l10n.dueDate}: ${formatDue(_due.toIso8601String())}',
                          style: const TextStyle(fontSize: 14),
                        ),
                        trailing: Icon(
                          Icons.calendar_today,
                          size: 20,
                          color: brandFg(primary),
                        ),
                        onTap: _pickDue,
                      ),
                      const SizedBox(height: AppSpace.sm),
                      Text(
                        l10n.gradingModeLabel,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: muted,
                        ),
                      ),
                      const SizedBox(height: AppSpace.sm),
                      SegmentedButton<String>(
                        segments: [
                          ButtonSegment(
                            value: 'AUTO',
                            label: Text(l10n.autoQuiz),
                            icon: const Icon(Icons.quiz_outlined, size: 18),
                          ),
                          ButtonSegment(
                            value: 'MANUAL',
                            label: Text(l10n.gradingManual),
                            icon: const Icon(Icons.grade_outlined, size: 18),
                          ),
                        ],
                        selected: {_gradingMode},
                        onSelectionChanged: (s) {
                          setState(() {
                            _gradingMode = s.first;
                            _dirty = true;
                          });
                        },
                      ),
                      const SizedBox(height: AppSpace.sm),
                      Text(
                        _isAuto ? l10n.autoQuizHint : l10n.manualTestHint,
                        style: TextStyle(fontSize: 12, color: muted),
                      ),
                      if (_isAuto) ...[
                        const SizedBox(height: AppSpace.md),
                        TextField(
                          controller: _retriesCtrl,
                          onChanged: (_) => _markDirty(),
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            labelText: l10n.quizMaxRetries,
                            helperText: l10n.quizMaxRetriesHint,
                            prefixIcon: const Icon(Icons.replay, size: 20),
                          ),
                        ),
                      ] else ...[
                        const SizedBox(height: AppSpace.md),
                        TextField(
                          controller: _maxScoreCtrl,
                          onChanged: (_) => _markDirty(),
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: InputDecoration(
                            labelText: l10n.points,
                            prefixIcon: const Icon(Icons.star_outline, size: 20),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                if (_isAuto) ...[
                  const SizedBox(height: AppSpace.section),
                  Text(
                    l10n.quizQuestions,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: ink,
                    ),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  Text(
                    l10n.markCorrectHint,
                    style: TextStyle(fontSize: 12, color: muted),
                  ),
                  const SizedBox(height: AppSpace.md),
                  for (var i = 0; i < _questions.length; i++) ...[
                    _QuestionCard(
                      index: i,
                      question: _questions[i],
                      onChanged: () {
                        _markDirty();
                        setState(() {});
                      },
                      onDelete: _questions.length > 1
                          ? () => _removeQuestion(i)
                          : null,
                    ),
                    const SizedBox(height: AppSpace.md),
                  ],
                  const SizedBox(height: AppSpace.sm),
                  Wrap(
                    spacing: AppSpace.sm,
                    runSpacing: AppSpace.sm,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => _addQuestion('MC'),
                        icon: const Icon(Icons.radio_button_checked, size: 18),
                        label: Text(l10n.addMcq),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => _addQuestion('TRUE_FALSE'),
                        icon: const Icon(Icons.check_box_outlined, size: 18),
                        label: Text(l10n.addTrueFalse),
                      ),
                    ],
                  ),
                ],
              ],
            ),
      ),
    );
  }
}

class _DraftOption {
  _DraftOption({required this.controller, this.isCorrect = false});

  final TextEditingController controller;
  bool isCorrect;

  void dispose() => controller.dispose();
}

class _DraftQuestion {
  _DraftQuestion({
    required this.type,
    required this.promptCtrl,
    required this.pointsCtrl,
    required this.options,
    this.id,
  });

  String? id;
  String type;
  final TextEditingController promptCtrl;
  final TextEditingController pointsCtrl;
  final List<_DraftOption> options;

  factory _DraftQuestion.mc(AppLocalizations? l10n) {
    return _DraftQuestion(
      type: 'MC',
      promptCtrl: TextEditingController(),
      pointsCtrl: TextEditingController(text: '1'),
      options: List.generate(
        4,
        (i) => _DraftOption(
          controller: TextEditingController(),
          isCorrect: i == 0,
        ),
      ),
    );
  }

  factory _DraftQuestion.trueFalse(AppLocalizations l10n) {
    return _DraftQuestion(
      type: 'TRUE_FALSE',
      promptCtrl: TextEditingController(),
      pointsCtrl: TextEditingController(text: '1'),
      options: [
        _DraftOption(
          controller: TextEditingController(text: l10n.trueLabel),
          isCorrect: true,
        ),
        _DraftOption(
          controller: TextEditingController(text: l10n.falseLabel),
        ),
      ],
    );
  }

  factory _DraftQuestion.fromJson(
    Map<String, dynamic> json,
    AppLocalizations l10n,
  ) {
    final type = json['type'] as String? ?? 'MC';
    final opts =
        ((json['options'] as List?) ?? []).cast<Map<String, dynamic>>();
    final options = opts.isEmpty
        ? (type == 'TRUE_FALSE'
            ? _DraftQuestion.trueFalse(l10n).options
            : _DraftQuestion.mc(l10n).options)
        : opts
            .map(
              (o) => _DraftOption(
                controller: TextEditingController(
                  text: o['label'] as String? ?? '',
                ),
                isCorrect: o['isCorrect'] == true,
              ),
            )
            .toList();
    // Ensure one correct.
    if (options.isNotEmpty && !options.any((o) => o.isCorrect)) {
      options.first.isCorrect = true;
    }
    return _DraftQuestion(
      id: json['id'] as String?,
      type: type,
      promptCtrl: TextEditingController(text: json['prompt'] as String? ?? ''),
      pointsCtrl: TextEditingController(text: '${json['points'] ?? 1}'),
      options: options,
    );
  }

  void setType(String next, AppLocalizations l10n) {
    if (next == type) return;
    type = next;
    for (final o in options) {
      o.dispose();
    }
    options.clear();
    if (next == 'TRUE_FALSE') {
      options.addAll([
        _DraftOption(
          controller: TextEditingController(text: l10n.trueLabel),
          isCorrect: true,
        ),
        _DraftOption(
          controller: TextEditingController(text: l10n.falseLabel),
        ),
      ]);
    } else {
      options.addAll(
        List.generate(
          4,
          (i) => _DraftOption(
            controller: TextEditingController(),
            isCorrect: i == 0,
          ),
        ),
      );
    }
  }

  void addOption() {
    if (type == 'TRUE_FALSE') return;
    options.add(_DraftOption(controller: TextEditingController()));
  }

  void removeOption(int index) {
    if (type == 'TRUE_FALSE' || options.length <= 2) return;
    final wasCorrect = options[index].isCorrect;
    options[index].dispose();
    options.removeAt(index);
    if (wasCorrect && options.isNotEmpty) {
      options.first.isCorrect = true;
    }
  }

  void markCorrect(int index) {
    for (var i = 0; i < options.length; i++) {
      options[i].isCorrect = i == index;
    }
  }

  void dispose() {
    promptCtrl.dispose();
    pointsCtrl.dispose();
    for (final o in options) {
      o.dispose();
    }
  }
}

class _QuestionCard extends StatelessWidget {
  const _QuestionCard({
    required this.index,
    required this.question,
    required this.onChanged,
    this.onDelete,
  });

  final int index;
  final _DraftQuestion question;
  final VoidCallback onChanged;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final muted = context.mutedInk;
    final isTf = question.type == 'TRUE_FALSE';

    return SoftCard(
      padding: const EdgeInsets.all(AppSpace.page),
      accent: Theme.of(context).colorScheme.primary,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 14,
                backgroundColor:
                    Theme.of(context).colorScheme.primary.withValues(alpha: 0.15),
                child: Text(
                  '${index + 1}',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ),
              ),
              const SizedBox(width: AppSpace.sm),
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: question.type,
                  decoration: InputDecoration(
                    labelText: l10n.questionType,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                  ),
                  items: [
                    DropdownMenuItem(
                      value: 'MC',
                      child: Text(l10n.questionTypeMc),
                    ),
                    DropdownMenuItem(
                      value: 'TRUE_FALSE',
                      child: Text(l10n.questionTypeTrueFalse),
                    ),
                  ],
                  onChanged: (v) {
                    if (v == null) return;
                    question.setType(v, l10n);
                    onChanged();
                  },
                ),
              ),
              const SizedBox(width: AppSpace.sm),
              SizedBox(
                width: 72,
                child: TextField(
                  controller: question.pointsCtrl,
                  onChanged: (_) => onChanged(),
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: InputDecoration(
                    labelText: l10n.points,
                    isDense: true,
                  ),
                ),
              ),
              if (onDelete != null)
                IconButton(
                  tooltip: l10n.deleteQuestion,
                  onPressed: onDelete,
                  icon: const Icon(Icons.delete_outline, size: 20),
                  color: AppColors.danger,
                ),
            ],
          ),
          const SizedBox(height: AppSpace.md),
          TextField(
            controller: question.promptCtrl,
            onChanged: (_) => onChanged(),
            maxLines: 3,
            decoration: InputDecoration(
              labelText: l10n.questionPrompt,
              hintText: l10n.questionPrompt,
            ),
          ),
          const SizedBox(height: AppSpace.md),
          Text(
            l10n.correctOption,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: muted,
            ),
          ),
          const SizedBox(height: AppSpace.sm),
          for (var i = 0; i < question.options.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  IconButton(
                    tooltip: l10n.correctOption,
                    onPressed: () {
                      question.markCorrect(i);
                      onChanged();
                    },
                    icon: Icon(
                      question.options[i].isCorrect
                          ? Icons.check_circle_rounded
                          : Icons.circle_outlined,
                      color: question.options[i].isCorrect
                          ? AppColors.leaf
                          : muted,
                    ),
                  ),
                  Expanded(
                    child: TextField(
                      controller: question.options[i].controller,
                      onChanged: isTf ? null : (_) => onChanged(),
                      readOnly: isTf,
                      decoration: InputDecoration(
                        labelText: isTf
                            ? question.options[i].controller.text
                            : l10n.optionLabel(i + 1),
                        isDense: true,
                      ),
                    ),
                  ),
                  if (!isTf && question.options.length > 2)
                    IconButton(
                      tooltip: l10n.removeOption,
                      onPressed: () {
                        question.removeOption(i);
                        onChanged();
                      },
                      icon: Icon(Icons.close, size: 18, color: muted),
                    ),
                ],
              ),
            ),
          if (!isTf)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                onPressed: () {
                  question.addOption();
                  onChanged();
                },
                icon: const Icon(Icons.add, size: 18),
                label: Text(l10n.addOption),
              ),
            ),
        ],
      ),
    );
  }
}
