import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/week_timetable.dart';

/// Sentinel for "my sessions across all sections" in the teacher scope picker.
const _kMineScope = '__mine__';

enum _TimetableView { day, week }

class ScheduleScreen extends StatefulWidget {
  const ScheduleScreen({
    super.key,
    this.childId,
    this.role = 'STUDENT',
  });

  final String? childId;

  /// STUDENT / PARENT / TEACHER - teachers get a my-sessions vs section picker.
  final String role;

  @override
  State<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends State<ScheduleScreen> {
  _TimetableView view = _TimetableView.week;
  late DateTime selected;
  late DateTime weekStart;
  List<Map<String, dynamic>> sessions = [];
  List<Map<String, dynamic>> holidays = [];
  bool loading = true;
  String? error;

  /// Teacher scope: [_kMineScope] or a ClassRoom id.
  String scope = _kMineScope;
  List<Map<String, dynamic>> sections = [];
  bool sectionsLoading = false;
  bool _truncationNotified = false;

  bool get _isTeacher => widget.role == 'TEACHER';

  @override
  void initState() {
    super.initState();
    selected = DateTime(
      DateTime.now().year,
      DateTime.now().month,
      DateTime.now().day,
    );
    weekStart = mondayOf(selected);
    if (_isTeacher) {
      _loadSections();
    }
    _load();
  }

  @override
  void didUpdateWidget(covariant ScheduleScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId ||
        oldWidget.role != widget.role) {
      if (_isTeacher) _loadSections();
      _load();
    }
  }

  Future<void> _loadSections() async {
    setState(() => sectionsLoading = true);
    try {
      final groups =
          await api.getAllPages('/classes/groups', itemsKey: 'groups');
      final out = <Map<String, dynamic>>[];
      for (final g in groups) {
        final group = g as Map<String, dynamic>;
        final groupName = group['name'] as String? ?? '';
        for (final s in (group['sections'] as List? ?? [])) {
          final section = Map<String, dynamic>.from(s as Map);
          section['_groupName'] = groupName;
          final name = section['name'] as String? ?? '';
          section['_label'] =
              groupName.isNotEmpty ? '$groupName · $name' : name;
          out.add(section);
        }
      }
      out.sort(
        (a, b) =>
            (a['_label'] as String).compareTo(b['_label'] as String),
      );
      if (mounted) setState(() => sections = out);
    } catch (_) {
      // Scope picker stays on "My sessions" if sections fail to load.
    } finally {
      if (mounted) setState(() => sectionsLoading = false);
    }
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final DateTime from;
      final DateTime to;
      final String holidayFrom;
      final String holidayTo;
      if (view == _TimetableView.day) {
        from = selected;
        to = addDays(selected, 1);
        holidayFrom = ymd(selected);
        holidayTo = ymd(selected);
      } else {
        from = weekStart;
        to = addDays(weekStart, 7);
        holidayFrom = ymd(weekStart);
        holidayTo = ymd(addDays(weekStart, 6));
      }

      final parts = <String>[
        'from=${from.toUtc().toIso8601String()}',
        'to=${to.toUtc().toIso8601String()}',
        'kind=all',
      ];
      if (widget.childId != null) parts.add('childId=${widget.childId}');
      String? holidayClassId;
      if (_isTeacher) {
        if (scope == _kMineScope) {
          parts.add('myCourses=true');
        } else {
          parts.add('classId=$scope');
          parts.add('myCourses=false');
          holidayClassId = scope;
        }
      }

      final holidayQs = <String>[
        'from=$holidayFrom',
        'to=$holidayTo',
      ];
      if (holidayClassId != null) {
        holidayQs.add('classId=$holidayClassId');
      }

      final schedule = await api.get('/schedule?${parts.join('&')}')
          as Map<String, dynamic>;
      sessions = ((schedule['sessions'] as List?) ?? [])
          .cast<Map<String, dynamic>>();

      if (schedule['hasMore'] == true && !_truncationNotified && mounted) {
        _truncationNotified = true;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Timetable truncated — filter by class to see all sessions.',
            ),
          ),
        );
      }

      try {
        final holidayList =
            await api.get('/schedule/holidays?${holidayQs.join('&')}');
        holidays = holidayList is List
            ? holidayList.cast<Map<String, dynamic>>()
            : <Map<String, dynamic>>[];
      } catch (_) {
        holidays = [];
      }
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void _setView(_TimetableView next) {
    if (next == view) return;
    setState(() {
      view = next;
      if (next == _TimetableView.week) {
        weekStart = mondayOf(selected);
      } else {
        // Keep the focused day inside the week we were browsing.
        final weekEnd = addDays(weekStart, 6);
        if (selected.isBefore(weekStart) || selected.isAfter(weekEnd)) {
          selected = weekStart;
        }
      }
    });
    _load();
  }

  void _shift(int delta) {
    setState(() {
      if (view == _TimetableView.day) {
        selected = addDays(selected, delta);
        weekStart = mondayOf(selected);
      } else {
        weekStart = addDays(weekStart, delta * 7);
        selected = weekStart;
      }
    });
    _load();
  }

  Future<void> _pickDate() async {
    final initial =
        view == _TimetableView.day ? selected : weekStart;
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now().subtract(const Duration(days: 60)),
      lastDate: DateTime.now().add(const Duration(days: 120)),
      initialDate: initial,
    );
    if (picked != null) {
      setState(() {
        selected = DateTime(picked.year, picked.month, picked.day);
        weekStart = mondayOf(selected);
      });
      await _load();
    }
  }

  bool get _isToday {
    final now = DateTime.now();
    return ymd(selected) == ymd(now);
  }

  bool get _isThisWeek {
    return ymd(weekStart) == ymd(mondayOf(DateTime.now()));
  }

  String _classLabel(Map<String, dynamic> s) => classLabelOf(s);

  void _showSession(Map<String, dynamic> s) {
    final l10n = AppLocalizations.of(context)!;
    final isBreak = s['kind'] == 'BREAK';
    final subject = s['subject'] as String? ?? '';
    final courseName = s['course']?['name'] as String? ?? '';
    final room = s['room'] as String? ?? '';
    final classLabel = _classLabel(s);
    final start = DateTime.parse(s['startsAt'] as String).toLocal();
    final muted = context.mutedInk;

    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (ctx) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.section,
            0,
            AppSpace.section,
            AppSpace.lg,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Icon(
                    isBreak
                        ? Icons.coffee_outlined
                        : Icons.menu_book_outlined,
                    size: 20,
                    color: muted,
                  ),
                  const SizedBox(width: AppSpace.md),
                  Expanded(
                    child: Text(
                      s['title'] as String? ?? '',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpace.md),
              Text(
                '${DateFormat.EEEE().add_MMMd().format(start)}'
                ' · ${formatTime(s['startsAt'] as String)}'
                '–${formatTime(s['endsAt'] as String)}',
                style: TextStyle(fontSize: 13.5, color: muted),
              ),
              if (!isBreak && courseName.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(courseName, style: TextStyle(color: muted)),
              ],
              if (!isBreak && subject.isNotEmpty && subject != courseName) ...[
                const SizedBox(height: 4),
                Text(subject, style: TextStyle(color: muted)),
              ],
              if (classLabel.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(classLabel, style: TextStyle(color: muted)),
              ],
              if (room.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  '${l10n.room}: $room',
                  style: TextStyle(color: muted),
                ),
              ],
              const SizedBox(height: AppSpace.section),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: Text(l10n.cancel),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final muted = context.mutedInk;
    final primary = Theme.of(context).colorScheme.primary;
    final showClass = _isTeacher && scope == _kMineScope;
    final weekEnd = addDays(weekStart, 6);
    final weekLabel =
        '${DateFormat.MMMd().format(weekStart)} – ${DateFormat.MMMd().format(weekEnd)}';
    final dayLabel = formatDayHeader(
      ymd(selected),
      todayLabel: l10n.today,
      tomorrowLabel: l10n.tomorrow,
    );

    return Column(
      children: [
        if (_isTeacher)
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.md,
              AppSpace.page,
              0,
            ),
            child: DropdownButtonFormField<String>(
              key: ValueKey('scope-$scope-${sections.length}'),
              initialValue: scope,
              isExpanded: true,
              decoration: InputDecoration(
                labelText: l10n.timetableScope,
                prefixIcon: const Icon(Icons.filter_list_rounded, size: 20),
              ),
              items: [
                DropdownMenuItem(
                  value: _kMineScope,
                  child: Text(
                    l10n.myTeachingSessions,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                ...sections.map(
                  (s) => DropdownMenuItem(
                    value: s['id'] as String,
                    child: Text(
                      l10n.sectionTimetable(s['_label'] as String),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ),
              ],
              onChanged: sectionsLoading
                  ? null
                  : (v) {
                      if (v == null) return;
                      setState(() => scope = v);
                      _load();
                    },
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.sm,
            AppSpace.sm,
            AppSpace.sm,
          ),
          child: Row(
            children: [
              FilterChip(
                label: Text(l10n.viewDay),
                selected: view == _TimetableView.day,
                showCheckmark: false,
                visualDensity: VisualDensity.compact,
                materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                selectedColor: primary.withValues(
                  alpha: Theme.of(context).brightness == Brightness.dark
                      ? 0.28
                      : 0.14,
                ),
                labelStyle: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: view == _TimetableView.day
                      ? brandFg(primary)
                      : muted,
                ),
                side: BorderSide(
                  color: view == _TimetableView.day
                      ? primary.withValues(alpha: 0.35)
                      : Theme.of(context).dividerColor,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(20),
                ),
                onSelected: (on) => _setView(
                  on ? _TimetableView.day : _TimetableView.week,
                ),
              ),
              const SizedBox(width: AppSpace.sm),
              IconButton(
                onPressed: () => _shift(-1),
                icon: const DirectionalIcon(Icons.chevron_left_rounded),
                color: muted,
                tooltip: view == _TimetableView.day ? null : l10n.prevWeek,
              ),
              Expanded(
                child: InkWell(
                  onTap: _pickDate,
                  borderRadius: BorderRadius.circular(8),
                  child: Column(
                    children: [
                      Text(
                        view == _TimetableView.day ? dayLabel : l10n.thisWeek,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        view == _TimetableView.day
                            ? DateFormat.yMMMd().format(selected)
                            : weekLabel,
                        style: TextStyle(fontSize: 12, color: muted),
                      ),
                    ],
                  ),
                ),
              ),
              IconButton(
                onPressed: () => _shift(1),
                icon: const DirectionalIcon(Icons.chevron_right_rounded),
                color: muted,
                tooltip: view == _TimetableView.day ? null : l10n.nextWeek,
              ),
              TextButton(
                onPressed: (view == _TimetableView.day ? _isToday : _isThisWeek)
                    ? null
                    : () {
                        final now = DateTime.now();
                        setState(() {
                          selected = DateTime(now.year, now.month, now.day);
                          weekStart = mondayOf(selected);
                        });
                        _load();
                      },
                child: Text(l10n.today),
              ),
            ],
          ),
        ),
        const Divider(height: 1),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () async {
              if (_isTeacher) await _loadSections();
              await _load();
            },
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
                              child: Padding(
                                padding: const EdgeInsets.all(AppSpace.page),
                                child: Text(
                                  error!,
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(color: AppColors.danger),
                                ),
                              ),
                            ),
                          ),
                        ],
                      )
                    : sessions.isEmpty && holidays.isEmpty
                        ? ListView(
                            physics: const AlwaysScrollableScrollPhysics(),
                            padding: floatingListPadding(
                              context,
                              glassNav: true,
                              hasSearchFab: false,
                            ),
                            children: [
                              EmptyHint(
                                view == _TimetableView.day
                                    ? l10n.noSessionsToday
                                    : l10n.noSessionsThisWeek,
                                icon: Icons.event_busy_rounded,
                              ),
                            ],
                          )
                        : view == _TimetableView.day
                            ? DayTimetable(
                                day: selected,
                                sessions: sessions,
                                holidays: holidays,
                                showClassOnBlock: showClass,
                                onSessionTap: _showSession,
                              )
                            : WeekTimetable(
                                weekStart: weekStart,
                                sessions: sessions,
                                holidays: holidays,
                                showClassOnBlock: showClass,
                                onSessionTap: _showSession,
                              ),
          ),
        ),
      ],
    );
  }
}
