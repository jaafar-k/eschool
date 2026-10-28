import 'dart:async';

import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';

class AnnouncementsScreen extends StatefulWidget {
  const AnnouncementsScreen({super.key, this.childId});

  final String? childId;

  @override
  State<AnnouncementsScreen> createState() => _AnnouncementsScreenState();
}

class _AnnouncementsScreenState extends State<AnnouncementsScreen> {
  static const _pageSize = 50;

  List<dynamic> announcements = [];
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
  void didUpdateWidget(covariant AnnouncementsScreen oldWidget) {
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
        announcements = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : announcements.length;
      final parts = <String>[
        'limit=$_pageSize',
        'offset=$offset',
      ];
      final q = query.trim();
      if (q.isNotEmpty) {
        parts.add('q=${Uri.encodeQueryComponent(q)}');
      }
      if (widget.childId != null) {
        parts.add('childId=${Uri.encodeQueryComponent(widget.childId!)}');
      }
      final data = await api.get('/announcements?${parts.join('&')}')
          as Map<String, dynamic>;
      final page = data['announcements'] as List<dynamic>? ?? [];
      if (!mounted) return;
      setState(() {
        announcements = reset ? page : [...announcements, ...page];
        hasMore = data['hasMore'] == true;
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

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = Theme.of(context).colorScheme.primary;
    final listPad = floatingListPadding(context, glassNav: false);

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.announcements)),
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
                  : announcements.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          children: [
                            EmptyHint(
                              l10n.noAnnouncements,
                              icon: Icons.campaign_outlined,
                            ),
                          ],
                        )
                      : ListView.builder(
                          controller: _scroll,
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: listPad,
                          itemCount:
                              announcements.length + (loadingMore ? 1 : 0),
                          itemBuilder: (context, i) {
                            if (i >= announcements.length) {
                              return const Padding(
                                padding: EdgeInsets.all(16),
                                child: Center(
                                  child: CircularProgressIndicator(),
                                ),
                              );
                            }
                            final a = announcements[i];
                            final created = a['createdAt'] as String?;
                            return DenseListRow(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    a['title'] as String,
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  if (created != null) ...[
                                    const SizedBox(height: 2),
                                    Text(
                                      formatDue(created),
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        color: context.mutedInk,
                                      ),
                                    ),
                                  ],
                                  const SizedBox(height: 4),
                                  Text(
                                    a['body'] as String,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 13,
                                      color: context.mutedInk,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
        ),
      ),
    );
  }
}
