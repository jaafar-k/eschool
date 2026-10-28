import 'dart:async';

import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../theme.dart';

class NewMessageScreen extends StatefulWidget {
  const NewMessageScreen({super.key});

  @override
  State<NewMessageScreen> createState() => _NewMessageScreenState();
}

class _NewMessageScreenState extends State<NewMessageScreen> {
  static const _pageSize = 50;

  List<dynamic> contacts = [];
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
        contacts = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : contacts.length;
      final q = query.trim();
      final qs = StringBuffer(
        '/messages/contacts?limit=$_pageSize&offset=$offset',
      );
      if (q.isNotEmpty) {
        qs.write('&q=${Uri.encodeQueryComponent(q)}');
      }
      final data = await api.get(qs.toString()) as Map<String, dynamic>;
      final page = data['contacts'] as List<dynamic>? ?? [];
      if (!mounted) return;
      setState(() {
        contacts = reset ? page : [...contacts, ...page];
        hasMore = data['hasMore'] == true;
      });
    } catch (e) {
      if (!mounted) return;
      if (reset) {
        error = e.toString().replaceFirst('Exception: ', '');
      }
      // Keep existing contacts on load-more failure; user can scroll to retry
    } finally {
      if (mounted) {
        setState(() {
          loading = false;
          loadingMore = false;
        });
      }
    }
  }

  String _reasonLabel(AppLocalizations l10n, String? reason, String role) {
    return switch (reason) {
      'classmate' => l10n.contactClassmate,
      'homeroom' => l10n.contactHomeroom,
      'course' => l10n.contactTeacher,
      'student' => l10n.contactStudent,
      _ => role == 'TEACHER' ? l10n.contactTeacher : l10n.contactStudent,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.newMessage)),
      body: loading
          ? Center(child: CircularProgressIndicator(color: brandFg(primary)))
          : error != null
              ? Center(
                  child: Text(
                    error!,
                    style: const TextStyle(color: AppColors.danger),
                  ),
                )
              : Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpace.page,
                        AppSpace.md,
                        AppSpace.page,
                        AppSpace.sm,
                      ),
                      child: TextField(
                        onChanged: _onQueryChanged,
                        decoration: InputDecoration(
                          hintText: l10n.searchContacts,
                          prefixIcon: const Icon(Icons.search_rounded, size: 20),
                        ),
                      ),
                    ),
                    const Divider(height: 1),
                    Expanded(
                      child: contacts.isEmpty
                          ? EmptyHint(
                              l10n.noContacts,
                              icon: Icons.people_outline_rounded,
                            )
                          : ListView.builder(
                              controller: _scroll,
                              padding: const EdgeInsets.only(bottom: 24),
                              itemCount:
                                  contacts.length + (loadingMore ? 1 : 0),
                              itemBuilder: (context, i) {
                                if (i >= contacts.length) {
                                  return const Padding(
                                    padding: EdgeInsets.all(AppSpace.md),
                                    child: Center(
                                      child: SizedBox(
                                        width: 24,
                                        height: 24,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      ),
                                    ),
                                  );
                                }
                                final c =
                                    contacts[i] as Map<String, dynamic>;
                                final name =
                                    '${c['firstName']} ${c['lastName']}';
                                final role = c['role'] as String? ?? '';
                                final reason = c['reason'] as String?;
                                return DenseListRow(
                                  onTap: () => Navigator.pop(context, c),
                                  child: Row(
                                    children: [
                                      InitialsAvatar(name: name),
                                      const SizedBox(width: AppSpace.md),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              name,
                                              style: const TextStyle(
                                                fontSize: 14.5,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              _reasonLabel(l10n, reason, role),
                                              style: TextStyle(
                                                fontSize: 12,
                                                color: context.mutedInk,
                                              ),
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
                              },
                            ),
                    ),
                  ],
                ),
    );
  }
}
