import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'take_attendance_screen.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({
    super.key,
    this.childId,
    this.isStaff = false,
  });

  final String? childId;
  /// Teachers/admins see session list + take-roll; students/parents see records.
  final bool isStaff;

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  List<dynamic> attendance = [];
  bool loading = true;
  String? error;
  String query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant AttendanceScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId ||
        oldWidget.isStaff != widget.isStaff) {
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final q = widget.childId != null ? '?childId=${widget.childId}' : '';
      attendance = await api.get('/attendance$q') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Color _statusColor(String status) {
    return switch (status) {
      'PRESENT' => AppColors.leaf,
      'LATE' => AppColors.sun,
      'EXCUSED' => AppColors.dusk,
      _ => AppColors.coral,
    };
  }

  String _statusLabel(AppLocalizations l10n, String status) {
    return switch (status) {
      'PRESENT' => l10n.attendancePresent,
      'ABSENT' => l10n.attendanceAbsent,
      'LATE' => l10n.attendanceLate,
      'EXCUSED' => l10n.attendanceExcused,
      _ => status,
    };
  }

  Future<void> _openTake({String? classId, String? dateIso}) async {
    DateTime? initialDate;
    if (dateIso != null && dateIso.length >= 10) {
      initialDate = DateTime.tryParse(dateIso.substring(0, 10));
    }
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => TakeAttendanceScreen(
          initialClassId: classId,
          initialDate: initialDate,
        ),
      ),
    );
    if (saved == true) await _load();
  }

  String _classLabel(Map<String, dynamic>? cls) {
    if (cls == null) return '—';
    final name = cls['name'] as String? ?? '—';
    final group = cls['group']?['name'] as String?;
    if (group != null && group.isNotEmpty) return '$group · $name';
    return name;
  }

  Map<String, int> _counts(List records) {
    final out = <String, int>{
      'PRESENT': 0,
      'ABSENT': 0,
      'LATE': 0,
      'EXCUSED': 0,
    };
    for (final r in records) {
      final st = (r as Map)['status'] as String? ?? '';
      if (out.containsKey(st)) out[st] = out[st]! + 1;
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final muted = context.mutedInk;
    final listPad = floatingListPadding(
      context,
      glassNav: false,
      hasActionFab: widget.isStaff,
    );

    final filtered = widget.isStaff
        ? attendance.where((s) {
            final cls = s['class'] as Map?;
            final date = s['date'] as String?;
            return matchesSearch(query, [
              cls?['name'] as String?,
              cls?['group']?['name'] as String?,
              date,
            ]);
          }).toList()
        : attendance.where((r) {
            final status = r['status'] as String? ?? '';
            final date = r['session']?['date'] as String?;
            return matchesSearch(query, [status, date]);
          }).toList();

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.attendance)),
      body: FloatingSearchLayer(
        value: query,
        onChanged: (v) => setState(() => query = v),
        glassNav: false,
        actionButton: widget.isStaff
            ? FloatingActionButton(
                onPressed: () => _openTake(),
                backgroundColor: primary,
                tooltip: l10n.takeAttendance,
                child: const Icon(Icons.fact_check_outlined),
              )
            : null,
        child: RefreshIndicator(
          color: primary,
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
                              style: const TextStyle(color: AppColors.coral),
                            ),
                          ),
                        ),
                      ],
                    )
                  : filtered.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          children: [
                            EmptyHint(
                              l10n.noAttendance,
                              icon: Icons.fact_check_outlined,
                            ),
                          ],
                        )
                      : ListView.builder(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          itemCount: filtered.length,
                          itemBuilder: (context, i) {
                            if (widget.isStaff) {
                              return _sessionRow(
                                l10n,
                                muted,
                                filtered[i] as Map<String, dynamic>,
                              );
                            }
                            return _recordRow(
                              l10n,
                              filtered[i] as Map<String, dynamic>,
                            );
                          },
                        ),
        ),
      ),
    );
  }

  Widget _recordRow(AppLocalizations l10n, Map<String, dynamic> r) {
    final status = r['status'] as String? ?? '—';
    final date = r['session']?['date'] as String?;
    final color = _statusColor(status);
    return DenseListRow(
      child: Row(
        children: [
          Expanded(
            child: Text(
              date != null ? formatDue(date) : status,
              style: const TextStyle(
                fontSize: 14.5,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              _statusLabel(l10n, status),
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: color,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _sessionRow(
    AppLocalizations l10n,
    Color muted,
    Map<String, dynamic> s,
  ) {
    final date = s['date'] as String?;
    final cls = s['class'] as Map<String, dynamic>?;
    final classId = (s['classId'] as String?) ?? (cls?['id'] as String?);
    final records = s['records'] as List? ?? [];
    final counts = _counts(records);

    return DenseListRow(
      onTap: classId == null
          ? null
          : () => _openTake(classId: classId, dateIso: date),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  _classLabel(cls),
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              DirectionalIcon(
                Icons.chevron_right_rounded,
                size: 20,
                color: muted,
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            date != null ? formatDue(date) : '—',
            style: TextStyle(fontSize: 12.5, color: muted),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final entry in counts.entries)
                if (entry.value > 0)
                  Text(
                    '${_statusLabel(l10n, entry.key)} ${entry.value}',
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: _statusColor(entry.key),
                    ),
                  ),
              if (records.isEmpty)
                Text(
                  '0',
                  style: TextStyle(fontSize: 11.5, color: muted),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
