import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'assignment_detail_screen.dart';

enum HwRange { day, week, month }

/// Shared homework calendar (day / week / month) for students and teachers.
class HomeworkCalendarScreen extends StatefulWidget {
  const HomeworkCalendarScreen({
    super.key,
    this.childId,
    required this.role,
    this.userId,
    this.mineOnly = false,
    this.onAdd,
  });

  final String? childId;
  final String role;
  final String? userId;
  /// Teachers: only assignments they created.
  final bool mineOnly;
  /// Teacher Add control - stacked above search, clears glass nav.
  final VoidCallback? onAdd;

  @override
  State<HomeworkCalendarScreen> createState() => _HomeworkCalendarScreenState();
}

class _HomeworkCalendarScreenState extends State<HomeworkCalendarScreen> {
  static const _pageSize = 100;

  DateTime selected = DateTime.now();
  HwRange range = HwRange.day;
  List<Map<String, dynamic>> items = [];
  List<dynamic> classGroups = [];
  bool loading = true;
  bool loadingMore = false;
  bool hasMore = false;
  String? error;
  String query = '';
  Timer? _searchDebounce;
  bool _groupsLoaded = false;
  bool _truncationSnackShown = false;
  /// Teacher: null = all, `g:ID` = main class, `s:ID` = section.
  String? classFilter;
  /// Students/parents: only show unfinished assignments when true.
  bool unfinishedOnly = false;

  bool get isTeacher =>
      widget.role == 'TEACHER' || widget.role == 'ADMIN';

  bool get _filtersActive =>
      range != HwRange.day ||
      unfinishedOnly ||
      (isTeacher && classFilter != null);

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant HomeworkCalendarScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId ||
        oldWidget.mineOnly != widget.mineOnly) {
      _groupsLoaded = false;
      _load(reset: true);
    }
  }

  void _onQueryChanged(String value) {
    setState(() => query = value);
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      _load(reset: true);
    });
  }

  DateTime get _localDay =>
      DateTime(selected.year, selected.month, selected.day);

  DateTime get _weekStart {
    final d = _localDay;
    return d.subtract(Duration(days: d.weekday - DateTime.monday));
  }

  DateTime get _monthStart => DateTime(selected.year, selected.month, 1);

  (DateTime from, DateTime to) get _bounds {
    switch (range) {
      case HwRange.day:
        final start = _localDay;
        return (start, start.add(const Duration(days: 1)));
      case HwRange.week:
        final start = _weekStart;
        return (start, start.add(const Duration(days: 7)));
      case HwRange.month:
        final start = _monthStart;
        return (start, DateTime(start.year, start.month + 1, 1));
    }
  }

  String _isoDate(DateTime d) {
    final y = d.year.toString().padLeft(4, '0');
    final m = d.month.toString().padLeft(2, '0');
    final day = d.day.toString().padLeft(2, '0');
    return '$y-$m-$day';
  }

  Future<void> _ensureGroups() async {
    if (_groupsLoaded || !isTeacher) return;
    classGroups =
        await api.getAllPages('/classes/groups', itemsKey: 'groups');
    _groupsLoaded = true;
  }

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        loading = true;
        error = null;
        items = [];
        hasMore = false;
        _truncationSnackShown = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : items.length;
      final (from, to) = _bounds;
      final fromUtc = DateTime.utc(from.year, from.month, from.day);
      final toUtc = DateTime.utc(to.year, to.month, to.day);
      final parts = <String>[
        'from=${fromUtc.toIso8601String()}',
        'to=${toUtc.toIso8601String()}',
        'limit=$_pageSize',
        'offset=$offset',
      ];
      if (widget.childId != null) parts.add('childId=${widget.childId}');
      if (widget.mineOnly) parts.add('mine=true');
      if (!isTeacher && unfinishedOnly) parts.add('status=undone');
      if (isTeacher && classFilter != null) {
        if (classFilter!.startsWith('g:')) {
          parts.add('classGroupId=${classFilter!.substring(2)}');
        } else if (classFilter!.startsWith('s:')) {
          parts.add('classId=${classFilter!.substring(2)}');
        }
      }
      final q = query.trim();
      if (q.isNotEmpty) {
        parts.add('q=${Uri.encodeQueryComponent(q)}');
      }

      final futures = <Future>[
        api.get('/assignments?${parts.join('&')}'),
      ];
      if (reset && isTeacher && !_groupsLoaded) {
        futures.add(_ensureGroups());
      }
      final results = await Future.wait(futures);
      final data = results[0] as Map<String, dynamic>;
      final page = (data['assignments'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>();
      if (!mounted) return;
      final more = data['hasMore'] == true;
      setState(() {
        items = reset ? page : [...items, ...page];
        hasMore = more;
      });
      if (reset && more && !_truncationSnackShown && mounted) {
        _truncationSnackShown = true;
        final l10n = AppLocalizations.of(context)!;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.loadMore)),
        );
      }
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

  void _shift(int steps) {
    setState(() {
      selected = switch (range) {
        HwRange.day => selected.add(Duration(days: steps)),
        HwRange.week => selected.add(Duration(days: 7 * steps)),
        HwRange.month => DateTime(
            selected.year,
            selected.month + steps,
            selected.day.clamp(
              1,
              DateTime(selected.year, selected.month + steps + 1, 0).day,
            ),
          ),
      };
    });
    _load(reset: true);
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now().subtract(const Duration(days: 90)),
      lastDate: DateTime.now().add(const Duration(days: 180)),
      initialDate: selected,
    );
    if (picked != null) {
      setState(() => selected = picked);
      await _load(reset: true);
    }
  }

  void _openFilters() async {
    final l10n = AppLocalizations.of(context)!;
    var draftRange = range;
    var draftUnfinished = unfinishedOnly;
    var draftClass = classFilter;

    final applied = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (context, setModal) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                AppSpace.section,
                0,
                AppSpace.section,
                MediaQuery.of(ctx).viewInsets.bottom + AppSpace.section,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    l10n.filters,
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: AppSpace.section),
                  Text(
                    l10n.filterView,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: context.mutedInk,
                    ),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  SegmentedButton<HwRange>(
                    segments: [
                      ButtonSegment(
                        value: HwRange.day,
                        label: Text(l10n.dayView),
                      ),
                      ButtonSegment(
                        value: HwRange.week,
                        label: Text(l10n.week),
                      ),
                      ButtonSegment(
                        value: HwRange.month,
                        label: Text(l10n.month),
                      ),
                    ],
                    selected: {draftRange},
                    onSelectionChanged: (s) {
                      setModal(() => draftRange = s.first);
                    },
                  ),
                  if (!isTeacher) ...[
                    const SizedBox(height: AppSpace.section),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(l10n.filterUnfinishedOnly),
                      subtitle: Text(
                        l10n.filterUnfinishedOnlyHint,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: context.mutedInk,
                        ),
                      ),
                      value: draftUnfinished,
                      onChanged: (v) => setModal(() => draftUnfinished = v),
                    ),
                  ],
                  if (isTeacher) ...[
                    const SizedBox(height: AppSpace.section),
                    DropdownButtonFormField<String?>(
                      key: ValueKey(draftClass),
                      initialValue: draftClass,
                      isExpanded: true,
                      decoration: InputDecoration(
                        labelText: l10n.filterClass,
                      ),
                      items: _classFilterItems(l10n),
                      onChanged: (v) => setModal(() => draftClass = v),
                    ),
                  ],
                  const SizedBox(height: AppSpace.section),
                  Row(
                    children: [
                      TextButton(
                        onPressed: () {
                          setModal(() {
                            draftRange = HwRange.day;
                            draftUnfinished = false;
                            draftClass = null;
                          });
                        },
                        child: Text(l10n.resetFilters),
                      ),
                      const Spacer(),
                      FilledButton(
                        onPressed: () => Navigator.pop(ctx, true),
                        child: Text(l10n.applyFilters),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (applied == true && mounted) {
      setState(() {
        range = draftRange;
        unfinishedOnly = draftUnfinished;
        classFilter = draftClass;
      });
      await _load(reset: true);
    }
  }

  List<DropdownMenuItem<String?>> _classFilterItems(AppLocalizations l10n) {
    final out = <DropdownMenuItem<String?>>[
      DropdownMenuItem(
        value: null,
        child: Text(l10n.filterAll, overflow: TextOverflow.ellipsis),
      ),
    ];
    for (final g in classGroups) {
      final group = g as Map<String, dynamic>;
      final groupId = group['id'] as String;
      final groupName = group['name'] as String;
      out.add(
        DropdownMenuItem(
          value: 'g:$groupId',
          child: Text(
            l10n.filterWholeClass(groupName),
            overflow: TextOverflow.ellipsis,
          ),
        ),
      );
      for (final s in (group['sections'] as List? ?? [])) {
        final section = s as Map<String, dynamic>;
        out.add(
          DropdownMenuItem(
            value: 's:${section['id']}',
            child: Text(
              '  ${section['name']}',
              overflow: TextOverflow.ellipsis,
            ),
          ),
        );
      }
    }
    return out;
  }

  List<Map<String, dynamic>> get _visible => items;

  Widget _loadMoreControl(AppLocalizations l10n) {
    if (!hasMore) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.page,
        vertical: AppSpace.md,
      ),
      child: TextButton(
        onPressed: loadingMore ? null : () => _load(reset: false),
        child: loadingMore
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : Text(l10n.loadMore),
      ),
    );
  }

  String _sectionKey(Map<String, dynamic> item) {
    final cls = item['class'] as Map?;
    return cls?['id'] as String? ?? '_none';
  }

  String _sectionLabel(Map<String, dynamic> item) {
    final cls = item['class'] as Map?;
    if (cls == null) return '-';
    final group = cls['group']?['name'] as String?;
    final name = cls['name'] as String? ?? '';
    if (group != null && group.isNotEmpty) return '$group · $name';
    return name.isEmpty ? '-' : name;
  }

  String _dayKey(Map<String, dynamic> item) {
    final due = DateTime.tryParse(item['dueAt'] as String? ?? '');
    if (due == null) return '';
    final local = due.toLocal();
    return _isoDate(DateTime(local.year, local.month, local.day));
  }

  int _totalMinutes(List<Map<String, dynamic>> list) {
    var sum = 0;
    for (final item in list) {
      final m = item['expectedMinutes'] as int?;
      if (m != null && m > 0) sum += m;
    }
    return sum;
  }

  Widget _totalTimeBanner(AppLocalizations l10n, int minutes) {
    if (minutes <= 0) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpace.page,
        AppSpace.sm,
        AppSpace.page,
        0,
      ),
      child: Row(
        children: [
          Icon(Icons.schedule_outlined, size: 18, color: context.mutedInk),
          const SizedBox(width: 8),
          Text(
            l10n.totalExpectedTime(formatExpectedMinutes(minutes)),
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: context.mutedInk,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _toggle(Map<String, dynamic> item) async {
    final done = !(item['done'] == true);
    final body = <String, dynamic>{'done': done};
    if (widget.childId != null) body['studentId'] = widget.childId;
    await api.patch('/assignments/${item['id']}/completion', body);
    await _load(reset: true);
  }

  Future<void> _open(Map<String, dynamic> item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AssignmentDetailScreen(
          assignmentId: item['id'] as String,
          role: widget.role,
          userId: widget.userId,
          childId: widget.childId,
          canEdit: isTeacher,
          onChanged: () => _load(reset: true),
        ),
      ),
    );
    await _load(reset: true);
  }

  String get _headerTitle {
    final l10n = AppLocalizations.of(context)!;
    switch (range) {
      case HwRange.day:
        return formatDayHeader(
          _isoDate(_localDay),
          todayLabel: l10n.today,
          tomorrowLabel: l10n.tomorrow,
        );
      case HwRange.week:
        final end = _weekStart.add(const Duration(days: 6));
        return '${DateFormat.MMMd().format(_weekStart)} – ${DateFormat.MMMd().format(end)}';
      case HwRange.month:
        return DateFormat.yMMMM().format(_monthStart);
    }
  }

  String get _headerSubtitle {
    final l10n = AppLocalizations.of(context)!;
    return switch (range) {
      HwRange.day => DateFormat.yMMMd().format(_localDay),
      HwRange.week => l10n.week,
      HwRange.month => l10n.month,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final muted = context.mutedInk;
    final visible = _visible;
    final primary = Theme.of(context).colorScheme.primary;

    return FloatingSearchLayer(
      value: query,
      onChanged: _onQueryChanged,
      // Always clear shell nav (pushed homework pages keep the glass bar).
      glassNav: true,
      actionButton: widget.onAdd == null
          ? null
          : GlassActionButton(
              onPressed: widget.onAdd!,
              icon: Icons.add_rounded,
              tooltip: l10n.addHomework,
            ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.sm,
              AppSpace.md,
              AppSpace.sm,
              AppSpace.sm,
            ),
            child: Row(
              children: [
                IconButton(
                  onPressed: _openFilters,
                  icon: Badge(
                    isLabelVisible: _filtersActive,
                    smallSize: 8,
                    child: Icon(
                      _filtersActive
                          ? Icons.filter_alt_rounded
                          : Icons.filter_alt_outlined,
                      size: 22,
                    ),
                  ),
                  color: _filtersActive
                      ? Theme.of(context).colorScheme.primary
                      : muted,
                  tooltip: l10n.filters,
                ),
                IconButton(
                  onPressed: () => _shift(-1),
                  icon: const DirectionalIcon(Icons.chevron_left_rounded),
                  color: muted,
                ),
                Expanded(
                  child: InkWell(
                    onTap: _pickDate,
                    borderRadius: BorderRadius.circular(8),
                    child: Column(
                      children: [
                        Text(
                          _headerTitle,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          _headerSubtitle,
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
                ),
                IconButton(
                  onPressed: _pickDate,
                  icon: const Icon(Icons.calendar_month_outlined, size: 22),
                  color: muted,
                  tooltip: l10n.pickDate,
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: RefreshIndicator(
              color: brandFg(primary),
              onRefresh: () => _load(reset: true),
              child: loading
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        SizedBox(
                          height: MediaQuery.sizeOf(context).height * 0.35,
                          child: const Center(child: CircularProgressIndicator()),
                        ),
                      ],
                    )
                  : error != null
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          children: [
                            SizedBox(
                              height: MediaQuery.sizeOf(context).height * 0.35,
                              child: Center(
                                child: Text(
                                  error!,
                                  style: const TextStyle(color: AppColors.danger),
                                ),
                              ),
                            ),
                          ],
                        )
                      : isTeacher
                          ? _buildTeacherBody(l10n, visible)
                          : _buildStudentBody(l10n, visible),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStudentBody(
    AppLocalizations l10n,
    List<Map<String, dynamic>> visible,
  ) {
    final homework =
        visible.where((i) => i['type'] == 'HOMEWORK').toList();
    final tests = visible.where((i) => i['type'] == 'TEST').toList();

    if (homework.isEmpty && tests.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: floatingListPadding(
          context,
          glassNav: true,
          hasActionFab: widget.onAdd != null,
        ),
        children: [
          EmptyHint(
            l10n.noAssignmentsInRange,
            icon: Icons.assignment_outlined,
          ),
        ],
      );
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: floatingListPadding(
        context,
        glassNav: true,
        hasActionFab: widget.onAdd != null,
      ),
      children: [
        if (range == HwRange.day) _totalTimeBanner(l10n, _totalMinutes(visible)),
        ..._typeSection(
          l10n.assignmentsSection,
          homework,
          groupByDay: range != HwRange.day,
        ),
        ..._typeSection(
          l10n.testsSection,
          tests,
          groupByDay: range != HwRange.day,
        ),
        _loadMoreControl(l10n),
      ],
    );
  }

  /// Teacher: [day →] section → assignments / tests.
  Widget _buildTeacherBody(
    AppLocalizations l10n,
    List<Map<String, dynamic>> visible,
  ) {
    if (visible.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: floatingListPadding(
          context,
          glassNav: true,
          hasActionFab: widget.onAdd != null,
        ),
        children: [
          EmptyHint(
            l10n.noAssignmentsInRange,
            icon: Icons.assignment_outlined,
          ),
        ],
      );
    }

    final children = <Widget>[];
    if (range == HwRange.day) {
      children.add(_totalTimeBanner(l10n, _totalMinutes(visible)));
      children.addAll(_sectionBlocks(l10n, visible));
    } else {
      final byDay = <String, List<Map<String, dynamic>>>{};
      for (final item in visible) {
        final key = _dayKey(item);
        if (key.isEmpty) continue;
        (byDay[key] ??= []).add(item);
      }
      final days = byDay.keys.toList()..sort();
      for (final day in days) {
        final dayItems = byDay[day]!;
        final total = _totalMinutes(dayItems);
        children.add(
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.section,
              AppSpace.page,
              AppSpace.sm,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    formatDayHeader(
                      day,
                      todayLabel: l10n.today,
                      tomorrowLabel: l10n.tomorrow,
                    ),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                if (total > 0)
                  Text(
                    formatExpectedMinutes(total),
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: context.mutedInk,
                    ),
                  ),
              ],
            ),
          ),
        );
        children.addAll(_sectionBlocks(l10n, dayItems));
      }
    }

    children.add(_loadMoreControl(l10n));

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: floatingListPadding(
        context,
        glassNav: true,
        hasActionFab: widget.onAdd != null,
      ),
      children: children,
    );
  }

  List<Widget> _sectionBlocks(
    AppLocalizations l10n,
    List<Map<String, dynamic>> list,
  ) {
    final bySection = <String, List<Map<String, dynamic>>>{};
    final labels = <String, String>{};
    for (final item in list) {
      final key = _sectionKey(item);
      labels[key] = _sectionLabel(item);
      (bySection[key] ??= []).add(item);
    }
    final keys = bySection.keys.toList()
      ..sort((a, b) => labels[a]!.compareTo(labels[b]!));

    final out = <Widget>[];
    for (final key in keys) {
      final sectionItems = bySection[key]!;
      final homework =
          sectionItems.where((i) => i['type'] == 'HOMEWORK').toList();
      final tests = sectionItems.where((i) => i['type'] == 'TEST').toList();
      final color = AppColors.forSubject(labels[key]!);

      out.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.md,
            AppSpace.page,
            0,
          ),
          child: Row(
            children: [
              Container(
                width: AppSpace.accentBar,
                height: 18,
                decoration: BoxDecoration(
                  color: color,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(width: AppSpace.sm),
              Expanded(
                child: Text(
                  labels[key]!,
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      );
      out.addAll(
        _typeSection(
          l10n.assignmentsSection,
          homework,
          groupByDay: false,
          compact: true,
        ),
      );
      out.addAll(
        _typeSection(
          l10n.testsSection,
          tests,
          groupByDay: false,
          compact: true,
        ),
      );
    }
    return out;
  }

  List<Widget> _typeSection(
    String title,
    List<Map<String, dynamic>> list, {
    required bool groupByDay,
    bool compact = false,
  }) {
    if (list.isEmpty) return [];
    final l10n = AppLocalizations.of(context)!;
    return [
      Padding(
        padding: EdgeInsets.fromLTRB(
          compact ? AppSpace.page + 12 : AppSpace.page,
          compact ? AppSpace.sm : AppSpace.md,
          AppSpace.page,
          0,
        ),
        child: SectionHeader(
          title,
          count: list.length,
        ),
      ),
      if (!groupByDay)
        ...list.map(_tile)
      else
        ..._groupedByDay(list, l10n),
    ];
  }

  List<Widget> _groupedByDay(
    List<Map<String, dynamic>> list,
    AppLocalizations l10n,
  ) {
    final byDay = <String, List<Map<String, dynamic>>>{};
    for (final item in list) {
      final key = _dayKey(item);
      if (key.isEmpty) continue;
      (byDay[key] ??= []).add(item);
    }
    final keys = byDay.keys.toList()..sort();
    final out = <Widget>[];
    for (final key in keys) {
      final dayItems = byDay[key]!;
      final total = _totalMinutes(dayItems);
      out.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.md,
            AppSpace.page,
            AppSpace.sm,
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  formatDayHeader(
                    key,
                    todayLabel: l10n.today,
                    tomorrowLabel: l10n.tomorrow,
                  ),
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: context.mutedInk,
                  ),
                ),
              ),
              if (total > 0)
                Text(
                  formatExpectedMinutes(total),
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: context.mutedInk,
                  ),
                ),
            ],
          ),
        ),
      );
      out.addAll(dayItems.map(_tile));
    }
    return out;
  }

  Widget _tile(Map<String, dynamic> item) {
    final done = item['done'] == true;
    final subject = item['subject'] as String? ?? '';
    final color = AppColors.forSubject(subject);
    final isTest = (item['type'] as String?) == 'TEST';
    final expected = item['expectedMinutes'] as int?;

    return DenseListRow(
      accent: color,
      onTap: () => _open(item),
      child: Row(
        children: [
          if (!isTeacher)
            IconButton(
              icon: Icon(
                done
                    ? Icons.check_circle_rounded
                    : Icons.radio_button_unchecked,
                size: 22,
                color: done ? AppColors.leaf : context.mutedInk,
              ),
              onPressed: () => _toggle(item),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Course name (normal weight) · due · expected time
                Row(
                  children: [
                    if (subject.isNotEmpty) ...[
                      Flexible(
                        child: Text(
                          subject,
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w400,
                            color: context.ink,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      Text(
                        ' · ',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: context.mutedInk,
                        ),
                      ),
                    ],
                    Icon(
                      Icons.calendar_today_rounded,
                      size: 12,
                      color: context.mutedInk,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      formatDue(item['dueAt'] as String),
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w400,
                        color: context.mutedInk,
                      ),
                    ),
                    if (expected != null && expected > 0) ...[
                      Text(
                        ' · ',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: context.mutedInk,
                        ),
                      ),
                      Text(
                        formatExpectedMinutes(expected),
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w400,
                          color: context.mutedInk,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        item['title'] as String,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w600,
                          decoration: !isTeacher && done
                              ? TextDecoration.lineThrough
                              : null,
                          color: !isTeacher && done
                              ? context.mutedInk
                              : context.ink,
                        ),
                      ),
                    ),
                    if (isTest)
                      Icon(
                        Icons.quiz_outlined,
                        size: 16,
                        color: context.mutedInk,
                      ),
                  ],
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
  }
}

/// Back-compat alias for student shell.
class StudentHomeworkScreen extends HomeworkCalendarScreen {
  const StudentHomeworkScreen({
    super.key,
    super.childId,
    required super.role,
    super.userId,
  });
}
