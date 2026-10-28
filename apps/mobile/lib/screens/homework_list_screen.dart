import 'dart:async';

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
  static const _pageSize = 50;

  List<Map<String, dynamic>> items = [];
  List<dynamic> courses = [];
  List<dynamic> classGroups = [];
  bool loading = true;
  bool loadingMore = false;
  bool hasMore = false;
  String? error;
  String status = 'all';
  String? courseId;
  /// Teacher filter: null = all, `g:ID` = main class, `s:ID` = section.
  String? classFilter;
  DateTime? fromDate;
  String query = '';
  Timer? _searchDebounce;
  final _scroll = ScrollController();
  bool _filtersLoaded = false;

  bool get isTeacher =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  bool get courseLocked =>
      widget.lockedCourseId != null && widget.lockedCourseId!.isNotEmpty;

  @override
  void initState() {
    super.initState();
    if (courseLocked) courseId = widget.lockedCourseId;
    _scroll.addListener(_onScroll);
    _load(reset: true);
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant HomeworkListScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId ||
        oldWidget.mineOnly != widget.mineOnly) {
      _filtersLoaded = false;
      _load(reset: true);
    }
  }

  void _onScroll() {
    if (!_scroll.hasClients || loadingMore || !hasMore || loading) return;
    final pos = _scroll.position;
    if (pos.pixels >= pos.maxScrollExtent - 120) {
      _load(reset: false);
    }
  }

  void _onQueryChanged(String value) {
    setState(() => query = value);
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      _load(reset: true);
    });
  }

  Future<void> _ensureFilters() async {
    if (_filtersLoaded || courseLocked) return;
    if (isTeacher) {
      classGroups =
          await api.getAllPages('/classes/groups', itemsKey: 'groups');
      courses = [];
    } else {
      final coursePath = widget.childId != null
          ? '/courses?childId=${Uri.encodeQueryComponent(widget.childId!)}'
          : '/courses';
      courses = await api.getAllPages(coursePath, itemsKey: 'courses');
      classGroups = [];
    }
    _filtersLoaded = true;
  }

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        loading = true;
        error = null;
        items = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : items.length;
      final parts = <String>[
        'limit=$_pageSize',
        'offset=$offset',
      ];
      // Course page: all due dates; elsewhere students see upcoming only.
      if (!isTeacher && !courseLocked) parts.add('upcoming=true');
      if (widget.childId != null) {
        parts.add('childId=${Uri.encodeQueryComponent(widget.childId!)}');
      }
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
      final q = query.trim();
      if (q.isNotEmpty) {
        parts.add('q=${Uri.encodeQueryComponent(q)}');
      }

      final futures = <Future>[
        api.get('/assignments?${parts.join('&')}'),
      ];
      if (reset && !courseLocked && !_filtersLoaded) {
        futures.add(_ensureFilters());
      }
      final results = await Future.wait(futures);
      final data = results[0] as Map<String, dynamic>;
      final page = (data['assignments'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>();
      if (!mounted) return;
      setState(() {
        items = reset ? page : [...items, ...page];
        hasMore = data['hasMore'] == true;
      });
    } catch (e) {
      if (!mounted) return;
      if (reset) {
        error = e.toString().replaceFirst('Exception: ', '');
      }
    } finally {
      if (mounted) {
        setState(() {
          loading = false;
          loadingMore = false;
        });
      }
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
    await _load(reset: true);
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
          onChanged: () => _load(reset: true),
        ),
      ),
    );
    await _load(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final body = FloatingSearchLayer(
      value: query,
      onChanged: _onQueryChanged,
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
                          _load(reset: true);
                        },
                        visualDensity: VisualDensity.compact,
                      ),
                      FilterChip(
                        label: Text(l10n.filterUnfinished),
                        selected: status == 'undone',
                        onSelected: (_) {
                          setState(() => status = 'undone');
                          _load(reset: true);
                        },
                        visualDensity: VisualDensity.compact,
                      ),
                      FilterChip(
                        label: Text(l10n.filterFinished),
                        selected: status == 'done',
                        onSelected: (_) {
                          setState(() => status = 'done');
                          _load(reset: true);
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
                                  _load(reset: true);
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
                                  _load(reset: true);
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
                          await _load(reset: true);
                        }
                      },
                    ),
                    if (fromDate != null)
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        icon: const Icon(Icons.clear, size: 18),
                        onPressed: () {
                          setState(() => fromDate = null);
                          _load(reset: true);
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
              onRefresh: () => _load(reset: true),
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
                      : items.isEmpty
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
                              controller: _scroll,
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: floatingListPadding(
                                context,
                                glassNav: false,
                              ),
                              itemCount: items.length + (loadingMore ? 1 : 0),
                              itemBuilder: (context, i) {
                                if (i >= items.length) {
                                  return const Padding(
                                    padding: EdgeInsets.all(16),
                                    child: Center(
                                      child: CircularProgressIndicator(),
                                    ),
                                  );
                                }
                                final item = items[i];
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
