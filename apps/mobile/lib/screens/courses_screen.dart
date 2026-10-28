import 'dart:async';

import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart' show formatDue;
import '../theme.dart';
import '../widgets/assignment_due_meta.dart';
import '../widgets/comments_panel.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'assignment_detail_screen.dart';
import 'homework_list_screen.dart';
import 'lesson_detail_screen.dart';

class CoursesScreen extends StatefulWidget {
  const CoursesScreen({
    super.key,
    this.childId,
    this.role = 'STUDENT',
    this.userId,
    this.searchActive = true,
  });

  final String? childId;
  final String role;
  final String? userId;
  /// Show search FAB above shell nav only when this tab is visible.
  final bool searchActive;

  @override
  State<CoursesScreen> createState() => _CoursesScreenState();
}

class _CoursesScreenState extends State<CoursesScreen> {
  static const _pageSize = 50;

  List<dynamic> courses = [];
  bool loading = true;
  bool loadingMore = false;
  bool hasMore = false;
  String? error;
  String query = '';
  Timer? _searchDebounce;
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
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
  void didUpdateWidget(covariant CoursesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId) _load(reset: true);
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

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        loading = true;
        error = null;
        courses = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : courses.length;
      final parts = <String>[
        'limit=$_pageSize',
        'offset=$offset',
      ];
      final q = query.trim();
      if (q.isNotEmpty) {
        parts.add('q=${Uri.encodeQueryComponent(q)}');
      }
      if (widget.childId != null) {
        parts.add('childId=${Uri.encodeQueryComponent(widget.childId!)}');
      }
      final data =
          await api.get('/courses?${parts.join('&')}') as Map<String, dynamic>;
      final page = data['courses'] as List<dynamic>? ?? [];
      if (!mounted) return;
      setState(() {
        courses = reset ? page : [...courses, ...page];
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

  Future<void> _openCourse(Map<String, dynamic> course) async {
    final q = widget.childId != null ? '?childId=${widget.childId}' : '';
    final detail =
        await api.get('/courses/${course['id']}$q') as Map<String, dynamic>;
    if (!mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => CourseDetailScreen(
          course: detail,
          childId: widget.childId,
          role: widget.role,
          userId: widget.userId,
          onChanged: () => _load(reset: true),
        ),
      ),
    );
    await _load(reset: true);
  }

  List<Map<String, dynamic>> get _filtered {
    return courses.cast<Map<String, dynamic>>().toList();
  }

  /// Class/section label for grouping (e.g. "Grade 5 · 5-A").
  static String _sectionLabel(Map<String, dynamic> course, String fallback) {
    final cls = course['class'] as Map?;
    final groupName = cls?['group']?['name'] as String?;
    final sectionName = cls?['name'] as String?;
    final label = [
      if (groupName != null && groupName.isNotEmpty) groupName,
      if (sectionName != null && sectionName.isNotEmpty) sectionName,
    ].join(' · ');
    return label.isNotEmpty ? label : fallback;
  }

  static String _sectionKey(Map<String, dynamic> course) {
    final cls = course['class'] as Map?;
    return (cls?['id'] as String?) ??
        _sectionLabel(course, '__none__');
  }

  /// Courses grouped by class/section, labels sorted.
  List<({String label, List<Map<String, dynamic>> courses})> _grouped(
    List<Map<String, dynamic>> filtered,
    String uncategorized,
  ) {
    final map = <String, ({String label, List<Map<String, dynamic>> courses})>{};
    for (final c in filtered) {
      final key = _sectionKey(c);
      final label = _sectionLabel(c, uncategorized);
      final bucket = map.putIfAbsent(
        key,
        () => (label: label, courses: <Map<String, dynamic>>[]),
      );
      bucket.courses.add(c);
    }
    final groups = map.values.toList()
      ..sort((a, b) => a.label.toLowerCase().compareTo(b.label.toLowerCase()));
    return groups;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final filtered = _filtered;
    final groups = _grouped(filtered, l10n.uncategorizedGrades);
    final listPad = floatingListPadding(context, glassNav: true).add(
      const EdgeInsets.only(
        left: AppSpace.page,
        right: AppSpace.page,
        top: AppSpace.md,
      ),
    );

    return FloatingSearchLayer(
      value: query,
      onChanged: _onQueryChanged,
      chromeActive: widget.searchActive,
      child: RefreshIndicator(
        color: brandFg(primary),
        onRefresh: () => _load(reset: true),
        child: loading
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  SizedBox(
                    height: MediaQuery.sizeOf(context).height * 0.4,
                    child: const Center(child: CircularProgressIndicator()),
                  ),
                ],
              )
            : error != null
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      SizedBox(
                        height: MediaQuery.sizeOf(context).height * 0.4,
                        child: Center(
                          child: Text(
                            error!,
                            style: const TextStyle(color: AppColors.danger),
                          ),
                        ),
                      ),
                    ],
                  )
                : filtered.isEmpty
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: listPad,
                        children: [
                          EmptyHint(
                            l10n.noCourses,
                            icon: Icons.menu_book_outlined,
                          ),
                        ],
                      )
                    : ListView.builder(
                        controller: _scroll,
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: listPad,
                        itemCount: groups.length + (loadingMore ? 1 : 0),
                        itemBuilder: (context, gi) {
                          if (gi >= groups.length) {
                            return const Padding(
                              padding: EdgeInsets.symmetric(vertical: 16),
                              child: Center(
                                child: SizedBox(
                                  width: 24,
                                  height: 24,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                ),
                              ),
                            );
                          }
                          final group = groups[gi];
                          return HomeSectionCard(
                            title: group.label,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                for (var i = 0; i < group.courses.length; i++)
                                  _CourseRow(
                                    course: group.courses[i],
                                    teacherFallback: l10n.teacherLabel,
                                    chaptersLabel: l10n.chaptersCount(
                                      (group.courses[i]['_count']?['chapters']
                                              as int?) ??
                                          0,
                                    ),
                                    showDivider: i < group.courses.length - 1,
                                    onTap: () => _openCourse(group.courses[i]),
                                  ),
                              ],
                            ),
                          );
                        },
                      ),
      ),
    );
  }
}

class _CourseRow extends StatelessWidget {
  const _CourseRow({
    required this.course,
    required this.teacherFallback,
    required this.chaptersLabel,
    required this.onTap,
    this.showDivider = true,
  });

  final Map<String, dynamic> course;
  final String teacherFallback;
  final String chaptersLabel;
  final VoidCallback onTap;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    final color = AppColors.forSubject(course['name'] as String);
    final teacher = course['teacher'];
    final teacherName = teacher != null
        ? '${teacher['firstName']} ${teacher['lastName']}'
        : teacherFallback;
    final unfinished = course['unfinishedCount'] as int? ?? 0;

    return DenseListRow(
      accent: color,
      onTap: onTap,
      showDivider: showDivider,
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  course['name'] as String,
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '$teacherName · $chaptersLabel',
                  style: TextStyle(
                    color: context.mutedInk,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
          if (unfinished > 0)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: AppSpace.sm),
              child: Text(
                '$unfinished',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.secondary,
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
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
  }
}

class CourseDetailScreen extends StatefulWidget {
  const CourseDetailScreen({
    super.key,
    required this.course,
    this.childId,
    this.role = 'STUDENT',
    this.userId,
    this.onChanged,
  });

  final Map<String, dynamic> course;
  final String? childId;
  final String role;
  final String? userId;
  final VoidCallback? onChanged;

  @override
  State<CourseDetailScreen> createState() => _CourseDetailScreenState();
}

class _CourseDetailScreenState extends State<CourseDetailScreen> {
  late Map<String, dynamic> course;
  bool unfinishedExpanded = true;

  bool get canEdit =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  /// Same-subject section courses for the shared-chapter picker.
  List<Map<String, dynamic>> get siblingCourses {
    final raw = course['siblingCourses'] as List?;
    if (raw != null && raw.isNotEmpty) {
      return raw.cast<Map<String, dynamic>>();
    }
    final ids = (course['siblingCourseIds'] as List?) ?? [course['id']];
    return [
      for (final id in ids)
        {
          'id': id as String,
          'label': course['class'] is Map
              ? [
                  if ((course['class'] as Map)['group']?['name'] != null)
                    (course['class'] as Map)['group']['name'],
                  (course['class'] as Map)['name'],
                ].whereType<String>().join(' · ')
              : '',
        },
    ];
  }

  @override
  void initState() {
    super.initState();
    course = widget.course;
    final unfinished =
        (course['unfinishedAssignments'] as List?) ?? const [];
    unfinishedExpanded = unfinished.isNotEmpty;
  }

  Future<void> _reload() async {
    final q = widget.childId != null ? '?childId=${widget.childId}' : '';
    final detail =
        await api.get('/courses/${course['id']}$q') as Map<String, dynamic>;
    setState(() => course = detail);
    widget.onChanged?.call();
  }

  Future<void> _toggle(Map<String, dynamic> item) async {
    final done = !(item['done'] == true);
    final body = <String, dynamic>{'done': done};
    if (widget.childId != null) body['studentId'] = widget.childId;
    await api.patch('/assignments/${item['id']}/completion', body);
    await _reload();
  }

  Future<void> _openAssignment(Map<String, dynamic> a) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: a['id'] as String,
          role: widget.role,
          userId: widget.userId,
          childId: widget.childId,
          canEdit: canEdit,
          onChanged: _reload,
        ),
      ),
    );
    await _reload();
  }

  Future<void> _openLesson(Map<String, dynamic> lesson) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LessonDetailScreen(
          lesson: lesson,
          role: widget.role,
          userId: widget.userId,
          canEdit: canEdit,
          onChanged: _reload,
        ),
      ),
    );
    await _reload();
  }

  Future<void> _openAllHomework() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => HomeworkListScreen(
          lockedCourseId: course['id'] as String,
          courseTitle: course['name'] as String?,
          childId: widget.childId,
          role: widget.role,
          userId: widget.userId,
        ),
      ),
    );
    await _reload();
  }

  Widget _unfinishedTile(
    Map<String, dynamic> a,
    Color color, {
    required bool showDivider,
  }) {
    final done = a['done'] == true;
    return DenseListRow(
      accent: color,
      showDivider: showDivider,
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.md,
        vertical: AppSpace.rowV,
      ),
      onTap: () => _openAssignment(a),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  a['title'] as String,
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 14.5,
                    decoration: done ? TextDecoration.lineThrough : null,
                    color: done ? context.mutedInk : context.ink,
                  ),
                ),
                const SizedBox(height: 2),
                AssignmentDueMeta(
                  dueAt: a['dueAt'] as String,
                  style: TextStyle(
                    fontSize: 12,
                    color: context.mutedInk,
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            icon: Icon(
              done
                  ? Icons.check_circle_rounded
                  : Icons.radio_button_unchecked,
              size: 22,
              color: done ? AppColors.leaf : context.mutedInk,
            ),
            onPressed: () => _toggle(a),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final chapters = (course['chapters'] as List?) ?? [];
    final unfinished =
        (course['unfinishedAssignments'] as List?)?.cast<Map<String, dynamic>>() ??
            [];
    final color = AppColors.forSubject(course['name'] as String);
    final teacher = course['teacher'];
    final teacherName = teacher != null
        ? '${teacher['firstName']} ${teacher['lastName']}'
        : '';
    final description = course['description'] as String?;
    final ink = context.ink;
    final muted = context.mutedInk;
    final unfinishedLabel = unfinished.isEmpty
        ? l10n.unfinishedWork
        : '${l10n.unfinishedWork} · ${unfinished.length}';
    final cardHeight = (MediaQuery.sizeOf(context).height * 0.34)
        .clamp(180.0, 320.0);

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(course['name'] as String)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if ((description != null && description.isNotEmpty) ||
              teacherName.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.md,
                AppSpace.page,
                AppSpace.sm,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (description != null && description.isNotEmpty)
                    Text(
                      description,
                      style: TextStyle(
                        fontSize: 13.5,
                        height: 1.4,
                        color: ink,
                      ),
                    ),
                  if (teacherName.isNotEmpty) ...[
                    if (description != null && description.isNotEmpty)
                      const SizedBox(height: AppSpace.sm),
                    Row(
                      children: [
                        Icon(
                          Icons.person_outline_rounded,
                          size: 18,
                          color: muted,
                        ),
                        const SizedBox(width: AppSpace.sm),
                        Expanded(
                          child: Text(
                            teacherName,
                            style: TextStyle(
                              color: muted,
                              fontWeight: FontWeight.w500,
                              fontSize: 13,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Material(
                  color: Colors.transparent,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpace.xs,
                      AppSpace.sm,
                      AppSpace.xs,
                      AppSpace.md,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            onTap: () => setState(
                              () => unfinishedExpanded = !unfinishedExpanded,
                            ),
                            borderRadius: BorderRadius.circular(
                              AppSpace.homeCardRadius,
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                vertical: 2,
                                horizontal: 2,
                              ),
                              child: Row(
                                children: [
                                  unfinishedExpanded
                                      ? Icon(
                                          Icons.expand_more_rounded,
                                          size: 22,
                                          color: muted,
                                        )
                                      : DirectionalIcon(
                                          Icons.chevron_right_rounded,
                                          size: 22,
                                          color: muted,
                                        ),
                                  const SizedBox(width: 2),
                                  Flexible(
                                    child: Text(
                                      unfinishedLabel,
                                      style: TextStyle(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w700,
                                        color: ink,
                                        height: 1.2,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                        InkWell(
                          onTap: _openAllHomework,
                          borderRadius: BorderRadius.circular(8),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 4,
                              vertical: 4,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  l10n.viewAll,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: muted,
                                  ),
                                ),
                                DirectionalIcon(
                                  Icons.chevron_right_rounded,
                                  size: 20,
                                  color: muted,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (unfinishedExpanded)
                  SizedBox(
                    height: cardHeight,
                    child: SoftCard(
                      padding: EdgeInsets.zero,
                      bordered: false,
                      radius: AppSpace.homeCardRadius,
                      fill: true,
                      child: unfinished.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              children: [
                                EmptyHint(
                                  l10n.noAssignments,
                                  icon: Icons.assignment_outlined,
                                  compact: true,
                                ),
                              ],
                            )
                          : ListView.builder(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: const EdgeInsets.symmetric(
                                vertical: AppSpace.sm,
                              ),
                              itemCount: unfinished.length,
                              itemBuilder: (context, i) => _unfinishedTile(
                                unfinished[i],
                                color,
                                showDivider: i < unfinished.length - 1,
                              ),
                            ),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.section,
              AppSpace.page,
              0,
            ),
            child: Row(
              children: [
                Expanded(
                  child: SectionHeader(l10n.chapters, count: chapters.length),
                ),
                if (canEdit)
                  IconButton(
                    tooltip: l10n.addChapter,
                    icon: const Icon(Icons.add_rounded),
                    onPressed: () async {
                      await ChapterEditHelper.addChapter(
                        context,
                        course['id'] as String,
                        _reload,
                        siblingCourses: siblingCourses,
                      );
                    },
                  ),
              ],
            ),
          ),
          Expanded(
            child: chapters.isEmpty
                ? ListView(
                    padding: const EdgeInsets.only(bottom: AppSpace.lg),
                    children: [
                      EmptyHint(l10n.noChapters),
                      if (canEdit)
                        Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpace.page,
                          ),
                          child: OutlinedButton.icon(
                            onPressed: () async {
                              await ChapterEditHelper.addChapter(
                                context,
                                course['id'] as String,
                                _reload,
                                siblingCourses: siblingCourses,
                              );
                            },
                            icon: const Icon(Icons.add_rounded),
                            label: Text(l10n.addChapter),
                          ),
                        ),
                    ],
                  )
                : ListView.builder(
                    padding: const EdgeInsets.only(bottom: AppSpace.lg),
                    itemCount: chapters.length,
                    itemBuilder: (context, i) {
                      final chapter = chapters[i] as Map<String, dynamic>;
                      final lessons = (chapter['lessons'] as List?) ?? [];
                      final createdAt = chapter['createdAt'] as String?;
                      final chapterDate =
                          createdAt != null ? formatDue(createdAt) : null;
                      final subtitleParts = <String>[
                        l10n.lessonsCount(lessons.length),
                        if (chapterDate != null) chapterDate,
                      ];
                      return Theme(
                        data: Theme.of(context)
                            .copyWith(dividerColor: Colors.transparent),
                        child: ExpansionTile(
                          controlAffinity: ListTileControlAffinity.leading,
                          tilePadding: const EdgeInsets.symmetric(
                            horizontal: AppSpace.page,
                            vertical: 0,
                          ),
                          childrenPadding: const EdgeInsets.fromLTRB(
                            AppSpace.page + 32,
                            0,
                            AppSpace.page,
                            AppSpace.md,
                          ),
                          title: Text(
                            chapter['title'] as String,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 14.5,
                            ),
                          ),
                          subtitle: Text(
                            subtitleParts.join(' · '),
                            style: TextStyle(color: muted, fontSize: 12),
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                icon: const Icon(
                                  Icons.chat_bubble_outline,
                                  size: 18,
                                ),
                                onPressed: () {
                                  showModalBottomSheet(
                                    context: context,
                                    isScrollControlled: true,
                                    builder: (ctx) => SizedBox(
                                      height:
                                          MediaQuery.of(ctx).size.height * 0.7,
                                      child: Column(
                                        children: [
                                          Padding(
                                            padding: const EdgeInsets.all(
                                              AppSpace.md,
                                            ),
                                            child: Text(
                                              chapter['title'] as String,
                                              style: const TextStyle(
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ),
                                          const Divider(height: 1),
                                          Expanded(
                                            child: ListView(
                                              children: [
                                                CommentsPanel(
                                                  targetType: 'CHAPTER',
                                                  targetId:
                                                      chapter['id'] as String,
                                                  canComment: true,
                                                  currentUserId: widget.userId,
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  );
                                },
                              ),
                              if (canEdit) ...[
                                IconButton(
                                  tooltip: l10n.editChapter,
                                  icon: const Icon(
                                    Icons.edit_outlined,
                                    size: 18,
                                  ),
                                  onPressed: () async {
                                    await ChapterEditHelper.editChapter(
                                      context,
                                      chapter,
                                      _reload,
                                    );
                                  },
                                ),
                                IconButton(
                                  tooltip: l10n.addLesson,
                                  icon: const Icon(
                                    Icons.add_rounded,
                                    size: 18,
                                  ),
                                  onPressed: () async {
                                    await ChapterEditHelper.addLesson(
                                      context,
                                      chapter['id'] as String,
                                      _reload,
                                      siblingCourses: siblingCourses,
                                      currentCourseId:
                                          course['id'] as String,
                                    );
                                  },
                                ),
                              ],
                            ],
                          ),
                          children: [
                            if (lessons.isEmpty)
                              Text(
                                l10n.noLessons,
                                style: TextStyle(color: muted),
                              )
                            else
                              ...lessons.map(
                                (l) {
                                  final lesson = l as Map<String, dynamic>;
                                  final hasVideo = lesson['hasVideo'] == true;
                                  return ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                    onTap: () => _openLesson(lesson),
                                    leading: Icon(
                                      hasVideo
                                          ? Icons.play_circle_outline
                                          : Icons.menu_book_outlined,
                                      size: 20,
                                      color: muted,
                                    ),
                                    title: Text(
                                      lesson['title'] as String,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w500,
                                        fontSize: 13.5,
                                      ),
                                    ),
                                    subtitle: (lesson['description'] as String?)
                                                ?.isNotEmpty ==
                                            true
                                        ? Text(
                                            lesson['description'] as String,
                                          )
                                        : null,
                                    trailing: DirectionalIcon(
                                      Icons.chevron_right_rounded,
                                      size: 18,
                                    ),
                                  );
                                },
                              ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
