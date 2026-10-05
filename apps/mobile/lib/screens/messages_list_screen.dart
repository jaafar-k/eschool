import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart';
import '../theme.dart';
import '../widgets/glass.dart';
import '../widgets/list_search_bar.dart';
import 'chat_screen.dart';
import 'new_message_screen.dart';

class MessagesListScreen extends StatefulWidget {
  const MessagesListScreen({
    super.key,
    required this.user,
    this.embedded = false,
  });

  final Map<String, dynamic> user;
  /// When true (main tab), omit AppBar — parent shell already has a header.
  final bool embedded;

  @override
  State<MessagesListScreen> createState() => _MessagesListScreenState();
}

class _MessagesListScreenState extends State<MessagesListScreen> {
  List<dynamic> conversations = [];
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
      conversations = await api.get('/messages/conversations') as List<dynamic>;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _openChat({
    String? conversationId,
    required Map<String, dynamic> peer,
  }) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ChatScreen(
          user: widget.user,
          conversationId: conversationId,
          peer: peer,
        ),
      ),
    );
    if (mounted) _load();
  }

  Future<void> _newMessage() async {
    final peer = await Navigator.of(context).push<Map<String, dynamic>>(
      MaterialPageRoute(builder: (_) => const NewMessageScreen()),
    );
    if (peer == null || !mounted) return;
    await _openChat(peer: peer);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final filtered = conversations.where((c) {
      final peer = c['peer'] as Map<String, dynamic>? ?? {};
      final name =
          '${peer['firstName'] ?? ''} ${peer['lastName'] ?? ''}'.trim();
      final last = c['lastMessage'] as Map<String, dynamic>?;
      return matchesSearch(query, [
        name,
        last?['body'] as String?,
      ]);
    }).toList();

    final listBody = loading
        ? Center(child: CircularProgressIndicator(color: primary))
        : error != null
            ? Center(
                child: Text(
                  error!,
                  style: const TextStyle(color: AppColors.coral),
                ),
              )
            : RefreshIndicator(
                color: primary,
                onRefresh: _load,
                child: filtered.isEmpty
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        children: [
                          EmptyHint(
                            l10n.noConversations,
                            icon: Icons.chat_bubble_outline_rounded,
                          ),
                        ],
                      )
                    : ListView.builder(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.only(bottom: 88),
                        itemCount: filtered.length,
                        itemBuilder: (context, i) {
                          final c = filtered[i] as Map<String, dynamic>;
                          final peer =
                              c['peer'] as Map<String, dynamic>? ?? {};
                          final name =
                              '${peer['firstName'] ?? ''} ${peer['lastName'] ?? ''}'
                                  .trim();
                          final last =
                              c['lastMessage'] as Map<String, dynamic>?;
                          final preview = last?['body'] as String? ?? '';
                          final when = last?['createdAt'] as String? ??
                              c['updatedAt'] as String?;
                          final unread = c['unreadCount'] as int? ?? 0;
                          final hasUnread = unread > 0;
                          return DenseListRow(
                            onTap: () => _openChat(
                              conversationId: c['id'] as String?,
                              peer: peer,
                            ),
                            child: Row(
                              children: [
                                InitialsAvatar(
                                    name: name.isEmpty ? '?' : name),
                                const SizedBox(width: AppSpace.md),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        name.isEmpty ? l10n.messages : name,
                                        style: TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: hasUnread
                                              ? FontWeight.w700
                                              : FontWeight.w600,
                                        ),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        preview.isEmpty
                                            ? l10n.noMessagesYet
                                            : preview,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 12.5,
                                          color: context.mutedInk,
                                          fontWeight: hasUnread
                                              ? FontWeight.w600
                                              : FontWeight.w400,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: AppSpace.sm),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    if (when != null)
                                      Text(
                                        formatDue(when),
                                        style: TextStyle(
                                          fontSize: 11,
                                          color: context.mutedInk,
                                        ),
                                      ),
                                    if (hasUnread) ...[
                                      const SizedBox(height: 4),
                                      Container(
                                        width: 8,
                                        height: 8,
                                        decoration: BoxDecoration(
                                          color: primary,
                                          shape: BoxShape.circle,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
              );

    final body = Column(
      children: [
        ListSearchBar(
          value: query,
          onChanged: (v) => setState(() => query = v),
        ),
        const Divider(height: 1),
        Expanded(child: listBody),
      ],
    );

    if (widget.embedded) {
      return Scaffold(
        backgroundColor: Colors.transparent,
        floatingActionButtonLocation: FloatingActionButtonLocation.endFloat,
        floatingActionButton: Padding(
          padding: floatingFabInset(context),
          child: FloatingActionButton(
            onPressed: _newMessage,
            tooltip: l10n.newMessage,
            child: const Icon(Icons.edit_rounded),
          ),
        ),
        body: body,
      );
    }

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(l10n.messages)),
      floatingActionButton: FloatingActionButton(
        onPressed: _newMessage,
        tooltip: l10n.newMessage,
        child: const Icon(Icons.edit_rounded),
      ),
      body: body,
    );
  }
}
