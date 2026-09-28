import 'package:flutter/material.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';
import '../widgets/attachments_panel.dart';
import '../widgets/comments_panel.dart';

class LessonDetailScreen extends StatefulWidget {
  const LessonDetailScreen({
    super.key,
    required this.lesson,
    required this.role,
    this.userId,
    this.canEdit = false,
    this.onChanged,
  });

  final Map<String, dynamic> lesson;
  final String role;
  final String? userId;
  final bool canEdit;
  final VoidCallback? onChanged;

  @override
  State<LessonDetailScreen> createState() => _LessonDetailScreenState();
}

class _LessonDetailScreenState extends State<LessonDetailScreen> {
  late Map<String, dynamic> lesson;

  @override
  void initState() {
    super.initState();
    lesson = Map<String, dynamic>.from(widget.lesson);
  }

  Future<void> _edit() async {
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl =
        TextEditingController(text: lesson['title'] as String? ?? '');
    final descCtrl =
        TextEditingController(text: lesson['description'] as String? ?? '');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.editLesson),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: InputDecoration(labelText: l10n.title),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: descCtrl,
              decoration: InputDecoration(labelText: l10n.descriptionLabel),
              maxLines: 3,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    if (ok != true) return;
    final updated = await api.patch('/courses/lessons/${lesson['id']}', {
      'title': titleCtrl.text.trim(),
      'description': descCtrl.text.trim(),
    }) as Map<String, dynamic>;
    setState(() => lesson = {...lesson, ...updated});
    widget.onChanged?.call();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final canUpload = widget.canEdit;
    final isStudentLike =
        widget.role == 'STUDENT' || widget.role == 'PARENT';

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: Text(lesson['title'] as String? ?? l10n.lesson),
        actions: [
          if (widget.canEdit)
            IconButton(
              icon: const Icon(Icons.edit_outlined),
              onPressed: _edit,
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: AppSpace.lg),
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Text(
              (lesson['description'] as String?)?.isNotEmpty == true
                  ? lesson['description'] as String
                  : l10n.noDescription,
              style: TextStyle(
                fontSize: 13.5,
                height: 1.4,
                color: (lesson['description'] as String?)?.isNotEmpty == true
                    ? context.ink
                    : context.mutedInk,
              ),
            ),
          ),
          const Divider(height: 1),
          AttachmentsPanel(
            targetType: 'LESSON',
            targetId: lesson['id'] as String,
            canUpload: canUpload,
            canDelete: canUpload,
          ),
          CommentsPanel(
            targetType: 'LESSON',
            targetId: lesson['id'] as String,
            canComment: isStudentLike || widget.canEdit || widget.role == 'ADMIN',
            currentUserId: widget.userId,
          ),
        ],
      ),
    );
  }
}

class ChapterEditHelper {
  static Future<void> editChapter(
    BuildContext context,
    Map<String, dynamic> chapter,
    VoidCallback? onChanged,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl =
        TextEditingController(text: chapter['title'] as String? ?? '');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.editChapter),
        content: TextField(
          controller: titleCtrl,
          decoration: InputDecoration(labelText: l10n.title),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await api.patch('/courses/chapters/${chapter['id']}', {
      'title': titleCtrl.text.trim(),
    });
    onChanged?.call();
  }
}
