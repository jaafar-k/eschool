import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/header_prefs_menu.dart';
import '../widgets/offline_banner.dart';
import '../widgets/profile_avatar.dart';
import '../widgets/shell_nav_scope.dart';
import 'assignment_detail_screen.dart';
import 'courses_screen.dart';
import 'dashboard_screen.dart';
import 'homework_calendar_screen.dart';
import 'login_screen.dart';
import 'messages_list_screen.dart';
import 'more_screen.dart';
import 'schedule_screen.dart';

class TeacherHome extends StatefulWidget {
  const TeacherHome({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<TeacherHome> createState() => _TeacherHomeState();
}

class _TeacherHomeState extends State<TeacherHome> {
  int tab = 0;
  final _contentNavKey = GlobalKey<NavigatorState>();
  bool _shellOverlay = false;
  List<Map<String, dynamic>> courses = [];
  Map<String, dynamic>? focus;
  List<Map<String, dynamic>> tomorrowSessions = [];
  bool loading = true;
  String? error;

  String? get userId => widget.user['id'] as String?;
  String get _name =>
      '${widget.user['firstName'] ?? ''} ${widget.user['lastName'] ?? ''}'
          .trim();
  int get _navSelected => _shellOverlay ? 3 : tab;

  @override
  void initState() {
    super.initState();
    if (userId != null) avatarController.loadForUser(userId!);
    _load();
  }

  void _popShellToRoot() {
    final nav = _contentNavKey.currentState;
    if (nav != null && nav.canPop()) {
      nav.popUntil((r) => r.isFirst);
    }
    if (_shellOverlay) setState(() => _shellOverlay = false);
  }

  void _onTabSelected(int i) {
    _popShellToRoot();
    if (i == tab) return;
    // Remount only the active tab — keeps memory low on older devices
    setState(() => tab = i);
  }

  Future<T?> _pushShellPage<T>(Widget page) async {
    setState(() => _shellOverlay = true);
    final result = await _contentNavKey.currentState?.push<T>(
      MaterialPageRoute(
        settings: const RouteSettings(name: 'shell/page'),
        builder: (_) => page,
      ),
    );
    if (mounted) {
      setState(() {
        _shellOverlay = _contentNavKey.currentState?.canPop() ?? false;
      });
    }
    return result;
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      courses = ((await api.get('/courses') as List?) ?? const [])
          .cast<Map<String, dynamic>>();
      await Future.wait([_loadFocus(), _loadTomorrowSchedule()]);
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _loadFocus() async {
    focus = await api.get('/assignments/focus') as Map<String, dynamic>;
    if (mounted) setState(() {});
  }

  Future<void> _loadTomorrowSchedule() async {
    final now = DateTime.now();
    final tomorrow =
        DateTime(now.year, now.month, now.day).add(const Duration(days: 1));
    final ymd = formatYmd(tomorrow);
    try {
      final schedule = await api.get('/schedule?date=$ymd&range=day')
          as Map<String, dynamic>;
      tomorrowSessions = ((schedule['sessions'] as List?) ?? [])
          .cast<Map<String, dynamic>>();
    } catch (_) {
      tomorrowSessions = [];
    }
    if (mounted) setState(() {});
  }

  Future<void> _logout() async {
    await api.clearTokens();
    await brandingController.reset();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (_) => false,
    );
  }

  void _openHomework() {
    final l10n = AppLocalizations.of(context)!;
    _pushShellPage(
      Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        appBar: AppBar(title: Text(l10n.tabHomework)),
        body: HomeworkCalendarScreen(
          role: 'TEACHER',
          userId: userId,
          mineOnly: true,
          onAdd: () => _addAssignment('HOMEWORK'),
        ),
      ),
    );
  }

  void _openTimetable() {
    final l10n = AppLocalizations.of(context)!;
    _pushShellPage(
      Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        appBar: AppBar(title: Text(l10n.tabTimetable)),
        body: const ScheduleScreen(role: 'TEACHER'),
      ),
    );
  }

  /// Main class (group) label from a course's nested class.
  String _courseClassName(Map<String, dynamic> course) {
    final cls = course['class'] as Map?;
    return (cls?['group']?['name'] as String?)?.trim() ?? '';
  }

  /// Section label from a course's nested class.
  String _courseSectionName(Map<String, dynamic> course) {
    final cls = course['class'] as Map?;
    return (cls?['name'] as String?)?.trim() ?? '';
  }

  /// Dropdown label; disambiguate duplicate course names across sections.
  String _courseOptionLabel(
    Map<String, dynamic> course,
    bool disambiguate,
  ) {
    final name = course['name'] as String? ?? '';
    if (!disambiguate) return name;
    final parts = [
      name,
      if (_courseClassName(course).isNotEmpty) _courseClassName(course),
      if (_courseSectionName(course).isNotEmpty) _courseSectionName(course),
    ];
    return parts.join(' · ');
  }

  Widget _readOnlyField({
    required String label,
    required String value,
    required IconData icon,
  }) {
    return InputDecorator(
      decoration: InputDecoration(
        labelText: label,
        prefixIcon: Icon(icon, size: 20),
      ),
      child: Text(
        value.isNotEmpty ? value : '—',
        style: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w600,
          color: value.isNotEmpty ? null : context.mutedInk,
        ),
      ),
    );
  }

  Future<void> _addAssignment(String type) async {
    if (courses.isEmpty) return;
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl = TextEditingController();
    // Prefer first course; sole course is shown read-only (auto-filled).
    String? courseId = courses.first['id'] as String?;
    DateTime due = DateTime.now().toUtc().add(const Duration(days: 1));
    bool autoQuiz = type == 'TEST';
    final retriesCtrl = TextEditingController(text: '0');
    final primary = brandingController.primary;
    final nameCounts = <String, int>{};
    for (final c in courses) {
      final n = c['name'] as String? ?? '';
      nameCounts[n] = (nameCounts[n] ?? 0) + 1;
    }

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
              final selected = courses.firstWhere(
                (c) => c['id'] == courseId,
                orElse: () => courses.first,
              );
              final single = courses.length == 1;

              return SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      type == 'TEST' ? l10n.addTest : l10n.addHomework,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: AppSpace.section),
                    if (single)
                      _readOnlyField(
                        label: l10n.courseLabel,
                        value: selected['name'] as String? ?? '',
                        icon: Icons.menu_book_outlined,
                      )
                    else
                      DropdownButtonFormField<String>(
                        key: ValueKey(courseId),
                        initialValue: courseId,
                        decoration: InputDecoration(
                          labelText: l10n.courseLabel,
                          prefixIcon:
                              const Icon(Icons.menu_book_outlined, size: 20),
                        ),
                        items: courses.map((c) {
                          final id = c['id'] as String;
                          final name = c['name'] as String? ?? '';
                          return DropdownMenuItem(
                            value: id,
                            child: Text(
                              _courseOptionLabel(c, (nameCounts[name] ?? 0) > 1),
                              overflow: TextOverflow.ellipsis,
                            ),
                          );
                        }).toList(),
                        onChanged: (v) => setModal(() => courseId = v),
                      ),
                    const SizedBox(height: AppSpace.md),
                    _readOnlyField(
                      label: l10n.classLabel,
                      value: _courseClassName(selected),
                      icon: Icons.class_outlined,
                    ),
                    const SizedBox(height: AppSpace.md),
                    _readOnlyField(
                      label: l10n.sectionLabel,
                      value: _courseSectionName(selected),
                      icon: Icons.groups_outlined,
                    ),
                    const SizedBox(height: AppSpace.md),
                    TextField(
                      controller: titleCtrl,
                      decoration: InputDecoration(
                        labelText: l10n.title,
                        prefixIcon: const Icon(Icons.title_rounded, size: 20),
                      ),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading:
                          Icon(Icons.event_outlined, color: context.mutedInk),
                      title: Text(
                        '${l10n.dueDate}: ${formatDue(due.toIso8601String())}',
                        style: const TextStyle(fontSize: 14),
                      ),
                      trailing:
                          Icon(Icons.calendar_today, size: 20, color: primary),
                      onTap: () async {
                        final picked = await showDatePicker(
                          context: context,
                          firstDate: DateTime.now(),
                          lastDate:
                              DateTime.now().add(const Duration(days: 120)),
                          initialDate: due.toLocal(),
                        );
                        if (picked != null) {
                          setModal(() {
                            due = DateTime.utc(
                              picked.year,
                              picked.month,
                              picked.day,
                              12,
                            );
                          });
                        }
                      },
                    ),
                    if (type == 'TEST') ...[
                      const SizedBox(height: AppSpace.sm),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(l10n.autoQuiz),
                        subtitle: Text(l10n.autoQuizHint),
                        value: autoQuiz,
                        onChanged: (v) => setModal(() => autoQuiz = v),
                      ),
                      if (autoQuiz) ...[
                        const SizedBox(height: AppSpace.sm),
                        TextField(
                          controller: retriesCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            labelText: l10n.quizMaxRetries,
                            helperText: l10n.quizMaxRetriesHint,
                            prefixIcon: const Icon(Icons.replay, size: 20),
                          ),
                        ),
                      ],
                    ],
                    const SizedBox(height: AppSpace.md),
                    FilledButton(
                      onPressed: courseId == null
                          ? null
                          : () => Navigator.pop(ctx, true),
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

    if (ok != true || courseId == null) return;
    final selected = courses.firstWhere((c) => c['id'] == courseId);
    final classId = (selected['classId'] as String?) ??
        (selected['class'] as Map?)?['id'] as String?;
    final subject = (selected['name'] as String?)?.trim() ?? '';
    if (classId == null || classId.isEmpty || subject.isEmpty) return;

    final retries = int.tryParse(retriesCtrl.text.trim()) ?? 0;
    final created = await api.post('/assignments', {
      'type': type,
      'title': titleCtrl.text.trim(),
      'subject': subject,
      'classId': classId,
      'dueAt': due.toIso8601String(),
      'description': autoQuiz
          ? 'Auto-graded quiz (multiple choice & true/false).'
          : '',
      if (autoQuiz) 'gradingMode': 'AUTO',
      if (autoQuiz) 'maxRetries': retries < 0 ? 0 : retries,
    }) as Map<String, dynamic>;
    await _load();
    if (!mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: created['id'] as String,
          role: 'TEACHER',
          userId: userId,
          canEdit: true,
          onChanged: _load,
        ),
      ),
    );
  }

  List<GlassNavItem> _navItems(AppLocalizations l10n) {
    final avatar = ListenableBuilder(
      listenable: avatarController,
      builder: (context, _) => ProfileAvatar(
        name: _name.isEmpty ? '?' : _name,
        size: 22,
        path: avatarController.path,
      ),
    );
    return [
      GlassNavItem(
        icon: Icons.home_outlined,
        selectedIcon: Icons.home_rounded,
        label: l10n.tabDashboard,
      ),
      GlassNavItem(
        icon: Icons.menu_book_outlined,
        selectedIcon: Icons.menu_book_rounded,
        label: l10n.tabCourses,
      ),
      GlassNavItem(
        icon: Icons.chat_bubble_outline_rounded,
        selectedIcon: Icons.chat_bubble_rounded,
        label: l10n.tabMessages,
      ),
      GlassNavItem(
        label: l10n.tabMore,
        customIcon: avatar,
        customSelectedIcon: avatar,
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final name = _name;
    return ListenableBuilder(
      listenable: brandingController,
      builder: (context, _) {
        return Scaffold(
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          extendBody: true,
          body: loading
              ? Center(child: CircularProgressIndicator(color: primary))
              : ShellNavScope(
                  navigatorKey: _contentNavKey,
                  push: _pushShellPage,
                  popToRoot: _popShellToRoot,
                  child: Stack(
                    children: [
                      Positioned.fill(
                        child: Column(
                          children: [
                            SchoolHomeHeader(
                              greeting: l10n.hiUser(name),
                              subtitle: l10n.comingUp,
                              fallbackTitle: l10n.appTitle,
                              actions: const [HeaderPrefsMenu()],
                            ),
                            const OfflineBanner(),
                            if (error != null)
                              Padding(
                                padding: const EdgeInsets.all(AppSpace.page),
                                child: Text(
                                  error!,
                                  style: const TextStyle(color: AppColors.coral),
                                ),
                              ),
                            Expanded(
                              child: Navigator(
                                key: _contentNavKey,
                                onGenerateInitialRoutes: (_, __) => [
                                  MaterialPageRoute(
                                    builder: (_) => _buildTabPageView(),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      Positioned(
                        left: 0,
                        right: 0,
                        bottom: 0,
                        child: FloatingGlassNav(
                          items: _navItems(l10n),
                          selectedIndex: _navSelected,
                          onSelect: _onTabSelected,
                        ),
                      ),
                    ],
                  ),
                ),
        );
      },
    );
  }

  Widget _buildTabPageView() {
    switch (tab) {
      case 1:
        return CoursesScreen(
          key: const ValueKey('teacher-tab-courses'),
          role: 'TEACHER',
          userId: userId,
          searchActive: true,
        );
      case 2:
        return MessagesListScreen(
          key: const ValueKey('teacher-tab-messages'),
          user: widget.user,
          embedded: true,
          searchActive: true,
        );
      case 3:
        return MoreScreen(
          key: const ValueKey('teacher-tab-more'),
          user: widget.user,
          onSignOut: _logout,
          onAddHomework: () => _addAssignment('HOMEWORK'),
        );
      default:
        return TeacherDashboard(
          key: const ValueKey('teacher-tab-home'),
          focus: focus,
          tomorrowSessions: tomorrowSessions,
          onRefresh: _load,
          userId: userId,
          onViewHomework: _openHomework,
          onViewTimetable: _openTimetable,
        );
    }
  }
}
