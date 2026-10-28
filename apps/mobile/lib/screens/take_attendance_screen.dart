import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';

const _statuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

class TakeAttendanceScreen extends StatefulWidget {
  const TakeAttendanceScreen({
    super.key,
    this.initialClassId,
    this.initialDate,
  });

  final String? initialClassId;
  final DateTime? initialDate;

  @override
  State<TakeAttendanceScreen> createState() => _TakeAttendanceScreenState();
}

class _TakeAttendanceScreenState extends State<TakeAttendanceScreen> {
  List<Map<String, dynamic>> classes = [];
  List<Map<String, dynamic>> students = [];
  final Map<String, String> marks = {};
  String? classId;
  late DateTime date;
  bool loadingMeta = true;
  bool loadingRoster = false;
  bool saving = false;
  String? error;

  @override
  void initState() {
    super.initState();
    date = widget.initialDate ?? DateTime.now();
    classId = widget.initialClassId;
    _loadClasses();
  }

  String _isoDate(DateTime d) {
    final local = DateTime(d.year, d.month, d.day);
    final y = local.year.toString().padLeft(4, '0');
    final m = local.month.toString().padLeft(2, '0');
    final day = local.day.toString().padLeft(2, '0');
    return '$y-$m-$day';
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

  Color _statusColor(String status) {
    return switch (status) {
      'PRESENT' => AppColors.leaf,
      'LATE' => AppColors.sun,
      'EXCUSED' => AppColors.dusk,
      _ => AppColors.danger,
    };
  }

  Future<void> _loadClasses() async {
    setState(() {
      loadingMeta = true;
      error = null;
    });
    try {
      final list =
          await api.getAllPages('/classes', itemsKey: 'classes');
      classes = list.cast<Map<String, dynamic>>();
      classId ??= classes.isNotEmpty ? classes.first['id'] as String : null;
      if (classId != null) await _loadRoster();
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loadingMeta = false);
    }
  }

  Future<void> _loadRoster() async {
    final cid = classId;
    if (cid == null) return;
    setState(() {
      loadingRoster = true;
      error = null;
    });
    try {
      final roster =
          await api.get('/classes/$cid/students') as List<dynamic>;
      students = roster.cast<Map<String, dynamic>>();

      final day = _isoDate(date);
      final page = await api.get(
        '/attendance?classId=${Uri.encodeComponent(cid)}&date=${Uri.encodeComponent(day)}&limit=20&offset=0',
      ) as Map<String, dynamic>;
      final sessions = page['sessions'] as List<dynamic>? ?? [];

      Map<String, String> existing = {};
      for (final raw in sessions) {
        final s = raw as Map<String, dynamic>;
        final sDate = (s['date'] as String?) ?? '';
        final sClass = s['classId'] as String?;
        if (sClass != null && sClass != cid) continue;
        if (sDate.isNotEmpty &&
            !sDate.startsWith(day) &&
            (sDate.length < 10 || sDate.substring(0, 10) != day)) {
          continue;
        }
        for (final r in (s['records'] as List? ?? [])) {
          final rec = r as Map<String, dynamic>;
          final sid = rec['studentId'] as String?;
          final st = rec['status'] as String?;
          if (sid != null && st != null) existing[sid] = st;
        }
        break;
      }

      marks
        ..clear()
        ..addEntries(
          students.map((s) {
            final id = s['id'] as String;
            return MapEntry(id, existing[id] ?? 'PRESENT');
          }),
        );
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
      students = [];
      marks.clear();
    } finally {
      if (mounted) setState(() => loadingRoster = false);
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: date,
      firstDate: DateTime(date.year - 2),
      lastDate: DateTime(date.year + 1),
    );
    if (picked == null) return;
    setState(() => date = picked);
    await _loadRoster();
  }

  Future<void> _save() async {
    final cid = classId;
    if (cid == null || students.isEmpty) return;
    final l10n = AppLocalizations.of(context)!;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await api.post('/attendance/sessions', {
        'classId': cid,
        'date': _isoDate(date),
        'records': students
            .map(
              (s) => {
                'studentId': s['id'],
                'status': marks[s['id'] as String] ?? 'PRESENT',
              },
            )
            .toList(),
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.attendanceSaved)),
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  void _setAll(String status) {
    setState(() {
      for (final s in students) {
        marks[s['id'] as String] = status;
      }
    });
  }

  String _classLabel(Map<String, dynamic> c) {
    final name = c['name'] as String? ?? '-';
    final group = c['group']?['name'] as String?;
    if (group != null && group.isNotEmpty) return '$group · $name';
    return name;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final muted = context.mutedInk;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.takeAttendance)),
      body: loadingMeta
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpace.md,
                    AppSpace.md,
                    AppSpace.md,
                    AppSpace.sm,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (error != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpace.sm),
                          child: Text(
                            error!,
                            style: const TextStyle(color: AppColors.danger),
                          ),
                        ),
                      InputDecorator(
                        decoration: InputDecoration(
                          labelText: l10n.classLabel,
                          border: const OutlineInputBorder(),
                          isDense: true,
                        ),
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            isExpanded: true,
                            value: classId,
                            hint: Text(l10n.classLabel),
                            items: classes
                                .map(
                                  (c) => DropdownMenuItem(
                                    value: c['id'] as String,
                                    child: Text(
                                      _classLabel(c),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: saving
                                ? null
                                : (v) async {
                                    setState(() => classId = v);
                                    await _loadRoster();
                                  },
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpace.sm),
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(l10n.pickDate),
                        subtitle: Text(_isoDate(date)),
                        trailing: Icon(Icons.calendar_month_outlined,
                            color: muted),
                        onTap: saving ? null : _pickDate,
                      ),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            '${l10n.attendanceSetAll}:',
                            style: TextStyle(fontSize: 12.5, color: muted),
                          ),
                          for (final s in _statuses)
                            ActionChip(
                              label: Text(
                                _statusLabel(l10n, s),
                                style: TextStyle(
                                  fontSize: 12,
                                  color: _statusColor(s),
                                ),
                              ),
                              onPressed: students.isEmpty || saving
                                  ? null
                                  : () => _setAll(s),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: loadingRoster
                      ? const Center(child: CircularProgressIndicator())
                      : students.isEmpty
                          ? EmptyHint(
                              l10n.attendanceEmptyRoster,
                              icon: Icons.groups_outlined,
                            )
                          : ListView.separated(
                              padding: const EdgeInsets.only(
                                bottom: AppSpace.lg,
                              ),
                              itemCount: students.length,
                              separatorBuilder: (_, __) =>
                                  const Divider(height: 1),
                              itemBuilder: (context, i) {
                                final s = students[i];
                                final id = s['id'] as String;
                                final status = marks[id] ?? 'PRESENT';
                                final color = _statusColor(status);
                                return ListTile(
                                  title: Text(
                                    '${s['firstName'] ?? ''} ${s['lastName'] ?? ''}'
                                        .trim(),
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w600,
                                      fontSize: 14.5,
                                    ),
                                  ),
                                  subtitle: Text(
                                    s['email'] as String? ?? '',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: muted,
                                    ),
                                  ),
                                  trailing: DropdownButton<String>(
                                    value: status,
                                    underline: const SizedBox.shrink(),
                                    onChanged: saving
                                        ? null
                                        : (v) {
                                            if (v == null) return;
                                            setState(() => marks[id] = v);
                                          },
                                    items: _statuses
                                        .map(
                                          (st) => DropdownMenuItem(
                                            value: st,
                                            child: Text(
                                              _statusLabel(l10n, st),
                                              style: TextStyle(
                                                color: _statusColor(st),
                                                fontWeight: FontWeight.w600,
                                                fontSize: 13,
                                              ),
                                            ),
                                          ),
                                        )
                                        .toList(),
                                  ),
                                  leading: CircleAvatar(
                                    radius: 16,
                                    backgroundColor:
                                        color.withValues(alpha: 0.15),
                                    child: Icon(
                                      Icons.person_outline,
                                      size: 18,
                                      color: color,
                                    ),
                                  ),
                                );
                              },
                            ),
                ),
                SafeArea(
                  top: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpace.md,
                      AppSpace.sm,
                      AppSpace.md,
                      AppSpace.md,
                    ),
                    child: FilledButton(
                      onPressed: saving ||
                              classId == null ||
                              students.isEmpty
                          ? null
                          : _save,
                      style: FilledButton.styleFrom(
                        backgroundColor: primary,
                        foregroundColor: onBrandFill(primary),
                        minimumSize: const Size.fromHeight(48),
                      ),
                      child: saving
                          ? SizedBox(
                              height: 22,
                              width: 22,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: onBrandFill(primary),
                              ),
                            )
                          : Text(l10n.saveAttendance),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
