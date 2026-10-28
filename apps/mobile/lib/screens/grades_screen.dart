import 'dart:async';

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
  static const _pageSize = 50;

  List<dynamic> grades = [];
  List<dynamic> semesters = [];
  bool loading = true;
  bool loadingMore = false;
  bool hasMore = false;
  String? error;
  String query = '';
  Timer? _searchDebounce;
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _load(reset: true);
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant GradesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.childId != widget.childId) _load(reset: true);
  }

  void _onScroll() {
    if (!_scroll.hasClients || loadingMore || !hasMore || loading) return;
    final pos = _scroll.position;
    if (pos.pixels >= pos.maxScrollExtent - 120) {
      _load(reset: false);
    }
  }

  void _onQueryChanged(String value) {
    setState(() => query = value);
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      _load(reset: true);
    });
  }

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        loading = true;
        error = null;
        grades = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : grades.length;
      final parts = <String>['limit=$_pageSize', 'offset=$offset'];
      final q = query.trim();
      if (q.isNotEmpty) {
        parts.add('q=${Uri.encodeQueryComponent(q)}');
      }
      if (widget.childId != null) {
        parts.add('childId=${Uri.encodeQueryComponent(widget.childId!)}');
      }
      final futures = <Future>[
        api.get('/grades?${parts.join('&')}'),
      ];
      if (reset) futures.add(api.get('/semesters'));
      final results = await Future.wait(futures);
      final data = results[0] as Map<String, dynamic>;
      final page = data['grades'] as List<dynamic>? ?? [];
      if (!mounted) return;
      setState(() {
        grades = reset ? page : [...grades, ...page];
        hasMore = data['hasMore'] == true;
        if (reset && results.length > 1) {
          semesters = results[1] as List<dynamic>;
        }
      });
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

  List<_GradeGroup> _groups(AppLocalizations l10n) {
    final byId = <String?, List<dynamic>>{};
    for (final g in grades) {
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
        onChanged: _onQueryChanged,
        glassNav: false,
        child: RefreshIndicator(
          color: brandFg(primary),
          onRefresh: () => _load(reset: true),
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
                          controller: _scroll,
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
                            if (loadingMore)
                              const Padding(
                                padding: EdgeInsets.all(16),
                                child: Center(
                                  child: CircularProgressIndicator(),
                                ),
                              ),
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
