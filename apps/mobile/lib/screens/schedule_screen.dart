import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/list_search_bar.dart';

class ScheduleScreen extends StatefulWidget {
  const ScheduleScreen({super.key, this.childId});

  final String? childId;

  @override
  State<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends State<ScheduleScreen> {
  DateTime selected = DateTime.now();
  Map<String, dynamic>? data;
  bool loading = true;
  String? error;
  String query = '';

  String get _dateParam {
    final y = selected.year.toString().padLeft(4, '0');
    final m = selected.month.toString().padLeft(2, '0');
    final d = selected.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ScheduleScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId) _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final parts = <String>['date=$_dateParam'];
      if (widget.childId != null) parts.add('childId=${widget.childId}');
      data = await api.get('/schedule?${parts.join('&')}')
          as Map<String, dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void _shift(int days) {
    setState(() {
      selected = selected.add(Duration(days: days));
    });
    _load();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now().subtract(const Duration(days: 60)),
      lastDate: DateTime.now().add(const Duration(days: 120)),
      initialDate: selected,
    );
    if (picked != null) {
      setState(() => selected = picked);
      await _load();
    }
  }

  bool _isNow(Map<String, dynamic> s) {
    try {
      final start = DateTime.parse(s['startsAt'] as String).toLocal();
      final end = DateTime.parse(s['endsAt'] as String).toLocal();
      final now = DateTime.now();
      return !now.isBefore(start) && now.isBefore(end);
    } catch (_) {
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final label = formatDayHeader(
      _dateParam,
      todayLabel: l10n.today,
      tomorrowLabel: l10n.tomorrow,
    );
    final muted = context.mutedInk;

    return Column(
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
                onPressed: () => _shift(-1),
                icon: const Icon(Icons.chevron_left_rounded),
                color: muted,
              ),
              Expanded(
                child: InkWell(
                  onTap: _pickDate,
                  borderRadius: BorderRadius.circular(8),
                  child: Column(
                    children: [
                      Text(
                        label,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        DateFormat.yMMMd().format(selected),
                        style: TextStyle(fontSize: 12, color: muted),
                      ),
                    ],
                  ),
                ),
              ),
              IconButton(
                onPressed: () => _shift(1),
                icon: const Icon(Icons.chevron_right_rounded),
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
        ListSearchBar(
          value: query,
          onChanged: (v) => setState(() => query = v),
        ),
        const Divider(height: 1),
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator())
              : error != null
                  ? Center(
                      child: Text(error!,
                          style: const TextStyle(color: AppColors.coral)))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: _buildList(l10n),
                    ),
        ),
      ],
    );
  }

  Widget _buildList(AppLocalizations l10n) {
    final all = ((data?['sessions'] as List?) ?? []).cast<Map<String, dynamic>>();
    final sessions = all.where((s) {
      return matchesSearch(query, [
        s['title'] as String?,
        s['subject'] as String?,
        s['room'] as String?,
        s['course']?['name'] as String?,
        s['class']?['name'] as String?,
      ]);
    }).toList();
    if (sessions.isEmpty) {
      return ListView(
        children: [
          EmptyHint(
            l10n.noSessionsToday,
            icon: Icons.event_busy_rounded,
          ),
        ],
      );
    }
    final primary = Theme.of(context).colorScheme.primary;
    return ListView.builder(
      padding: const EdgeInsets.only(bottom: 28),
      itemCount: sessions.length,
      itemBuilder: (context, i) {
        final s = sessions[i];
        final subject = s['subject'] as String? ?? '';
        final color = AppColors.forSubject(subject);
        final room = s['room'] as String? ?? '';
        final now = _isNow(s);
        return ColoredBox(
          color: now
              ? primary.withValues(alpha: context.isDark ? 0.12 : 0.06)
              : Colors.transparent,
          child: DenseListRow(
            accent: color,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 52,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        formatTime(s['startsAt'] as String),
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                          fontFeatures: const [FontFeature.tabularFigures()],
                          color: now ? primary : context.ink,
                        ),
                      ),
                      Text(
                        formatTime(s['endsAt'] as String),
                        style: TextStyle(
                          color: context.mutedInk,
                          fontSize: 11.5,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: AppSpace.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s['title'] as String,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        [subject, if (room.isNotEmpty) room].join(' · '),
                        style: TextStyle(
                          color: context.mutedInk,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
