import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
import '../main.dart';
import '../theme.dart';

class ChatScreen extends StatefulWidget {
  const ChatScreen({
    super.key,
    required this.user,
    required this.peer,
    this.conversationId,
  });

  final Map<String, dynamic> user;
  final Map<String, dynamic> peer;
  final String? conversationId;

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _controller = TextEditingController();
  final _scroll = ScrollController();
  List<dynamic> messages = [];
  String? conversationId;
  bool loading = true;
  bool loadingOlder = false;
  bool hasMore = false;
  bool sending = false;
  String? error;

  String get _myId => widget.user['id'] as String? ?? '';

  String get _peerName =>
      '${widget.peer['firstName'] ?? ''} ${widget.peer['lastName'] ?? ''}'
          .trim();

  @override
  void initState() {
    super.initState();
    conversationId = widget.conversationId;
    _scroll.addListener(_onScroll);
    _load();
  }

  @override
  void dispose() {
    _scroll.removeListener(_onScroll);
    _controller.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scroll.hasClients || loadingOlder || !hasMore) return;
    if (_scroll.position.pixels <= 80) {
      _loadOlder();
    }
  }

  Future<void> _load() async {
    if (conversationId == null) {
      setState(() {
        loading = false;
        messages = [];
        hasMore = false;
      });
      return;
    }
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final data = await api.get(
        '/messages/conversations/$conversationId/messages?limit=50',
      ) as Map<String, dynamic>;
      messages = data['messages'] as List<dynamic>? ?? [];
      hasMore = data['hasMore'] == true;
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) {
        setState(() => loading = false);
        _scrollToEnd();
      }
    }
  }

  Future<void> _loadOlder() async {
    if (conversationId == null || messages.isEmpty || loadingOlder || !hasMore) {
      return;
    }
    final oldest = messages.first as Map<String, dynamic>;
    final before = oldest['createdAt'] as String?;
    if (before == null || before.isEmpty) return;

    setState(() => loadingOlder = true);
    try {
      final encoded = Uri.encodeQueryComponent(before);
      final data = await api.get(
        '/messages/conversations/$conversationId/messages?limit=50&before=$encoded',
      ) as Map<String, dynamic>;
      final older = data['messages'] as List<dynamic>? ?? [];
      if (!mounted) return;
      final prevMax = _scroll.position.maxScrollExtent;
      setState(() {
        messages = [...older, ...messages];
        hasMore = data['hasMore'] == true;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_scroll.hasClients) return;
        final delta = _scroll.position.maxScrollExtent - prevMax;
        _scroll.jumpTo(_scroll.position.pixels + delta);
      });
    } catch (_) {
      // Keep existing messages; user can scroll again to retry
    } finally {
      if (mounted) setState(() => loadingOlder = false);
    }
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.animateTo(
        _scroll.position.maxScrollExtent,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    });
  }

  Future<void> _send() async {
    final body = _controller.text.trim();
    if (body.isEmpty || sending) return;
    setState(() => sending = true);
    try {
      final res = await api.post('/messages', {
        'recipientId': widget.peer['id'],
        'body': body,
      }) as Map<String, dynamic>;
      _controller.clear();
      conversationId = res['conversationId'] as String?;
      final msg = res['message'];
      if (msg != null) {
        setState(() => messages = [...messages, msg]);
        _scrollToEnd();
      } else if (conversationId != null) {
        await _load();
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
        ),
      );
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  /// Flatten messages with a day separator whenever the local calendar day changes.
  List<_ChatRow> _rows(AppLocalizations l10n) {
    final rows = <_ChatRow>[];
    String? lastYmd;
    for (final raw in messages) {
      final m = raw as Map<String, dynamic>;
      final iso = m['createdAt'] as String?;
      final ymd = iso == null
          ? null
          : DateFormat('yyyy-MM-dd').format(DateTime.parse(iso).toLocal());
      if (ymd != null && ymd != lastYmd) {
        rows.add(
          _ChatDayLabel(
            formatDayHeader(ymd, todayLabel: l10n.today),
          ),
        );
        lastYmd = ymd;
      }
      rows.add(_ChatBubbleRow(m));
    }
    return rows;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    final rows = loading || error != null || messages.isEmpty
        ? const <_ChatRow>[]
        : _rows(l10n);

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(_peerName.isEmpty ? l10n.messages : _peerName)),
      body: Column(
        children: [
          if (loadingOlder) const LinearProgressIndicator(minHeight: 2),
          Expanded(
            child: loading
                ? Center(child: CircularProgressIndicator(color: primary))
                : error != null
                    ? Center(
                        child: Text(
                          error!,
                          style: const TextStyle(color: AppColors.coral),
                        ),
                      )
                    : messages.isEmpty
                        ? Center(
                            child: EmptyHint(
                              l10n.noMessagesYet,
                              icon: Icons.chat_bubble_outline_rounded,
                            ),
                          )
                        : ListView.builder(
                            controller: _scroll,
                            padding: const EdgeInsets.fromLTRB(
                              AppSpace.page,
                              AppSpace.page,
                              AppSpace.page,
                              AppSpace.sm,
                            ),
                            itemCount: rows.length,
                            itemBuilder: (context, i) {
                              final row = rows[i];
                              if (row is _ChatDayLabel) {
                                return _DateSeparator(label: row.label);
                              }
                              final m = (row as _ChatBubbleRow).message;
                              final mine = m['senderId'] == _myId;
                              final created = m['createdAt'] as String?;
                              return _Bubble(
                                text: m['body'] as String? ?? '',
                                mine: mine,
                                primary: primary,
                                time: created == null ? null : formatTime(created),
                              );
                            },
                          ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpace.page,
                AppSpace.sm,
                AppSpace.page,
                AppSpace.page,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: InputDecoration(
                        hintText: l10n.messageHint,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpace.sm),
                  IconButton.filled(
                    onPressed: sending ? null : _send,
                    style: IconButton.styleFrom(
                      backgroundColor: primary,
                      foregroundColor: Colors.white,
                    ),
                    icon: sending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

sealed class _ChatRow {
  const _ChatRow();
}

class _ChatDayLabel extends _ChatRow {
  const _ChatDayLabel(this.label);
  final String label;
}

class _ChatBubbleRow extends _ChatRow {
  const _ChatBubbleRow(this.message);
  final Map<String, dynamic> message;
}

class _DateSeparator extends StatelessWidget {
  const _DateSeparator({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpace.md),
      child: Center(
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: context.mutedInk,
          ),
        ),
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.text,
    required this.mine,
    required this.primary,
    this.time,
  });

  final String text;
  final bool mine;
  final Color primary;
  final String? time;

  @override
  Widget build(BuildContext context) {
    final bg = mine
        ? primary.withValues(alpha: 0.88)
        : (context.isDark ? AppColors.darkCard : const Color(0xFFECEEF0));
    final fg = mine ? Colors.white : context.ink;
    final timeFg = mine
        ? Colors.white.withValues(alpha: 0.75)
        : context.mutedInk;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 6),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.78,
        ),
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(14),
            topRight: const Radius.circular(14),
            bottomLeft: Radius.circular(mine ? 14 : 4),
            bottomRight: Radius.circular(mine ? 4 : 14),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          mainAxisSize: MainAxisSize.min,
          children: [
            // Keep message text start-aligned inside the bubble
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: Text(
                text,
                style: TextStyle(
                  color: fg,
                  fontSize: 14,
                  height: 1.35,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
            if (time != null) ...[
              const SizedBox(height: 4),
              Text(
                time!,
                style: TextStyle(
                  color: timeFg,
                  fontSize: 10.5,
                  fontWeight: FontWeight.w500,
                  height: 1,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
