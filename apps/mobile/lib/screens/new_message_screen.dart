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
  List<dynamic> contacts = [];
  bool loading = true;
  String? error;
  String query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      contacts = await api.get('/messages/contacts') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  List<dynamic> get _filtered {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return contacts;
    return contacts.where((c) {
      final m = c as Map<String, dynamic>;
      final name =
          '${m['firstName'] ?? ''} ${m['lastName'] ?? ''}'.toLowerCase();
      final email = (m['email'] as String? ?? '').toLowerCase();
      return name.contains(q) || email.contains(q);
    }).toList();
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
    final filtered = _filtered;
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
                        onChanged: (v) => setState(() => query = v),
                        decoration: InputDecoration(
                          hintText: l10n.searchContacts,
                          prefixIcon: const Icon(Icons.search_rounded, size: 20),
                        ),
                      ),
                    ),
                    const Divider(height: 1),
                    Expanded(
                      child: filtered.isEmpty
                          ? EmptyHint(
                              l10n.noContacts,
                              icon: Icons.people_outline_rounded,
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.only(bottom: 24),
                              itemCount: filtered.length,
                              itemBuilder: (context, i) {
                                final c =
                                    filtered[i] as Map<String, dynamic>;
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
