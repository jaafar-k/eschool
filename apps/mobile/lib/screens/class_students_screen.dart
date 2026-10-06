import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';

class ClassStudentsScreen extends StatefulWidget {
  const ClassStudentsScreen({
    super.key,
    required this.classId,
    required this.className,
  });

  final String classId;
  final String className;

  @override
  State<ClassStudentsScreen> createState() => _ClassStudentsScreenState();
}

class _ClassStudentsScreenState extends State<ClassStudentsScreen> {
  List<dynamic> students = [];
  bool loading = true;
  String? error;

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
      students =
          await api.get('/classes/${widget.classId}/students') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text('${widget.className} · ${l10n.students}')),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : error != null
              ? Center(child: Text(error!))
              : students.isEmpty
                  ? EmptyHint(
                      l10n.noStudents,
                      icon: Icons.people_outline_rounded,
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.only(bottom: AppSpace.lg),
                      itemCount: students.length,
                      itemBuilder: (context, i) {
                        final s = students[i] as Map<String, dynamic>;
                        final name = '${s['firstName']} ${s['lastName']}';
                        return DenseListRow(
                          onTap: () {
                            Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => StudentProgressScreen(
                                  classId: widget.classId,
                                  studentId: s['id'] as String,
                                  studentName: name,
                                ),
                              ),
                            );
                          },
                          child: Row(
                            children: [
                              InitialsAvatar(name: name),
                              const SizedBox(width: AppSpace.md),
                              Expanded(
                                child: Text(
                                  name,
                                  style: const TextStyle(
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              DirectionalIcon(
                                Icons.chevron_right_rounded,
                                size: 20,
                                color: context.mutedInk,
                              ),
                            ],
                          ),
                        );
                      },
                    ),
    );
  }
}

class StudentProgressScreen extends StatefulWidget {
  const StudentProgressScreen({
    super.key,
    required this.classId,
    required this.studentId,
    required this.studentName,
  });

  final String classId;
  final String studentId;
  final String studentName;

  @override
  State<StudentProgressScreen> createState() => _StudentProgressScreenState();
}

class _StudentProgressScreenState extends State<StudentProgressScreen> {
  Map<String, dynamic>? data;
  List<dynamic> semesters = [];
  String? semesterId;
  bool loading = true;
  String? error;

  final subjectCtrl = TextEditingController();
  final scoreCtrl = TextEditingController();
  final letterCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    subjectCtrl.dispose();
    scoreCtrl.dispose();
    letterCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final results = await Future.wait([
        api.get(
          '/classes/${widget.classId}/students/${widget.studentId}/progress',
        ),
        api.get('/semesters'),
      ]);
      data = results[0] as Map<String, dynamic>;
      semesters = results[1] as List<dynamic>;
      if (semesterId == null && semesters.isNotEmpty) {
        semesterId = semesters.first['id'] as String?;
      }
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _toggle(Map<String, dynamic> a) async {
    final done = !(a['done'] == true);
    await api.patch('/assignments/${a['id']}/completion', {
      'done': done,
      'studentId': widget.studentId,
    });
    await _load();
  }

  Future<void> _addGrade() async {
    final subject = subjectCtrl.text.trim();
    if (subject.isEmpty) return;
    final score = double.tryParse(scoreCtrl.text.trim());
    await api.post('/grades', {
      'classId': widget.classId,
      'studentId': widget.studentId,
      'subject': subject,
      if (score != null) 'score': score,
      if (letterCtrl.text.trim().isNotEmpty) 'letter': letterCtrl.text.trim(),
      if (semesterId != null) 'semesterId': semesterId,
    });
    subjectCtrl.clear();
    scoreCtrl.clear();
    letterCtrl.clear();
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final assignments =
        (data?['assignments'] as List?)?.cast<Map<String, dynamic>>() ?? [];
    final grades =
        (data?['grades'] as List?)?.cast<Map<String, dynamic>>() ?? [];

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(widget.studentName)),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : error != null
              ? Center(child: Text(error!))
              : ListView(
                  padding: const EdgeInsets.only(bottom: AppSpace.lg),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpace.page,
                        AppSpace.md,
                        AppSpace.page,
                        0,
                      ),
                      child: SectionHeader(
                        l10n.progress,
                        count: assignments.length,
                      ),
                    ),
                    if (assignments.isEmpty)
                      EmptyHint(l10n.noAssignments)
                    else
                      ...assignments.map((a) {
                        final done = a['done'] == true;
                        final subject = a['subject'] as String? ?? '';
                        final color = AppColors.forSubject(subject);
                        return DenseListRow(
                          accent: color,
                          onTap: () => _toggle(a),
                          child: Row(
                            children: [
                              Icon(
                                done
                                    ? Icons.check_circle_rounded
                                    : Icons.radio_button_unchecked,
                                size: 22,
                                color: done ? AppColors.leaf : context.mutedInk,
                              ),
                              const SizedBox(width: AppSpace.md),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${a['type']} · ${a['title']}',
                                      style: TextStyle(
                                        fontWeight: FontWeight.w600,
                                        fontSize: 14,
                                        decoration: done
                                            ? TextDecoration.lineThrough
                                            : null,
                                        color: done
                                            ? context.mutedInk
                                            : context.ink,
                                      ),
                                    ),
                                    Text(
                                      subject,
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: context.mutedInk,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                done ? l10n.done : l10n.notDone,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: done
                                      ? AppColors.leaf
                                      : context.mutedInk,
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpace.page,
                        AppSpace.section,
                        AppSpace.page,
                        0,
                      ),
                      child: SectionHeader(l10n.grades),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpace.page,
                      ),
                      child: SoftCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              l10n.addGrade,
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            const SizedBox(height: AppSpace.md),
                            TextField(
                              controller: subjectCtrl,
                              decoration:
                                  InputDecoration(labelText: l10n.subject),
                            ),
                            const SizedBox(height: AppSpace.md),
                            TextField(
                              controller: scoreCtrl,
                              keyboardType: TextInputType.number,
                              decoration:
                                  InputDecoration(labelText: l10n.score),
                            ),
                            const SizedBox(height: AppSpace.md),
                            TextField(
                              controller: letterCtrl,
                              decoration:
                                  InputDecoration(labelText: l10n.letter),
                            ),
                            if (semesters.isNotEmpty) ...[
                              const SizedBox(height: AppSpace.md),
                              DropdownButtonFormField<String?>(
                                key: ValueKey(semesterId),
                                initialValue: semesterId,
                                decoration:
                                    InputDecoration(labelText: l10n.semester),
                                items: [
                                  DropdownMenuItem(
                                    value: null,
                                    child: Text(l10n.uncategorizedGrades),
                                  ),
                                  ...semesters.map(
                                    (s) => DropdownMenuItem(
                                      value: s['id'] as String,
                                      child: Text(s['name'] as String),
                                    ),
                                  ),
                                ],
                                onChanged: (v) =>
                                    setState(() => semesterId = v),
                              ),
                            ],
                            const SizedBox(height: AppSpace.section),
                            FilledButton(
                              onPressed: _addGrade,
                              child: Text(l10n.save),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpace.md),
                    if (grades.isEmpty)
                      EmptyHint(l10n.noGrades)
                    else
                      ...grades.map((g) {
                        final subject = '${g['subject']}';
                        final color = AppColors.forSubject(subject);
                        final sem = g['semester']?['name'] as String? ?? '';
                        final mark =
                            '${g['score'] ?? '—'} ${g['letter'] ?? ''}'.trim();
                        return DenseListRow(
                          accent: color,
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  sem.isEmpty ? subject : '$subject · $sem',
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              Text(
                                mark,
                                style: TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w700,
                                  color: color,
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                  ],
                ),
    );
  }
}
