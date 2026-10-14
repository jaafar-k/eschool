import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'class_students_screen.dart';

/// Teacher Classes tab: main classes with sections they teach in.
class TeacherClassesScreen extends StatefulWidget {
  const TeacherClassesScreen({super.key, required this.userId});

  final String userId;

  @override
  State<TeacherClassesScreen> createState() => _TeacherClassesScreenState();
}

class _TeacherClassesScreenState extends State<TeacherClassesScreen> {
  List<dynamic> groups = [];
  bool loading = true;
  String? error;
  String query = '';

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
      groups = await api.get('/classes/groups') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  List<Map<String, dynamic>> get _flatSections {
    final out = <Map<String, dynamic>>[];
    for (final g in groups) {
      final group = g as Map<String, dynamic>;
      for (final s in (group['sections'] as List? ?? [])) {
        final section = Map<String, dynamic>.from(s as Map);
        section['_groupName'] = group['name'];
        section['_groupId'] = group['id'];
        out.add(section);
      }
    }
    return out.where((c) {
      return matchesSearch(query, [
        c['name'] as String?,
        c['_groupName'] as String?,
        c['gradeLevel'] as String?,
        c['sectionCode'] as String?,
      ]);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final listPad = floatingListPadding(context, glassNav: false);
    final items = loading || error != null ? <Map<String, dynamic>>[] : _flatSections;

    return FloatingSearchLayer(
      value: query,
      onChanged: (v) => setState(() => query = v),
      glassNav: false,
      child: RefreshIndicator(
        color: brandFg(primary),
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
                            style: const TextStyle(color: AppColors.danger),
                          ),
                        ),
                      ),
                    ],
                  )
                : items.isEmpty
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: listPad,
                        children: [
                          EmptyHint(
                            l10n.nothingToShow,
                            icon: Icons.class_outlined,
                          ),
                        ],
                      )
                    : ListView.builder(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: listPad,
                        itemCount: items.length,
                        itemBuilder: (context, i) {
                          final c = items[i];
                          final count =
                              (c['_count']?['enrollments'] as int?) ?? 0;
                          final groupName = c['_groupName'] as String? ?? '';
                          final color = AppColors.forSubject(
                            groupName.isNotEmpty
                                ? groupName
                                : c['name'] as String,
                          );
                          return DenseListRow(
                            accent: color,
                            onTap: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => TeacherClassDetailScreen(
                                    classId: c['id'] as String,
                                    className: groupName.isNotEmpty
                                        ? '$groupName · ${c['name']}'
                                        : c['name'] as String,
                                    teacherId: widget.userId,
                                  ),
                                ),
                              );
                            },
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        c['name'] as String,
                                        style: const TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        [
                                          if (groupName.isNotEmpty) groupName,
                                          l10n.studentsCount(count),
                                        ].join(' · '),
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
    );
  }
}

class TeacherClassDetailScreen extends StatefulWidget {
  const TeacherClassDetailScreen({
    super.key,
    required this.classId,
    required this.className,
    required this.teacherId,
  });

  final String classId;
  final String className;
  final String teacherId;

  @override
  State<TeacherClassDetailScreen> createState() =>
      _TeacherClassDetailScreenState();
}

class _TeacherClassDetailScreenState extends State<TeacherClassDetailScreen> {
  List<dynamic> students = [];
  List<Map<String, dynamic>> sessions = [];
  bool loading = true;
  String? error;
  String query = '';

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
      final now = DateTime.now().toUtc();
      final to = now.add(const Duration(days: 14));
      final results = await Future.wait([
        api.get('/classes/${widget.classId}/students'),
        api.get(
          '/schedule?classId=${widget.classId}'
          '&from=${now.toIso8601String()}'
          '&to=${to.toIso8601String()}'
          '&myCourses=true',
        ),
      ]);
      students = results[0] as List<dynamic>;
      final schedule = results[1] as Map<String, dynamic>;
      sessions = ((schedule['sessions'] as List?) ?? [])
          .cast<Map<String, dynamic>>();
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  List<dynamic> get _filteredStudents {
    return students.where((s) {
      final name = '${s['firstName']} ${s['lastName']}';
      return matchesSearch(query, [name, s['email'] as String?]);
    }).toList();
  }

  String _sessionLabel(Map<String, dynamic> s) {
    final start = DateTime.tryParse(s['startsAt'] as String? ?? '');
    if (start == null) return s['title'] as String? ?? '';
    final local = start.toLocal();
    final day = DateFormat.MMMd().format(local);
    final time = DateFormat.Hm().format(local);
    final course = s['course']?['name'] as String? ?? s['subject'] as String?;
    final title = s['title'] as String? ?? '';
    if (course != null && course.isNotEmpty) {
      return '$day · $time · $course';
    }
    return '$day · $time · $title';
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final filtered = _filteredStudents;
    final primary = Theme.of(context).colorScheme.primary;
    final listPad = floatingListPadding(context, glassNav: false);

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(widget.className)),
      body: FloatingSearchLayer(
        value: query,
        onChanged: (v) => setState(() => query = v),
        hint: l10n.searchStudents,
        glassNav: false,
        child: RefreshIndicator(
          color: brandFg(primary),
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
                          child: Center(child: Text(error!)),
                        ),
                      ],
                    )
                  : ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: listPad,
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpace.page,
                            AppSpace.md,
                            AppSpace.page,
                            0,
                          ),
                          child: SectionHeader(
                            l10n.upcomingSessions,
                            count: sessions.isEmpty ? null : sessions.length,
                          ),
                        ),
                        if (sessions.isEmpty)
                          EmptyHint(
                            l10n.noUpcomingSessions,
                            icon: Icons.calendar_month_outlined,
                          )
                        else
                          ...sessions.take(12).map((s) {
                            final subject = s['subject'] as String? ??
                                s['course']?['name'] as String? ??
                                '';
                            final color = AppColors.forSubject(subject);
                            return DenseListRow(
                              accent: color,
                              child: Text(
                                _sessionLabel(s),
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w500,
                                ),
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
                          child: SectionHeader(
                            l10n.students,
                            count: filtered.length,
                          ),
                        ),
                        if (filtered.isEmpty)
                          EmptyHint(
                            l10n.noStudents,
                            icon: Icons.people_outline_rounded,
                          )
                        else
                          ...filtered.map((s) {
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
                          }),
                      ],
                    ),
        ),
      ),
    );
  }
}
