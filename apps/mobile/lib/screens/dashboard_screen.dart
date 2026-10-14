import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../l10n/app_localizations.dart';
import '../main.dart' show formatTime;
import '../theme.dart';
import '../widgets/glass.dart';
import 'assignment_detail_screen.dart';

List<Map<String, dynamic>> _focusList(
  Map<String, dynamic>? focus,
  String bucket,
  String field,
) {
  if (focus == null) return const [];
  final raw = focus[bucket];
  if (raw is Map) {
    return ((raw[field] as List?) ?? const []).cast<Map<String, dynamic>>();
  }
  return const [];
}

DateTime _localTomorrow() {
  final now = DateTime.now();
  return DateTime(now.year, now.month, now.day).add(const Duration(days: 1));
}

String _shortDated(DateTime d) =>
    DateFormat('EEE, d/M', Intl.defaultLocale).format(d);

/// Schedule rows (ListView has no horizontal inset).
const _homeRowPadding = EdgeInsets.symmetric(
  horizontal: AppSpace.page,
  vertical: 10,
);

/// Due assignments sit inside a horizontally padded ListView — no extra x inset.
const _homeAssignmentRowPadding = EdgeInsets.symmetric(vertical: 10);

/// Frozen card heights — do not derive from row padding (keeps page non-scrolling).
const _dueCardHeight = 314.0;
const _scheduleCardHeight = 292.0;

class StudentDashboard extends StatelessWidget {
  const StudentDashboard({
    super.key,
    required this.focus,
    required this.onToggle,
    required this.onRefresh,
    this.tomorrowSessions = const [],
    this.userId,
    this.childId,
    this.role = 'STUDENT',
    this.onViewHomework,
    this.onViewTimetable,
  });

  final Map<String, dynamic>? focus;
  final List<Map<String, dynamic>> tomorrowSessions;
  final Future<void> Function(Map<String, dynamic>) onToggle;
  final Future<void> Function() onRefresh;
  final String? userId;
  final String? childId;
  final String role;
  final VoidCallback? onViewHomework;
  final VoidCallback? onViewTimetable;

  Future<void> _open(BuildContext context, Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: role,
          userId: userId,
          childId: childId,
          canEdit: false,
          onChanged: onRefresh,
        ),
      ),
    );
    await onRefresh();
  }

  @override
  Widget build(BuildContext context) {
    return _HomeDashboardBody(
      focus: focus,
      tomorrowSessions: tomorrowSessions,
      onRefresh: onRefresh,
      onViewHomework: onViewHomework,
      onViewTimetable: onViewTimetable,
      showDone: true,
      onToggle: onToggle,
      onOpenAssignment: (item) => _open(context, item),
    );
  }
}

class TeacherDashboard extends StatelessWidget {
  const TeacherDashboard({
    super.key,
    required this.focus,
    required this.onRefresh,
    this.tomorrowSessions = const [],
    this.userId,
    this.onViewHomework,
    this.onViewTimetable,
    this.onAddHomework,
    this.onAddTest,
  });

  final Map<String, dynamic>? focus;
  final List<Map<String, dynamic>> tomorrowSessions;
  final Future<void> Function() onRefresh;
  final String? userId;
  final VoidCallback? onViewHomework;
  final VoidCallback? onViewTimetable;
  final VoidCallback? onAddHomework;
  final VoidCallback? onAddTest;

  Future<void> _open(BuildContext context, Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: 'TEACHER',
          userId: userId,
          canEdit: true,
          onChanged: onRefresh,
        ),
      ),
    );
    await onRefresh();
  }

  @override
  Widget build(BuildContext context) {
    return _HomeDashboardBody(
      focus: focus,
      tomorrowSessions: tomorrowSessions,
      onRefresh: onRefresh,
      onViewHomework: onViewHomework,
      onViewTimetable: onViewTimetable,
      onAddHomework: onAddHomework,
      onAddTest: onAddTest,
      showDone: false,
      onOpenAssignment: (item) => _open(context, item),
    );
  }
}

class _HomeDashboardBody extends StatelessWidget {
  const _HomeDashboardBody({
    required this.focus,
    required this.tomorrowSessions,
    required this.onRefresh,
    required this.showDone,
    required this.onOpenAssignment,
    this.onToggle,
    this.onViewHomework,
    this.onViewTimetable,
    this.onAddHomework,
    this.onAddTest,
  });

  final Map<String, dynamic>? focus;
  final List<Map<String, dynamic>> tomorrowSessions;
  final Future<void> Function() onRefresh;
  final bool showDone;
  final void Function(Map<String, dynamic>) onOpenAssignment;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final VoidCallback? onViewHomework;
  final VoidCallback? onViewTimetable;
  final VoidCallback? onAddHomework;
  final VoidCallback? onAddTest;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final tomorrowDate = _localTomorrow();
    final dated = _shortDated(tomorrowDate);
    final bottomPad = floatingListPadding(
      context,
      glassNav: true,
      hasSearchFab: false,
    ).bottom;

    return RefreshIndicator(
      color: brandFg(Theme.of(context).colorScheme.primary),
      onRefresh: onRefresh,
      // Nested card ListViews drive pull-to-refresh.
      notificationPredicate: (n) => n.depth <= 2,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(
          AppSpace.page,
          AppSpace.md,
          AppSpace.page,
          bottomPad,
        ),
        children: [
          SizedBox(
            height: _dueCardHeight,
            child: _SwipeableDueCard(
              dueTomorrowTitle: l10n.dueTomorrowDated(dated),
              thisWeekTitle: l10n.thisWeekTitle,
              tomorrowHomework: _focusList(focus, 'tomorrow', 'homework'),
              tomorrowTests: _focusList(focus, 'tomorrow', 'tests'),
              weekHomework: _focusList(focus, 'thisWeek', 'homework'),
              weekTests: _focusList(focus, 'thisWeek', 'tests'),
              showDone: showDone,
              onToggle: onToggle,
              onOpen: onOpenAssignment,
              onViewAll: onViewHomework,
              onAddHomework: onAddHomework,
              onAddTest: onAddTest,
            ),
          ),
          const SizedBox(height: AppSpace.md),
          SizedBox(
            height: _scheduleCardHeight,
            child: HomeSectionCard(
              title: l10n.tomorrowsScheduleDated(dated),
              onOpen: onViewTimetable,
              expand: true,
              child: tomorrowSessions.isEmpty
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.only(top: AppSpace.md),
                      children: [
                        EmptyHint(
                          l10n.noSessionsTomorrow,
                          icon: Icons.calendar_today_outlined,
                          compact: true,
                        ),
                      ],
                    )
                  : ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(
                        0,
                        AppSpace.md,
                        0,
                        AppSpace.xs,
                      ),
                      itemCount: tomorrowSessions.length,
                      itemBuilder: (context, i) => _ScheduleTile(
                        session: tomorrowSessions[i],
                        onTap: onViewTimetable,
                        showDivider: i < tomorrowSessions.length - 1,
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Swipe Due Tomorrow ↔ This Week inside a fixed ~7-row home card.
class _SwipeableDueCard extends StatefulWidget {
  const _SwipeableDueCard({
    required this.dueTomorrowTitle,
    required this.thisWeekTitle,
    required this.tomorrowHomework,
    required this.tomorrowTests,
    required this.weekHomework,
    required this.weekTests,
    required this.showDone,
    required this.onOpen,
    this.onToggle,
    this.onViewAll,
    this.onAddHomework,
    this.onAddTest,
  });

  final String dueTomorrowTitle;
  final String thisWeekTitle;
  final List<Map<String, dynamic>> tomorrowHomework;
  final List<Map<String, dynamic>> tomorrowTests;
  final List<Map<String, dynamic>> weekHomework;
  final List<Map<String, dynamic>> weekTests;
  final bool showDone;
  final void Function(Map<String, dynamic>) onOpen;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final VoidCallback? onViewAll;
  final VoidCallback? onAddHomework;
  final VoidCallback? onAddTest;

  @override
  State<_SwipeableDueCard> createState() => _SwipeableDueCardState();
}

class _SwipeableDueCardState extends State<_SwipeableDueCard> {
  late final PageController _pageController;
  double _page = 0;

  @override
  void initState() {
    super.initState();
    _pageController = PageController(viewportFraction: 0.94);
    _pageController.addListener(_onScroll);
  }

  void _onScroll() {
    if (!_pageController.hasClients) return;
    final p = _pageController.page;
    if (p == null) return;
    if ((p - _page).abs() > 0.01) setState(() => _page = p);
  }

  @override
  void dispose() {
    _pageController.removeListener(_onScroll);
    _pageController.dispose();
    super.dispose();
  }

  int get _pageIndex => _page.round().clamp(0, 1);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final title =
        _pageIndex == 0 ? widget.dueTomorrowTitle : widget.thisWeekTitle;
    final ink = context.ink;

    return HomeSectionCard(
      title: title,
      onOpen: widget.onViewAll,
      expand: true,
      titleWidget: AnimatedSwitcher(
        duration: const Duration(milliseconds: 280),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        transitionBuilder: (child, anim) {
          final offset = Tween<Offset>(
            begin: const Offset(0.12, 0),
            end: Offset.zero,
          ).animate(anim);
          return FadeTransition(
            opacity: anim,
            child: SlideTransition(position: offset, child: child),
          );
        },
        child: Text(
          title,
          key: ValueKey(title),
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: ink,
            height: 1.15,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
      child: Column(
        children: [
          Expanded(
            child: PageView(
              controller: _pageController,
              onPageChanged: (i) => setState(() => _page = i.toDouble()),
              children: [
                _animatedPage(
                  index: 0,
                  child: _DueSectionsPage(
                    homework: widget.tomorrowHomework,
                    tests: widget.tomorrowTests,
                    homeworkEmpty: l10n.nothingDueTomorrow,
                    testsEmpty: l10n.noTestsTomorrow,
                    showDone: widget.showDone,
                    onToggle: widget.onToggle,
                    onOpen: widget.onOpen,
                    onAddHomework: widget.onAddHomework,
                    onAddTest: widget.onAddTest,
                  ),
                ),
                _animatedPage(
                  index: 1,
                  child: _DueSectionsPage(
                    homework: widget.weekHomework,
                    tests: widget.weekTests,
                    homeworkEmpty: l10n.noHomeworkThisWeek,
                    testsEmpty: l10n.noTestsThisWeek,
                    showDone: widget.showDone,
                    onToggle: widget.onToggle,
                    onOpen: widget.onOpen,
                    onAddHomework: widget.onAddHomework,
                    onAddTest: widget.onAddTest,
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpace.sm, top: AppSpace.xs),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(2, (i) {
                final active = i == _pageIndex;
                return AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  curve: Curves.easeOutCubic,
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  width: active ? 18 : 6,
                  height: 6,
                  decoration: BoxDecoration(
                    color: active
                        ? Theme.of(context).colorScheme.primary
                        : context.mutedInk.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(3),
                  ),
                );
              }),
            ),
          ),
        ],
      ),
    );
  }

  Widget _animatedPage({required int index, required Widget child}) {
    return AnimatedBuilder(
      animation: _pageController,
      builder: (context, child) {
        double page = _page;
        if (_pageController.hasClients &&
            _pageController.position.haveDimensions) {
          page = _pageController.page ?? page;
        }
        final delta = (page - index).abs().clamp(0.0, 1.0);
        return Opacity(
          opacity: (1 - delta * 0.45).clamp(0.4, 1.0),
          child: Transform.translate(
            offset: Offset(0, 10 * delta),
            child: Transform.scale(
              scale: 1 - delta * 0.05,
              alignment: Alignment.center,
              child: child,
            ),
          ),
        );
      },
      child: child,
    );
  }
}

class _DueSectionsPage extends StatelessWidget {
  const _DueSectionsPage({
    required this.homework,
    required this.tests,
    required this.homeworkEmpty,
    required this.testsEmpty,
    required this.showDone,
    required this.onOpen,
    this.onToggle,
    this.onAddHomework,
    this.onAddTest,
  });

  final List<Map<String, dynamic>> homework;
  final List<Map<String, dynamic>> tests;
  final String homeworkEmpty;
  final String testsEmpty;
  final bool showDone;
  final void Function(Map<String, dynamic>) onOpen;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final VoidCallback? onAddHomework;
  final VoidCallback? onAddTest;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final homeworkAccent = Theme.of(context).colorScheme.secondary;

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
        AppSpace.md,
        AppSpace.md,
        AppSpace.md,
        AppSpace.xs,
      ),
      children: [
        _SectionLabel(
          l10n.summaryHomework,
          accent: homeworkAccent,
          icon: Icons.assignment_outlined,
          onAdd: onAddHomework,
          addTooltip: l10n.addHomework,
        ),
        if (homework.isEmpty)
          EmptyHint(
            homeworkEmpty,
            icon: Icons.assignment_outlined,
            compact: true,
          )
        else
          _AssignmentList(
            items: homework,
            showDone: showDone,
            onToggle: onToggle,
            onOpen: onOpen,
          ),
        const SizedBox(height: AppSpace.sm),
        _SectionLabel(
          l10n.summaryTests,
          accent: AppColors.dusk,
          icon: Icons.quiz_outlined,
          onAdd: onAddTest,
          addTooltip: l10n.addTest,
        ),
        if (tests.isEmpty)
          EmptyHint(
            testsEmpty,
            icon: Icons.quiz_outlined,
            compact: true,
          )
        else
          _AssignmentList(
            items: tests,
            showDone: showDone,
            onToggle: onToggle,
            onOpen: onOpen,
          ),
      ],
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(
    this.text, {
    required this.accent,
    required this.icon,
    this.onAdd,
    this.addTooltip,
  });

  final String text;
  final Color accent;
  final IconData icon;
  final VoidCallback? onAdd;
  final String? addTooltip;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.xs, top: 1),
      child: Row(
        children: [
          Icon(icon, size: 12, color: accent),
          const SizedBox(width: 5),
          Text(
            text.toUpperCase(),
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.5,
              color: accent,
            ),
          ),
          if (onAdd != null) ...[
            const Spacer(),
            IconButton(
              onPressed: onAdd,
              tooltip: addTooltip,
              visualDensity: VisualDensity.compact,
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
              icon: Icon(Icons.add_rounded, size: 18, color: accent),
            ),
          ],
        ],
      ),
    );
  }
}

class _AssignmentList extends StatelessWidget {
  const _AssignmentList({
    required this.items,
    required this.onOpen,
    this.onToggle,
    this.showDone = false,
  });

  final List<Map<String, dynamic>> items;
  final void Function(Map<String, dynamic>) onOpen;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final bool showDone;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < items.length; i++)
          _AssignmentTile(
            item: items[i],
            onToggle: onToggle,
            onOpen: () => onOpen(items[i]),
            showDone: showDone,
            showDivider: i < items.length - 1,
          ),
      ],
    );
  }
}

class _ScheduleTile extends StatelessWidget {
  const _ScheduleTile({
    required this.session,
    this.onTap,
    this.showDivider = true,
  });

  final Map<String, dynamic> session;
  final VoidCallback? onTap;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    final subject =
        (session['subject'] as String?)?.trim().isNotEmpty == true
            ? session['subject'] as String
            : (session['title'] as String? ?? '');
    final color = AppColors.forSubject(subject);
    final title = session['title'] as String? ?? subject;
    final startsAt = session['startsAt'] as String?;
    final time = startsAt != null ? formatTime(startsAt) : '';

    return DenseListRow(
      accent: color,
      onTap: onTap,
      showDivider: showDivider,
      padding: _homeRowPadding,
      child: Row(
        children: [
          Expanded(
            child: Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: color,
                height: 1.15,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (time.isNotEmpty)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.schedule_rounded, size: 13, color: color),
                const SizedBox(width: 4),
                Text(
                  time,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: color,
                    height: 1.15,
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _AssignmentTile extends StatelessWidget {
  const _AssignmentTile({
    required this.item,
    this.onToggle,
    this.onOpen,
    this.showDone = false,
    this.showDivider = true,
  });

  final Map<String, dynamic> item;
  final Future<void> Function(Map<String, dynamic>)? onToggle;
  final VoidCallback? onOpen;
  final bool showDone;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    final done = item['done'] == true;
    final subject = item['subject'] as String? ?? '';
    final color = AppColors.forSubject(subject);

    return DenseListRow(
      onTap: onOpen,
      showDivider: showDivider,
      padding: _homeAssignmentRowPadding,
      child: Row(
        children: [
          if (showDone)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: AppSpace.sm),
              child: IconButton(
                visualDensity: VisualDensity.compact,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 22, minHeight: 22),
                icon: Icon(
                  done
                      ? Icons.check_circle_rounded
                      : Icons.radio_button_unchecked,
                  size: 18,
                  color: color,
                ),
                onPressed: onToggle == null ? null : () => onToggle!(item),
              ),
            ),
          Expanded(
            child: Text(
              item['title'] as String,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                height: 1.15,
                decoration: done ? TextDecoration.lineThrough : null,
                color: done ? context.mutedInk : context.ink,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (subject.isNotEmpty) ...[
            const SizedBox(width: AppSpace.sm),
            // Intrinsic width only — Flexible(flex:1) was stealing half the row.
            Text(
              subject,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w500,
                color: color,
                height: 1.15,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ],
      ),
    );
  }
}
