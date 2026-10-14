import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/profile_avatar.dart';
import '../widgets/shell_nav_scope.dart';
import 'announcements_screen.dart';
import 'attendance_screen.dart';
import 'grades_screen.dart';
import 'homework_calendar_screen.dart';
import 'schedule_screen.dart';
import 'settings_screen.dart';
import 'teacher_classes_screen.dart';

/// Profile + shortcuts formerly in the hamburger menu.
class MoreScreen extends StatefulWidget {
  const MoreScreen({
    super.key,
    required this.user,
    this.childId,
    this.onSignOut,
    this.onAddHomework,
  });

  final Map<String, dynamic> user;
  final String? childId;
  final VoidCallback? onSignOut;
  /// Teacher: opens create-homework from the homework calendar chrome.
  final VoidCallback? onAddHomework;

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  bool get _isTeacher => widget.user['role'] == 'TEACHER';
  String get _name =>
      '${widget.user['firstName'] ?? ''} ${widget.user['lastName'] ?? ''}'
          .trim();
  String get _email => widget.user['email'] as String? ?? '';
  String get _userId => widget.user['id'] as String? ?? '';

  @override
  void initState() {
    super.initState();
    if (_userId.isNotEmpty) avatarController.loadForUser(_userId);
  }

  Future<void> _pickPhoto() async {
    final result = await FilePicker.platform.pickFiles(
      type: FileType.image,
      withData: false,
    );
    final path = result?.files.single.path;
    if (path == null) return;
    await avatarController.setPhotoFromPath(path);
  }

  void _push(Widget page) {
    final shell = ShellNavScope.maybeOf(context);
    if (shell != null) {
      shell.push(page);
      return;
    }
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return ListenableBuilder(
      listenable: avatarController,
      builder: (context, _) {
        return ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: floatingListPadding(
            context,
            glassNav: true,
            hasSearchFab: false,
          ).add(const EdgeInsets.only(top: AppSpace.section)),
          children: [
            Center(
              child: Column(
                children: [
                  ProfileAvatar(
                    name: _name.isEmpty ? '?' : _name,
                    size: 88,
                    path: avatarController.path,
                  ),
                  const SizedBox(height: AppSpace.md),
                  Text(
                    _name.isEmpty ? l10n.appTitle : _name,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (_email.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      _email,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 13,
                        color: context.mutedInk,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: AppSpace.section),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
              child: Row(
                children: [
                  Expanded(
                    child: _ActionCard(
                      icon: Icons.photo_camera_outlined,
                      label: l10n.setPhoto,
                      onTap: _pickPhoto,
                    ),
                  ),
                  const SizedBox(width: AppSpace.md),
                  Expanded(
                    child: _ActionCard(
                      icon: Icons.settings_outlined,
                      label: l10n.settings,
                      onTap: () => _push(const SettingsScreen()),
                    ),
                  ),
                  const SizedBox(width: AppSpace.md),
                  Expanded(
                    child: _ActionCard(
                      icon: Icons.logout,
                      label: l10n.signOut,
                      color: AppColors.danger,
                      onTap: widget.onSignOut,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpace.section),
            const Divider(height: 1),
            DenseListRow(
              onTap: () =>
                  _push(AnnouncementsScreen(childId: widget.childId)),
              child: _navRow(
                context,
                Icons.campaign_outlined,
                l10n.announcements,
              ),
            ),
            DenseListRow(
              onTap: () => _push(GradesScreen(childId: widget.childId)),
              child: _navRow(context, Icons.grade_outlined, l10n.grades),
            ),
            DenseListRow(
              onTap: () => _push(
                AttendanceScreen(
                  childId: widget.childId,
                  isStaff: _isTeacher,
                ),
              ),
              child: _navRow(
                context,
                Icons.fact_check_outlined,
                l10n.attendance,
              ),
            ),
            if (_isTeacher)
              DenseListRow(
                onTap: () => _push(
                  Scaffold(
                    backgroundColor:
                        Theme.of(context).scaffoldBackgroundColor,
                    appBar: AppBar(title: Text(l10n.myClasses)),
                    body: TeacherClassesScreen(userId: _userId),
                  ),
                ),
                child: _navRow(
                  context,
                  Icons.class_outlined,
                  l10n.myClasses,
                ),
              ),
            const Divider(height: 1),
            DenseListRow(
              onTap: () => _push(
                Scaffold(
                  backgroundColor: Theme.of(context).scaffoldBackgroundColor,
                  appBar: AppBar(title: Text(l10n.tabHomework)),
                  body: HomeworkCalendarScreen(
                    childId: widget.childId,
                    role: widget.user['role'] as String? ?? 'STUDENT',
                    userId: _userId,
                    mineOnly: _isTeacher,
                    onAdd: _isTeacher ? widget.onAddHomework : null,
                  ),
                ),
              ),
              child: _navRow(
                context,
                Icons.assignment_outlined,
                l10n.tabHomework,
              ),
            ),
            DenseListRow(
              onTap: () => _push(
                Scaffold(
                  backgroundColor: Theme.of(context).scaffoldBackgroundColor,
                  appBar: AppBar(title: Text(l10n.tabTimetable)),
                  body: ScheduleScreen(
                    childId: widget.childId,
                    role: widget.user['role'] as String? ?? 'STUDENT',
                  ),
                ),
              ),
              child: _navRow(
                context,
                Icons.calendar_month_outlined,
                l10n.tabTimetable,
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _navRow(BuildContext context, IconData icon, String title) {
    return Row(
      children: [
        Icon(icon, size: 22, color: context.mutedInk),
        const SizedBox(width: AppSpace.md),
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600),
          ),
        ),
        DirectionalIcon(
          Icons.chevron_right_rounded,
          size: 20,
          color: context.mutedInk,
        ),
      ],
    );
  }
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({
    required this.icon,
    required this.label,
    this.onTap,
    this.color,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final fg = color ?? context.ink;
    final radius = BorderRadius.circular(AppSpace.radius);
    return Material(
      color: context.cardBg,
      borderRadius: radius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        borderRadius: radius,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            vertical: AppSpace.md,
            horizontal: 6,
          ),
          child: Column(
            children: [
              Icon(icon, size: 22, color: fg),
              const SizedBox(height: 6),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: fg,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
