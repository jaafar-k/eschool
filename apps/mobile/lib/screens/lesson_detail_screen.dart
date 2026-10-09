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
          autofocus: true,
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

  /// Sibling section courses from GET /courses/:id (`siblingCourses`).
  static List<Map<String, dynamic>> normalizeSiblingCourses(
    List<dynamic>? raw, {
    required String currentCourseId,
    String? currentLabel,
  }) {
    final list = (raw ?? const [])
        .cast<Map<String, dynamic>>()
        .where((s) => (s['id'] as String?) != null)
        .toList();
    if (list.isEmpty) {
      return [
        {
          'id': currentCourseId,
          'label': currentLabel ?? '',
        },
      ];
    }
    return list;
  }

  static Widget _sectionPicker({
    required BuildContext context,
    required AppLocalizations l10n,
    required List<Map<String, dynamic>> siblings,
    required Set<String> selected,
    required void Function(void Function()) setLocal,
  }) {
    if (siblings.length <= 1) return const SizedBox.shrink();
    final available = siblings
        .where((s) => !selected.contains(s['id'] as String))
        .toList();
    final byId = {for (final s in siblings) s['id'] as String: s};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 12),
        Text(
          l10n.sectionsLabel,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: Theme.of(context).hintColor,
          ),
        ),
        const SizedBox(height: 6),
        // Combobox-style field: pills for selected sections + add dropdown.
        InputDecorator(
          decoration: InputDecoration(
            isDense: true,
            contentPadding: const EdgeInsets.fromLTRB(10, 8, 4, 8),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
            ),
          ),
          child: Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              for (final id in selected)
                InputChip(
                  label: Text(
                    (byId[id]?['label'] as String?)?.isNotEmpty == true
                        ? byId[id]!['label'] as String
                        : id,
                    style: const TextStyle(fontSize: 12),
                  ),
                  onDeleted: selected.length <= 1
                      ? null
                      : () => setLocal(() => selected.remove(id)),
                  materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  visualDensity: VisualDensity.compact,
                ),
              if (available.isNotEmpty)
                PopupMenuButton<String>(
                  tooltip: l10n.addSection,
                  padding: EdgeInsets.zero,
                  onSelected: (id) => setLocal(() => selected.add(id)),
                  itemBuilder: (ctx) => [
                    for (final s in available)
                      PopupMenuItem(
                        value: s['id'] as String,
                        child: Text(s['label'] as String? ?? ''),
                      ),
                  ],
                  child: Chip(
                    avatar: const Icon(Icons.add_rounded, size: 16),
                    label: Text(
                      l10n.addSection,
                      style: const TextStyle(fontSize: 12),
                    ),
                    visualDensity: VisualDensity.compact,
                    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  static Future<void> addChapter(
    BuildContext context,
    String courseId,
    VoidCallback? onChanged, {
    List<Map<String, dynamic>> siblingCourses = const [],
  }) async {
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl = TextEditingController();
    final siblings = normalizeSiblingCourses(
      siblingCourses,
      currentCourseId: courseId,
    );
    final selected = siblings.map((s) => s['id'] as String).toSet();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(l10n.addChapter),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: InputDecoration(labelText: l10n.chapterTitleHint),
                  autofocus: true,
                ),
                _sectionPicker(
                  context: ctx,
                  l10n: l10n,
                  siblings: siblings,
                  selected: selected,
                  setLocal: setLocal,
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel),
            ),
            FilledButton(
              onPressed: selected.isEmpty
                  ? null
                  : () => Navigator.pop(ctx, true),
              child: Text(l10n.save),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final title = titleCtrl.text.trim();
    if (title.isEmpty) return;
    final result = await api.post('/courses/$courseId/chapters', {
      'title': title,
      'sectionCourseIds': selected.toList(),
    }) as Map<String, dynamic>;
    if (context.mounted) {
      final n = result['appliedToCourseCount'] as int? ?? selected.length;
      if (n > 1) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.addedToSections(n))),
        );
      }
    }
    onChanged?.call();
  }

  static Future<void> addLesson(
    BuildContext context,
    String chapterId,
    VoidCallback? onChanged, {
    List<Map<String, dynamic>> siblingCourses = const [],
    String? currentCourseId,
  }) async {
    final l10n = AppLocalizations.of(context)!;
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final siblings = normalizeSiblingCourses(
      siblingCourses,
      currentCourseId: currentCourseId ?? '',
    );
    final selected = siblings.map((s) => s['id'] as String).toSet();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(l10n.addLesson),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: InputDecoration(labelText: l10n.lessonTitleHint),
                  autofocus: true,
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: descCtrl,
                  decoration: InputDecoration(labelText: l10n.descriptionLabel),
                  maxLines: 3,
                ),
                _sectionPicker(
                  context: ctx,
                  l10n: l10n,
                  siblings: siblings,
                  selected: selected,
                  setLocal: setLocal,
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel),
            ),
            FilledButton(
              onPressed: selected.isEmpty
                  ? null
                  : () => Navigator.pop(ctx, true),
              child: Text(l10n.save),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final title = titleCtrl.text.trim();
    if (title.isEmpty) return;
    final result = await api.post('/courses/chapters/$chapterId/lessons', {
      'title': title,
      'description': descCtrl.text.trim(),
      'sectionCourseIds': selected.toList(),
    }) as Map<String, dynamic>;
    if (context.mounted) {
      final n = result['appliedToCourseCount'] as int? ?? selected.length;
      if (n > 1) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.addedToSections(n))),
        );
      }
    }
    onChanged?.call();
  }

}
