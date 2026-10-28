import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';

/// Flat comment list for lesson / chapter / assignment.
class CommentsPanel extends StatefulWidget {
  const CommentsPanel({
    super.key,
    required this.targetType,
    required this.targetId,
    this.canComment = true,
    this.currentUserId,
  });

  final String targetType;
  final String targetId;
  final bool canComment;
  final String? currentUserId;

  @override
  State<CommentsPanel> createState() => _CommentsPanelState();
}

class _CommentsPanelState extends State<CommentsPanel> {
  static const _pageSize = 50;

  List<Map<String, dynamic>> items = [];
  bool loading = true;
  bool loadingMore = false;
  bool hasMore = false;
  String? error;
  final _ctrl = TextEditingController();
  bool sending = false;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        loading = true;
        error = null;
        items = [];
        hasMore = false;
      });
    } else {
      if (loadingMore || !hasMore) return;
      setState(() => loadingMore = true);
    }

    try {
      final offset = reset ? 0 : items.length;
      final data = await api.get(
        '/comments?targetType=${widget.targetType}&targetId=${widget.targetId}&limit=$_pageSize&offset=$offset',
      ) as Map<String, dynamic>;
      final page =
          (data['comments'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
      if (!mounted) return;
      setState(() {
        items = reset ? page : [...items, ...page];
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

  Future<void> _send() async {
    final body = _ctrl.text.trim();
    if (body.isEmpty) return;
    setState(() => sending = true);
    try {
      await api.post('/comments', {
        'targetType': widget.targetType,
        'targetId': widget.targetId,
        'body': body,
      });
      _ctrl.clear();
      await _load(reset: true);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  Future<void> _delete(String id) async {
    await api.delete('/comments/$id');
    await _load(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.section,
            AppSpace.page,
            0,
          ),
          child: SectionHeader(l10n.comments, count: items.length),
        ),
        if (loading)
          const Padding(
            padding: EdgeInsets.all(AppSpace.page),
            child: Center(child: CircularProgressIndicator()),
          )
        else if (error != null)
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Text(error!, style: const TextStyle(color: AppColors.danger)),
          )
        else if (items.isEmpty)
          EmptyHint(l10n.noComments)
        else ...[
          ...items.map((c) {
            final author = c['author'] as Map<String, dynamic>?;
            final name = author != null
                ? '${author['firstName']} ${author['lastName']}'
                : '';
            final mine = widget.currentUserId != null &&
                author?['id'] == widget.currentUserId;
            return DenseListRow(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          name,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: context.mutedInk,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          c['body'] as String? ?? '',
                          style: const TextStyle(fontSize: 13.5, height: 1.35),
                        ),
                      ],
                    ),
                  ),
                  if (mine)
                    IconButton(
                      icon: const Icon(Icons.delete_outline, size: 18),
                      color: AppColors.danger,
                      onPressed: () => _delete(c['id'] as String),
                    ),
                ],
              ),
            );
          }),
          if (hasMore)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
              child: TextButton(
                onPressed: loadingMore ? null : () => _load(reset: false),
                child: loadingMore
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(l10n.loadMore),
              ),
            ),
        ],
        if (widget.canComment)
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    decoration: InputDecoration(
                      hintText: l10n.commentHint,
                      isDense: true,
                      border: const OutlineInputBorder(),
                    ),
                    minLines: 1,
                    maxLines: 3,
                  ),
                ),
                const SizedBox(width: AppSpace.sm),
                IconButton.filled(
                  onPressed: sending ? null : _send,
                  style: IconButton.styleFrom(
                    foregroundColor: Theme.of(context).colorScheme.onPrimary,
                  ),
                  icon: sending
                      ? SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Theme.of(context).colorScheme.onPrimary,
                          ),
                        )
                      : const Icon(Icons.send_rounded, size: 20),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
