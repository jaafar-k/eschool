import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/assignment_due_meta.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'assignment_detail_screen.dart';

class HomeworkListScreen extends StatefulWidget {
  const HomeworkListScreen({
    super.key,
    this.childId,
    this.role = 'STUDENT',
    this.userId,
    this.mineOnly = false,
    this.lockedCourseId,
    this.courseTitle,
  });

  final String? childId;
  final String role;
  final String? userId;
  /// Teachers: only assignments they created.
  final bool mineOnly;
  /// When set, list is scoped to this course (no course picker; shows all dates).
  final String? lockedCourseId;
  final String? courseTitle;

  @override
  State<HomeworkListScreen> createState() => _HomeworkListScreenState();
}

class _HomeworkListScreenState extends State<HomeworkListScreen> {
  List<Map<String, dynamic>> items = [];
  List<dynamic> courses = [];
  List<dynamic> classGroups = [];
  bool loading = true;
  String? error;
  String status = 'all';
  String? courseId;
  /// Teacher filter: null = all, `g:ID` = main class, `s:ID` = section.
  String? classFilter;
  DateTime? fromDate;
  String query = '';

  bool get isTeacher =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  bool get courseLocked =>
      widget.lockedCourseId != null && widget.lockedCourseId!.isNotEmpty;

  @override
  void initState() {
    super.initState();
    if (courseLocked) courseId = widget.lockedCourseId;
    _load();
  }

  @override
  void didUpdateWidget(covariant HomeworkListScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId ||
        oldWidget.mineOnly != widget.mineOnly) {
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final parts = <String>[];
      // Course page: all due dates; elsewhere students see upcoming only.
      if (!isTeacher && !courseLocked) parts.add('upcoming=true');
      if (widget.childId != null) parts.add('childId=${widget.childId}');
      if (!isTeacher && status != 'all') parts.add('status=$status');
      final effectiveCourseId = courseLocked ? widget.lockedCourseId : courseId;
      if (effectiveCourseId != null && effectiveCourseId.isNotEmpty) {
        parts.add('courseId=$effectiveCourseId');
      }
      if (isTeacher && !courseLocked && classFilter != null) {
        if (classFilter!.startsWith('g:')) {
          parts.add('classGroupId=${classFilter!.substring(2)}');
        } else if (classFilter!.startsWith('s:')) {
          parts.add('classId=${classFilter!.substring(2)}');
        }
      }
      if (fromDate != null) {
        final d = DateTime.utc(fromDate!.year, fromDate!.month, fromDate!.day);
        parts.add('from=${d.toIso8601String()}');
      }
      if (widget.mineOnly) parts.add('mine=true');
      final qs = parts.isEmpty ? '' : '?${parts.join('&')}';
      final childQ =
          widget.childId != null ? '?childId=${widget.childId}' : '';

      if (isTeacher && !courseLocked) {
        final results = await Future.wait([
          api.get('/assignments$qs'),
          api.get('/classes/groups'),
        ]);
        items = (results[0] as List).cast<Map<String, dynamic>>();
        classGroups = results[1] as List<dynamic>;
        courses = [];
      } else if (!isTeacher && !courseLocked) {
        final results = await Future.wait([
          api.get('/assignments$qs'),
          api.get('/courses$childQ'),
        ]);
        items = (results[0] as List).cast<Map<String, dynamic>>();
        courses = results[1] as List<dynamic>;
        classGroups = [];
      } else {
        items = (await api.get('/assignments$qs') as List)
            .cast<Map<String, dynamic>>();
        courses = [];
        classGroups = [];
      }
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  List<DropdownMenuItem<String?>> _classFilterItems(AppLocalizations l10n) {
    final items = <DropdownMenuItem<String?>>[
      DropdownMenuItem(
        value: null,
        child: Text(l10n.filterAll, overflow: TextOverflow.ellipsis),
      ),
    ];
    for (final g in classGroups) {
      final group = g as Map<String, dynamic>;
      final groupId = group['id'] as String;
      final groupName = group['name'] as String;
      items.add(
        DropdownMenuItem(
          value: 'g:$groupId',
          child: Text(
            l10n.filterWholeClass(groupName),
            overflow: TextOverflow.ellipsis,
          ),
        ),
      );
      for (final s in (group['sections'] as List? ?? [])) {
        final section = s as Map<String, dynamic>;
        items.add(
          DropdownMenuItem(
            value: 's:${section['id']}',
            child: Text(
              '  ${section['name']}',
              overflow: TextOverflow.ellipsis,
            ),
          ),
        );
      }
    }
    return items;
  }

  List<Map<String, dynamic>> get _filtered {
    return items.where((item) {
      final cls = item['class'] as Map?;
      final groupName = cls?['group']?['name'] as String?;
      return matchesSearch(query, [
        item['title'] as String?,
        item['subject'] as String?,
        cls?['name'] as String?,
        groupName,
      ]);
    }).toList();
  }

  String _classLabel(Map<String, dynamic> item) {
    final cls = item['class'] as Map?;
    if (cls == null) return '';
    final group = cls['group']?['name'] as String?;
    final section = cls['name'] as String? ?? '';
    if (group != null && group.isNotEmpty) return '$group · $section';
    return section;
  }

  Future<void> _toggle(Map<String, dynamic> item) async {
    final done = !(item['done'] == true);
    final body = <String, dynamic>{'done': done};
    if (widget.childId != null) body['studentId'] = widget.childId;
    await api.patch('/assignments/${item['id']}/completion', body);
    await _load();
  }

  Future<void> _open(Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: widget.role,
          userId: widget.userId,
          childId: widget.childId,
          canEdit: isTeacher,
          onChanged: _load,
        ),
      ),
    );
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final filtered = _filtered;
    final body = FloatingSearchLayer(
      value: query,
      onChanged: (v) => setState(() => query = v),
      glassNav: false,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.md,
              AppSpace.page,
              AppSpace.sm,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (!isTeacher)
                  Wrap(
                    spacing: AppSpace.sm,
                    runSpacing: AppSpace.sm,
                    children: [
                      FilterChip(
                        label: Text(l10n.filterAll),
                        selected: status == 'all',
                        onSelected: (_) {
                          setState(() => status = 'all');
                          _load();
                        },
                        visualDensity: VisualDensity.compact,
                      ),
                      FilterChip(
                        label: Text(l10n.filterUnfinished),
                        selected: status == 'undone',
                        onSelected: (_) {
                          setState(() => status = 'undone');
                          _load();
                        },
                        visualDensity: VisualDensity.compact,
                      ),
                      FilterChip(
                        label: Text(l10n.filterFinished),
                        selected: status == 'done',
                        onSelected: (_) {
                          setState(() => status = 'done');
                          _load();
                        },
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                if (!isTeacher) const SizedBox(height: AppSpace.md),
                Row(
                  children: [
                    if (!courseLocked)
                      Expanded(
                        child: isTeacher
                            ? DropdownButtonFormField<String?>(
                                key: ValueKey(classFilter),
                                initialValue: classFilter,
                                isExpanded: true,
                                isDense: true,
                                decoration: InputDecoration(
                                  labelText: l10n.filterClass,
                                  isDense: true,
                                ),
                                items: _classFilterItems(l10n),
                                onChanged: (v) {
                                  setState(() => classFilter = v);
                                  _load();
                                },
                              )
                            : DropdownButtonFormField<String?>(
                                initialValue: courseId,
                                isExpanded: true,
                                isDense: true,
                                decoration: InputDecoration(
                                  labelText: l10n.filterCourse,
                                  isDense: true,
                                ),
                                items: [
                                  DropdownMenuItem(
                                    value: null,
                                    child: Text(
                                      l10n.filterAll,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  ...courses.map(
                                    (c) => DropdownMenuItem(
                                      value: c['id'] as String,
                                      child: Text(
                                        c['name'] as String,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ),
                                ],
                                onChanged: (v) {
                                  setState(() => courseId = v);
                                  _load();
                                },
                              ),
                      ),
                    if (!courseLocked) const SizedBox(width: AppSpace.sm),
                    ActionChip(
                      avatar: Icon(
                        Icons.event_outlined,
                        size: 16,
                        color: fromDate != null
                            ? brandFg(primary)
                            : context.mutedInk,
                      ),
                      label: Text(
                        fromDate == null
                            ? l10n.filterDate
                            : formatDue(fromDate!.toIso8601String()),
                        style: const TextStyle(fontSize: 12),
                      ),
                      onPressed: () async {
                        final picked = await showDatePicker(
                          context: context,
                          firstDate: DateTime.now().subtract(
                            Duration(days: courseLocked ? 365 : 30),
                          ),
                          lastDate:
                              DateTime.now().add(const Duration(days: 180)),
                          initialDate: fromDate ?? DateTime.now(),
                        );
                        if (picked != null) {
                          setState(() => fromDate = picked);
                          await _load();
                        }
                      },
                    ),
                    if (fromDate != null)
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        icon: const Icon(Icons.clear, size: 18),
                        onPressed: () {
                          setState(() => fromDate = null);
                          _load();
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: RefreshIndicator(
              color: brandFg(primary),
              onRefresh: _load,
              child: loading
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        SizedBox(
                          height: MediaQuery.sizeOf(context).height * 0.35,
                          child:
                              const Center(child: CircularProgressIndicator()),
                        ),
                      ],
                    )
                  : error != null
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          children: [
                            SizedBox(
                              height: MediaQuery.sizeOf(context).height * 0.35,
                              child: Center(child: Text(error!)),
                            ),
                          ],
                        )
                      : filtered.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: floatingListPadding(
                                context,
                                glassNav: false,
                              ),
                              children: [
                                EmptyHint(
                                  l10n.noAssignments,
                                  icon: Icons.assignment_outlined,
                                ),
                              ],
                            )
                          : ListView.builder(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: floatingListPadding(
                                context,
                                glassNav: false,
                              ),
                              itemCount: filtered.length,
                              itemBuilder: (context, i) {
                                final item = filtered[i];
                                final done = item['done'] == true;
                                final subject =
                                    item['subject'] as String? ?? '';
                                final color = AppColors.forSubject(subject);
                                final isTest =
                                    (item['type'] as String?) == 'TEST';
                                final classLabel = _classLabel(item);
                                return DenseListRow(
                                  accent: color,
                                  onTap: () => _open(item),
                                  child: Row(
                                    children: [
                                      if (!isTeacher)
                                        IconButton(
                                          icon: Icon(
                                            done
                                                ? Icons.check_circle_rounded
                                                : Icons.radio_button_unchecked,
                                            size: 22,
                                            color: done
                                                ? AppColors.leaf
                                                : context.mutedInk,
                                          ),
                                          onPressed: () => _toggle(item),
                                        ),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    item['title'] as String,
                                                    style: TextStyle(
                                                      fontSize: 14.5,
                                                      fontWeight:
                                                          FontWeight.w600,
                                                      decoration: !isTeacher &&
                                                              done
                                                          ? TextDecoration
                                                              .lineThrough
                                                          : null,
                                                      color: !isTeacher && done
                                                          ? context.mutedInk
                                                          : context.ink,
                                                    ),
                                                  ),
                                                ),
                                                if (isTest)
                                                  Icon(
                                                    Icons.quiz_outlined,
                                                    size: 16,
                                                    color: context.mutedInk,
                                                  ),
                                              ],
                                            ),
                                            const SizedBox(height: 2),
                                            AssignmentDueMeta(
                                              dueAt: item['dueAt'] as String,
                                              subject: courseLocked
                                                  ? (isTeacher &&
                                                          classLabel.isNotEmpty
                                                      ? classLabel
                                                      : null)
                                                  : (isTeacher &&
                                                          classLabel.isNotEmpty
                                                      ? '$subject · $classLabel'
                                                      : subject),
                                              style: TextStyle(
                                                fontSize: 12,
                                                color: context.mutedInk,
                                              ),
                                            ),
                                          ],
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
            ),
          ),
        ],
      ),
    );

    if (!courseLocked) return body;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: Text(
          widget.courseTitle != null && widget.courseTitle!.isNotEmpty
              ? l10n.courseHomeworkTitle(widget.courseTitle!)
              : l10n.courseHomework,
        ),
      ),
      body: body,
    );
  }
}
