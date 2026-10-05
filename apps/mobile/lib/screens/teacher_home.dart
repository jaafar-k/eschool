import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/keep_alive_page.dart';
import '../widgets/offline_banner.dart';
import 'announcements_screen.dart';
import 'assignment_detail_screen.dart';
import 'attendance_screen.dart';
import 'courses_screen.dart';
import 'dashboard_screen.dart';
import 'grades_screen.dart';
import 'homework_calendar_screen.dart';
import 'login_screen.dart';
import 'messages_list_screen.dart';
import 'schedule_screen.dart';
import 'settings_screen.dart';
import 'teacher_classes_screen.dart';

class TeacherHome extends StatefulWidget {
  const TeacherHome({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<TeacherHome> createState() => _TeacherHomeState();
}

class _TeacherHomeState extends State<TeacherHome> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();
  int tab = 0;
  late final PageController _pageController;
  List<dynamic> classes = [];
  Map<String, dynamic>? focus;
  bool loading = true;
  String? error;

  String? get userId => widget.user['id'] as String?;

  @override
  void initState() {
    super.initState();
    _pageController = PageController(initialPage: tab);
    _load();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  void _onTabSelected(int i) {
    if (i == tab) return;
    setState(() => tab = i);
    _pageController.animateToPage(
      i,
      duration: const Duration(milliseconds: 250),
      curve: Curves.easeOutCubic,
    );
  }

  void _onPageChanged(int i) {
    if (i == tab) return;
    setState(() => tab = i);
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      classes = await api.get('/classes') as List<dynamic>;
      focus = await api.get('/assignments/focus') as Map<String, dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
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

  void _openDrawer() => _scaffoldKey.currentState?.openEndDrawer();

  Widget _menuTile({
    required IconData icon,
    required String title,
    required VoidCallback onTap,
    Color? titleColor,
  }) {
    return ListTile(
      dense: true,
      leading: Icon(icon, size: 22, color: titleColor ?? context.mutedInk),
      title: Text(
        title,
        style: TextStyle(
          fontSize: 14.5,
          fontWeight: FontWeight.w600,
          color: titleColor,
        ),
      ),
      onTap: () {
        Navigator.of(context).pop();
        onTap();
      },
    );
  }

  Widget _buildDrawer(AppLocalizations l10n) {
    return Drawer(
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.section,
                AppSpace.section,
                AppSpace.section,
                AppSpace.md,
              ),
              child: Text(
                l10n.menu,
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            const Divider(height: 1),
            _menuTile(
              icon: Icons.class_outlined,
              title: l10n.myClasses,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => Scaffold(
                      backgroundColor:
                          Theme.of(context).scaffoldBackgroundColor,
                      appBar: AppBar(title: Text(l10n.myClasses)),
                      body: TeacherClassesScreen(userId: userId ?? ''),
                    ),
                  ),
                );
              },
            ),
            _menuTile(
              icon: Icons.settings_outlined,
              title: l10n.settings,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const SettingsScreen()),
                );
              },
            ),
            _menuTile(
              icon: Icons.grade_outlined,
              title: l10n.grades,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const GradesScreen()),
                );
              },
            ),
            _menuTile(
              icon: Icons.fact_check_outlined,
              title: l10n.attendance,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const AttendanceScreen(isStaff: true),
                  ),
                );
              },
            ),
            _menuTile(
              icon: Icons.campaign_outlined,
              title: l10n.announcements,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const AnnouncementsScreen(),
                  ),
                );
              },
            ),
            const Spacer(),
            const Divider(height: 1),
            _menuTile(
              icon: Icons.logout,
              title: l10n.signOut,
              titleColor: AppColors.coral,
              onTap: _logout,
            ),
            const SizedBox(height: AppSpace.md),
          ],
        ),
      ),
    );
  }

  Future<void> _addAssignment(String type) async {
    if (classes.isEmpty) return;
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl = TextEditingController();
    final subjectCtrl = TextEditingController();
    String classId = classes.first['id'] as String;
    DateTime due = DateTime.now().toUtc().add(const Duration(days: 1));
    bool autoQuiz = type == 'TEST';
    final retriesCtrl = TextEditingController(text: '0');
    final primary = brandingController.primary;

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
              return Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    type == 'TEST' ? l10n.addTest : l10n.addHomework,
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: AppSpace.section),
                  DropdownButtonFormField<String>(
                    key: ValueKey(classId),
                    initialValue: classId,
                    decoration: InputDecoration(
                      labelText: l10n.classLabel,
                      prefixIcon: const Icon(Icons.class_outlined, size: 20),
                    ),
                    items: classes
                        .map(
                          (c) => DropdownMenuItem(
                            value: c['id'] as String,
                            child: Text(c['name'] as String),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setModal(() => classId = v!),
                  ),
                  const SizedBox(height: AppSpace.md),
                  TextField(
                    controller: titleCtrl,
                    decoration: InputDecoration(
                      labelText: l10n.title,
                      prefixIcon: const Icon(Icons.title_rounded, size: 20),
                    ),
                  ),
                  const SizedBox(height: AppSpace.md),
                  TextField(
                    controller: subjectCtrl,
                    decoration: InputDecoration(
                      labelText: l10n.subject,
                      prefixIcon:
                          const Icon(Icons.menu_book_outlined, size: 20),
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
                        lastDate: DateTime.now().add(const Duration(days: 120)),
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
                          prefixIcon:
                              const Icon(Icons.replay, size: 20),
                        ),
                      ),
                    ],
                  ],
                  const SizedBox(height: AppSpace.md),
                  FilledButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(l10n.save),
                  ),
                ],
              );
            },
          ),
        );
      },
    );

    if (ok != true) return;
    final retries = int.tryParse(retriesCtrl.text.trim()) ?? 0;
    final created = await api.post('/assignments', {
      'type': type,
      'title': titleCtrl.text.trim(),
      'subject': subjectCtrl.text.trim(),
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
    setState(() => tab = 1);
    _pageController.jumpToPage(1);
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

  List<GlassNavItem> _navItems(AppLocalizations l10n) => [
        GlassNavItem(
          icon: Icons.home_outlined,
          selectedIcon: Icons.home_rounded,
          label: l10n.tabDashboard,
        ),
        GlassNavItem(
          icon: Icons.assignment_outlined,
          selectedIcon: Icons.assignment_rounded,
          label: l10n.tabHomework,
        ),
        GlassNavItem(
          icon: Icons.menu_book_outlined,
          selectedIcon: Icons.menu_book_rounded,
          label: l10n.tabCourses,
        ),
        GlassNavItem(
          icon: Icons.calendar_month_outlined,
          selectedIcon: Icons.calendar_month_rounded,
          label: l10n.tabTimetable,
        ),
        GlassNavItem(
          icon: Icons.chat_bubble_outline_rounded,
          selectedIcon: Icons.chat_bubble_rounded,
          label: l10n.tabMessages,
        ),
      ];

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final name = '${widget.user['firstName']} ${widget.user['lastName']}';
    return ListenableBuilder(
      listenable: brandingController,
      builder: (context, _) {
        return Scaffold(
          key: _scaffoldKey,
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          extendBody: true,
          endDrawer: _buildDrawer(l10n),
          floatingActionButtonLocation: FloatingActionButtonLocation.endFloat,
          floatingActionButton: tab == 1
              ? Padding(
                  padding: floatingFabInset(context),
                  child: FloatingActionButton.extended(
                    onPressed: () => _addAssignment('HOMEWORK'),
                    icon: const Icon(Icons.add_rounded),
                    label: Text(l10n.addHomework),
                  ),
                )
              : null,
          body: loading
              ? Center(child: CircularProgressIndicator(color: primary))
              : Stack(
                  children: [
                    Positioned.fill(
                      child: Column(
                        children: [
                          SizedBox(height: floatingHeaderClearance(context)),
                          const OfflineBanner(),
                          if (error != null)
                            Padding(
                              padding: const EdgeInsets.all(AppSpace.page),
                              child: Text(
                                error!,
                                style: const TextStyle(color: AppColors.coral),
                              ),
                            ),
                          Expanded(child: _buildTabPageView()),
                          SizedBox(height: floatingNavClearance(context) * 0.35),
                        ],
                      ),
                    ),
                    Positioned(
                      top: 0,
                      left: 0,
                      right: 0,
                      child: FloatingSchoolHeader(
                        greeting: l10n.hiUser(name),
                        subtitle: l10n.comingUp,
                        fallbackTitle: l10n.appTitle,
                        actions: [
                          IconButton(
                            onPressed: _openDrawer,
                            icon: const Icon(Icons.menu_rounded),
                            tooltip: l10n.menu,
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
                        selectedIndex: tab,
                        onSelect: _onTabSelected,
                      ),
                    ),
                  ],
                ),
        );
      },
    );
  }

  Widget _buildTabPageView() {
    return PageView(
      controller: _pageController,
      onPageChanged: _onPageChanged,
      children: [
        KeepAlivePage(
          key: const ValueKey('teacher-tab-home'),
          child: TeacherDashboard(
            focus: focus,
            onRefresh: _load,
            userId: userId,
          ),
        ),
        KeepAlivePage(
          key: const ValueKey('teacher-tab-homework'),
          child: HomeworkCalendarScreen(
            role: 'TEACHER',
            userId: userId,
            mineOnly: true,
          ),
        ),
        KeepAlivePage(
          key: const ValueKey('teacher-tab-courses'),
          child: CoursesScreen(
            role: 'TEACHER',
            userId: userId,
          ),
        ),
        // Timetable replaces the old My classes tab (classes live in the menu).
        KeepAlivePage(
          key: const ValueKey('teacher-tab-timetable'),
          child: ScheduleScreen(role: 'TEACHER'),
        ),
        KeepAlivePage(
          key: const ValueKey('teacher-tab-messages'),
          child: MessagesListScreen(
            user: widget.user,
            embedded: true,
          ),
        ),
      ],
    );
  }
}
