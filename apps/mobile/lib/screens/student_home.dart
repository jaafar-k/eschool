import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/header_prefs_menu.dart';
import '../widgets/keep_alive_page.dart';
import '../widgets/offline_banner.dart';
import '../widgets/profile_avatar.dart';
import '../widgets/shell_nav_scope.dart';
import 'courses_screen.dart';
import 'dashboard_screen.dart';
import 'homework_calendar_screen.dart';
import 'login_screen.dart';
import 'messages_list_screen.dart';
import 'more_screen.dart';
import 'schedule_screen.dart';

class StudentParentHome extends StatefulWidget {
  const StudentParentHome({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<StudentParentHome> createState() => _StudentParentHomeState();
}

class _StudentParentHomeState extends State<StudentParentHome> {
  int tab = 0;
  late final PageController _pageController;
  final _contentNavKey = GlobalKey<NavigatorState>();
  /// True while a non-tab page is open above the tab host (highlight More).
  bool _shellOverlay = false;
  List<dynamic> children = [];
  String? childId;
  Map<String, dynamic>? focus;
  List<Map<String, dynamic>> tomorrowSessions = [];
  String? error;
  bool loading = true;

  bool get isParent => widget.user['role'] == 'PARENT';
  String get _name =>
      '${widget.user['firstName'] ?? ''} ${widget.user['lastName'] ?? ''}'
          .trim();
  String get _userId => widget.user['id'] as String? ?? '';
  int get _navSelected => _shellOverlay ? 3 : tab;

  @override
  void initState() {
    super.initState();
    _pageController = PageController(initialPage: tab);
    if (_userId.isNotEmpty) avatarController.loadForUser(_userId);
    _init();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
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

  Future<void> _init() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      if (isParent) {
        children = await api.get('/classes/my-children') as List<dynamic>;
        if (children.isNotEmpty) {
          childId ??= children.first['id'] as String;
        }
      }
      await Future.wait([_loadFocus(), _loadTomorrowSchedule()]);
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _loadFocus() async {
    final q = isParent && childId != null ? '?childId=$childId' : '';
    focus = await api.get('/assignments/focus$q') as Map<String, dynamic>;
    if (mounted) setState(() {});
  }

  Future<void> _loadTomorrowSchedule() async {
    final now = DateTime.now();
    final tomorrow =
        DateTime(now.year, now.month, now.day).add(const Duration(days: 1));
    final ymd = DateFormat('yyyy-MM-dd').format(tomorrow);
    final parts = <String>['date=$ymd', 'range=day'];
    if (isParent && childId != null) parts.add('childId=$childId');
    try {
      final schedule =
          await api.get('/schedule?${parts.join('&')}') as Map<String, dynamic>;
      tomorrowSessions = ((schedule['sessions'] as List?) ?? [])
          .cast<Map<String, dynamic>>();
    } catch (_) {
      tomorrowSessions = [];
    }
    if (mounted) setState(() {});
  }

  Future<void> _toggleDone(Map<String, dynamic> item) async {
    final id = item['id'] as String;
    final done = !(item['done'] == true);
    final body = <String, dynamic>{'done': done};
    if (isParent && childId != null) body['studentId'] = childId;
    await api.patch('/assignments/$id/completion', body);
    await _loadFocus();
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
        body: StudentHomeworkScreen(
          childId: childId,
          role: widget.user['role'] as String? ?? 'STUDENT',
          userId: _userId,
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
        body: ScheduleScreen(childId: childId),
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
    final name = _name;
    final primary = brandingController.primary;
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
                              fallbackTitle: l10n.appTitle,
                              actions: const [HeaderPrefsMenu()],
                            ),
                            const OfflineBanner(),
                            if (isParent && children.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.fromLTRB(
                                  AppSpace.page,
                                  AppSpace.md,
                                  AppSpace.page,
                                  0,
                                ),
                                child: DropdownButtonFormField<String>(
                                  key: ValueKey(childId),
                                  initialValue: childId,
                                  decoration: InputDecoration(
                                    labelText: l10n.child,
                                    prefixIcon: const Icon(
                                      Icons.child_care_outlined,
                                      size: 20,
                                    ),
                                  ),
                                  items: children
                                      .map(
                                        (c) => DropdownMenuItem(
                                          value: c['id'] as String,
                                          child: Text(
                                            '${c['firstName']} ${c['lastName']}',
                                            style: const TextStyle(fontSize: 14),
                                          ),
                                        ),
                                      )
                                      .toList(),
                                  onChanged: (v) async {
                                    setState(() => childId = v);
                                    await _loadFocus();
                                    await _loadTomorrowSchedule();
                                  },
                                ),
                              ),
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
    return PageView(
      controller: _pageController,
      onPageChanged: _onPageChanged,
      children: [
        KeepAlivePage(
          child: StudentDashboard(
            focus: focus,
            tomorrowSessions: tomorrowSessions,
            onToggle: _toggleDone,
            onRefresh: _init,
            userId: _userId,
            childId: childId,
            role: widget.user['role'] as String? ?? 'STUDENT',
            onViewHomework: _openHomework,
            onViewTimetable: _openTimetable,
          ),
        ),
        KeepAlivePage(
          child: CoursesScreen(
            childId: childId,
            role: widget.user['role'] as String? ?? 'STUDENT',
            userId: _userId,
            searchActive: tab == 1,
          ),
        ),
        KeepAlivePage(
          child: MessagesListScreen(
            user: widget.user,
            embedded: true,
            searchActive: tab == 2,
          ),
        ),
        KeepAlivePage(
          child: MoreScreen(
            user: widget.user,
            childId: childId,
            onSignOut: _logout,
          ),
        ),
      ],
    );
  }
}
