import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/list_search_bar.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key, this.childId});

  final String? childId;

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
    if (oldWidget.childId != widget.childId) _load();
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
      _ => AppColors.coral,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final filtered = attendance.where((r) {
      final status = r['status'] as String? ?? '';
      final date = r['session']?['date'] as String?;
      return matchesSearch(query, [status, date]);
    }).toList();

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.attendance)),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : error != null
              ? Center(
                  child: Text(
                    error!,
                    style: const TextStyle(color: AppColors.coral),
                  ),
                )
              : Column(
                  children: [
                    ListSearchBar(
                      value: query,
                      onChanged: (v) => setState(() => query = v),
                    ),
                    const Divider(height: 1),
                    Expanded(
                      child: RefreshIndicator(
                        onRefresh: _load,
                        child: filtered.isEmpty
                            ? ListView(
                                physics:
                                    const AlwaysScrollableScrollPhysics(),
                                children: [
                                  EmptyHint(
                                    l10n.noAttendance,
                                    icon: Icons.fact_check_outlined,
                                  ),
                                ],
                              )
                            : ListView.builder(
                                physics:
                                    const AlwaysScrollableScrollPhysics(),
                                padding: const EdgeInsets.only(
                                    bottom: AppSpace.lg),
                                itemCount: filtered.length,
                                itemBuilder: (context, i) {
                                  final r = filtered[i];
                                  final status =
                                      r['status'] as String? ?? '—';
                                  final date =
                                      r['session']?['date'] as String?;
                                  final color = _statusColor(status);
                                  return DenseListRow(
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            date != null
                                                ? formatDue(date)
                                                : status,
                                            style: const TextStyle(
                                              fontSize: 14.5,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 3,
                                          ),
                                          decoration: BoxDecoration(
                                            color: color.withValues(
                                                alpha: 0.14),
                                            borderRadius:
                                                BorderRadius.circular(6),
                                          ),
                                          child: Text(
                                            status,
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
                                },
                              ),
                      ),
                    ),
                  ],
                ),
    );
  }
}
