import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/keep_alive_page.dart';
import '../widgets/offline_banner.dart';
import 'announcements_screen.dart';
import 'attendance_screen.dart';
import 'courses_screen.dart';
import 'dashboard_screen.dart';
import 'grades_screen.dart';
import 'login_screen.dart';
import 'messages_list_screen.dart';
import 'schedule_screen.dart';
import 'settings_screen.dart';
import 'homework_calendar_screen.dart';

class StudentParentHome extends StatefulWidget {
  const StudentParentHome({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<StudentParentHome> createState() => _StudentParentHomeState();
}

class _StudentParentHomeState extends State<StudentParentHome> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();
  int tab = 0;
  late final PageController _pageController;
  List<dynamic> children = [];
  String? childId;
  Map<String, dynamic>? focus;
  String? error;
  bool loading = true;

  bool get isParent => widget.user['role'] == 'PARENT';

  @override
  void initState() {
    super.initState();
    _pageController = PageController(initialPage: tab);
    _init();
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
      await _loadFocus();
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
                  MaterialPageRoute(
                    builder: (_) => GradesScreen(childId: childId),
                  ),
                );
              },
            ),
            _menuTile(
              icon: Icons.fact_check_outlined,
              title: l10n.attendance,
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => AttendanceScreen(childId: childId),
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
                    builder: (_) => AnnouncementsScreen(childId: childId),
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
    final name = '${widget.user['firstName']} ${widget.user['lastName']}';
    final primary = brandingController.primary;
    return ListenableBuilder(
      listenable: brandingController,
      builder: (context, _) {
        return Scaffold(
          key: _scaffoldKey,
          backgroundColor: Colors.transparent,
          extendBody: true,
          endDrawer: _buildDrawer(l10n),
          body: loading
              ? Center(child: CircularProgressIndicator(color: primary))
              : Stack(
                  children: [
                    const Positioned.fill(child: _GlassBackdrop()),
                    Positioned.fill(
                      child: Column(
                        children: [
                          SizedBox(height: floatingHeaderClearance(context)),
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
          child: StudentDashboard(
            focus: focus,
            onToggle: _toggleDone,
            onRefresh: _init,
            userId: widget.user['id'] as String?,
            childId: childId,
            role: widget.user['role'] as String? ?? 'STUDENT',
          ),
        ),
        KeepAlivePage(
          child: StudentHomeworkScreen(
            childId: childId,
            role: widget.user['role'] as String? ?? 'STUDENT',
            userId: widget.user['id'] as String?,
          ),
        ),
        KeepAlivePage(
          child: CoursesScreen(
            childId: childId,
            role: widget.user['role'] as String? ?? 'STUDENT',
            userId: widget.user['id'] as String?,
          ),
        ),
        KeepAlivePage(child: ScheduleScreen(childId: childId)),
        KeepAlivePage(
          child: MessagesListScreen(
            user: widget.user,
            embedded: true,
          ),
        ),
      ],
    );
  }
}

/// Soft tonal wash so frosted chrome has something to blur (Telegram uses wallpaper).
class _GlassBackdrop extends StatelessWidget {
  const _GlassBackdrop();

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    final base = context.pageBg;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color.lerp(base, primary, context.isDark ? 0.18 : 0.08)!,
            base,
            Color.lerp(base, AppColors.dusk, context.isDark ? 0.14 : 0.06)!,
          ],
          stops: const [0.0, 0.55, 1.0],
        ),
      ),
    );
  }
}
