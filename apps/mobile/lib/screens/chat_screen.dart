import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../locale_branding.dart';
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
    _load();
  }

  @override
  void dispose() {
    _controller.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (conversationId == null) {
      setState(() {
        loading = false;
        messages = [];
      });
      return;
    }
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final data = await api.get(
        '/messages/conversations/$conversationId/messages',
      ) as Map<String, dynamic>;
      messages = data['messages'] as List<dynamic>? ?? [];
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) {
        setState(() => loading = false);
        _scrollToEnd();
      }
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

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final primary = brandingController.primary;
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(title: Text(_peerName.isEmpty ? l10n.messages : _peerName)),
      body: Column(
        children: [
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
                            itemCount: messages.length,
                            itemBuilder: (context, i) {
                              final m = messages[i] as Map<String, dynamic>;
                              final mine = m['senderId'] == _myId;
                              return _Bubble(
                                text: m['body'] as String? ?? '',
                                mine: mine,
                                primary: primary,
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

class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.text,
    required this.mine,
    required this.primary,
  });

  final String text;
  final bool mine;
  final Color primary;

  @override
  Widget build(BuildContext context) {
    final bg = mine
        ? primary.withValues(alpha: 0.88)
        : (context.isDark ? AppColors.darkCard : const Color(0xFFECEEF0));
    final fg = mine ? Colors.white : context.ink;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 6),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.78,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(14),
            topRight: const Radius.circular(14),
            bottomLeft: Radius.circular(mine ? 14 : 4),
            bottomRight: Radius.circular(mine ? 4 : 14),
          ),
        ),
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
    );
  }
}
