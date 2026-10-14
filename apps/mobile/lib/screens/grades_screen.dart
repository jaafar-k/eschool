import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';

/// Grades grouped by school semester (custom names from admin).
class GradesScreen extends StatefulWidget {
  const GradesScreen({super.key, this.childId});

  final String? childId;

  @override
  State<GradesScreen> createState() => _GradesScreenState();
}

class _GradesScreenState extends State<GradesScreen> {
  List<dynamic> grades = [];
  List<dynamic> semesters = [];
  bool loading = true;
  String? error;
  String query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant GradesScreen oldWidget) {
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
      final results = await Future.wait([
        api.get('/grades$q'),
        api.get('/semesters'),
      ]);
      grades = results[0] as List<dynamic>;
      semesters = results[1] as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  List<_GradeGroup> _groups(AppLocalizations l10n) {
    final filtered = grades.where((g) {
      return matchesSearch(query, [
        g['subject'] as String?,
        g['letter'] as String?,
        '${g['score'] ?? ''}',
        g['semester']?['name'] as String?,
      ]);
    }).toList();

    final byId = <String?, List<dynamic>>{};
    for (final g in filtered) {
      final sid = g['semesterId'] as String? ?? g['semester']?['id'] as String?;
      byId.putIfAbsent(sid, () => []).add(g);
    }

    final groups = <_GradeGroup>[];
    final ordered = List<dynamic>.from(semesters)
      ..sort((a, b) {
        final ao = (a['sortOrder'] as num?)?.toInt() ?? 0;
        final bo = (b['sortOrder'] as num?)?.toInt() ?? 0;
        return ao.compareTo(bo);
      });

    for (final s in ordered) {
      final id = s['id'] as String;
      final items = byId.remove(id) ?? [];
      if (items.isEmpty) continue;
      groups.add(_GradeGroup(title: s['name'] as String, items: items));
    }

    final uncategorized = byId.remove(null) ?? [];
    for (final leftover in byId.values) {
      uncategorized.addAll(leftover);
    }
    if (uncategorized.isNotEmpty) {
      groups.add(
        _GradeGroup(title: l10n.uncategorizedGrades, items: uncategorized),
      );
    }
    return groups;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final listPad = floatingListPadding(context, glassNav: false);
    final groups = loading || error != null ? <_GradeGroup>[] : _groups(l10n);

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.grades)),
      body: FloatingSearchLayer(
        value: query,
        onChanged: (v) => setState(() => query = v),
        glassNav: false,
        child: RefreshIndicator(
          color: brandFg(primary),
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
                              style: const TextStyle(color: AppColors.danger),
                            ),
                          ),
                        ),
                      ],
                    )
                  : grades.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          children: [
                            EmptyHint(
                              l10n.noGrades,
                              icon: Icons.grade_outlined,
                            ),
                          ],
                        )
                      : ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          children: [
                            for (final group in groups) ...[
                              Padding(
                                padding: const EdgeInsets.fromLTRB(
                                  AppSpace.page,
                                  AppSpace.md,
                                  AppSpace.page,
                                  0,
                                ),
                                child: SectionHeader(
                                  group.title,
                                  count: group.items.length,
                                ),
                              ),
                              ...group.items.map((g) {
                                final subject = '${g['subject']}';
                                final color = AppColors.forSubject(subject);
                                return DenseListRow(
                                  accent: color,
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          subject,
                                          style: const TextStyle(
                                            fontSize: 14.5,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                      Text(
                                        '${g['score'] ?? g['letter'] ?? '-'}',
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w700,
                                          color: color,
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              }),
                            ],
                          ],
                        ),
        ),
      ),
    );
  }
}

class _GradeGroup {
  _GradeGroup({required this.title, required this.items});
  final String title;
  final List<dynamic> items;
}
