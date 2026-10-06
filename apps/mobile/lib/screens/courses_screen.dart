import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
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
  List<dynamic> courses = [];
  bool loading = true;
  String? error;
  String query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant CoursesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId) _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final q = widget.childId != null ? '?childId=${widget.childId}' : '';
      courses = await api.get('/courses$q') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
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
          onChanged: _load,
        ),
      ),
    );
    await _load();
  }

  List<Map<String, dynamic>> get _filtered {
    return courses
        .where((c) {
          final teacher = c['teacher'];
          final teacherName = teacher != null
              ? '${teacher['firstName']} ${teacher['lastName']}'
              : '';
          final cls = c['class'] as Map?;
          return matchesSearch(query, [
            c['name'] as String?,
            teacherName,
            c['description'] as String?,
            cls?['name'] as String?,
            cls?['group']?['name'] as String?,
          ]);
        })
        .cast<Map<String, dynamic>>()
        .toList();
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
      onChanged: (v) => setState(() => query = v),
      chromeActive: widget.searchActive,
      child: RefreshIndicator(
        color: primary,
        onRefresh: _load,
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
                            style: const TextStyle(color: AppColors.coral),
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
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: listPad,
                        itemCount: groups.length,
                        itemBuilder: (context, gi) {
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
              padding: const EdgeInsets.only(right: AppSpace.sm),
              child: Text(
                '$unfinished',
                style: const TextStyle(
                  color: AppColors.coral,
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
                ),
              ),
            ),
          Icon(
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

  bool get canEdit =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  @override
  void initState() {
    super.initState();
    course = widget.course;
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

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(course['name'] as String)),
      body: ListView(
        padding: const EdgeInsets.only(bottom: AppSpace.lg),
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if ((course['description'] as String?)?.isNotEmpty == true)
                  Text(
                    course['description'] as String,
                    style: const TextStyle(fontSize: 13.5, height: 1.4),
                  ),
                if (teacherName.isNotEmpty) ...[
                  const SizedBox(height: AppSpace.sm),
                  Text(
                    '${l10n.teacherLabel}: $teacherName',
                    style: TextStyle(
                      color: context.mutedInk,
                      fontWeight: FontWeight.w500,
                      fontSize: 13,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const Divider(height: 1),
          DenseListRow(
            onTap: _openAllHomework,
            child: Row(
              children: [
                Icon(
                  Icons.assignment_outlined,
                  size: 22,
                  color: color,
                ),
                const SizedBox(width: AppSpace.md),
                Expanded(
                  child: Text(
                    l10n.courseHomework,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                Icon(
                  Icons.chevron_right_rounded,
                  size: 20,
                  color: context.mutedInk,
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.md,
              AppSpace.page,
              0,
            ),
            child: SectionHeader(l10n.unfinishedWork, count: unfinished.length),
          ),
          if (unfinished.isEmpty)
            EmptyHint(l10n.noAssignments)
          else
            ...unfinished.map((a) {
              final done = a['done'] == true;
              return DenseListRow(
                accent: color,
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
                              decoration:
                                  done ? TextDecoration.lineThrough : null,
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
            }),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.section,
              AppSpace.page,
              0,
            ),
            child: SectionHeader(l10n.chapters, count: chapters.length),
          ),
          if (chapters.isEmpty)
            EmptyHint(l10n.noChapters)
          else
            ...chapters.map((ch) {
              final chapter = ch as Map<String, dynamic>;
              final lessons = (chapter['lessons'] as List?) ?? [];
              return Theme(
                data: Theme.of(context)
                    .copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  tilePadding: const EdgeInsets.symmetric(
                    horizontal: AppSpace.page,
                    vertical: 0,
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(
                    AppSpace.page,
                    0,
                    AppSpace.page,
                    AppSpace.md,
                  ),
                  leading: Container(
                    width: AppSpace.accentBar + 2,
                    margin: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(
                      color: color,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  title: Text(
                    chapter['title'] as String,
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 14.5,
                    ),
                  ),
                  subtitle: Text(
                    l10n.lessonsCount(lessons.length),
                    style: TextStyle(color: context.mutedInk, fontSize: 12),
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        icon: const Icon(Icons.chat_bubble_outline, size: 18),
                        onPressed: () {
                          showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            builder: (ctx) => SizedBox(
                              height: MediaQuery.of(ctx).size.height * 0.7,
                              child: Column(
                                children: [
                                  Padding(
                                    padding: const EdgeInsets.all(AppSpace.md),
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
                                          targetId: chapter['id'] as String,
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
                      if (canEdit)
                        IconButton(
                          icon: const Icon(Icons.edit_outlined, size: 18),
                          onPressed: () async {
                            await ChapterEditHelper.editChapter(
                              context,
                              chapter,
                              _reload,
                            );
                          },
                        ),
                    ],
                  ),
                  children: lessons.isEmpty
                      ? [
                          Text(
                            l10n.noLessons,
                            style: TextStyle(color: context.mutedInk),
                          ),
                        ]
                      : lessons
                          .map(
                            (l) => ListTile(
                              contentPadding: EdgeInsets.zero,
                              dense: true,
                              onTap: () =>
                                  _openLesson(l as Map<String, dynamic>),
                              leading: Icon(
                                Icons.play_circle_outline,
                                size: 20,
                                color: context.mutedInk,
                              ),
                              title: Text(
                                l['title'] as String,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w500,
                                  fontSize: 13.5,
                                ),
                              ),
                              subtitle: (l['description'] as String?)
                                          ?.isNotEmpty ==
                                      true
                                  ? Text(l['description'] as String)
                                  : null,
                              trailing: const Icon(
                                Icons.chevron_right_rounded,
                                size: 18,
                              ),
                            ),
                          )
                          .toList(),
                ),
              );
            }),
        ],
      ),
    );
  }
}
