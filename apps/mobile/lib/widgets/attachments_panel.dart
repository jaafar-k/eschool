import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../screens/attachment_viewer_screen.dart';
import '../theme.dart';

/// List + optional upload/download/delete for polymorphic attachments.
class AttachmentsPanel extends StatefulWidget {
  const AttachmentsPanel({
    super.key,
    required this.targetType,
    this.targetId,
    this.assignmentId,
    this.studentId,
    this.canUpload = false,
    this.canDelete = false,
    this.onUploaded,
    this.compact = false,
    this.initialItems,
    this.hideWhenEmpty = false,
    this.showTopDivider = false,
  });

  final String targetType;
  final String? targetId;
  final String? assignmentId;
  final String? studentId;
  final bool canUpload;
  final bool canDelete;
  final VoidCallback? onUploaded;
  /// Nested under a step - smaller chrome, no section title.
  final bool compact;
  /// Prefer server list when null; use when parent already loaded attachments.
  final List<Map<String, dynamic>>? initialItems;
  /// Hide the whole panel when there are no items (e.g. student read-only view).
  final bool hideWhenEmpty;
  /// Render a top divider only while the panel is visible.
  final bool showTopDivider;

  @override
  State<AttachmentsPanel> createState() => _AttachmentsPanelState();
}

class _AttachmentsPanelState extends State<AttachmentsPanel> {
  List<Map<String, dynamic>> items = [];
  bool loading = true;
  String? error;
  bool uploading = false;

  @override
  void initState() {
    super.initState();
    if (widget.initialItems != null) {
      items = List<Map<String, dynamic>>.from(widget.initialItems!);
      loading = false;
    } else {
      _load();
    }
  }

  @override
  void didUpdateWidget(covariant AttachmentsPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.targetId != widget.targetId ||
        oldWidget.assignmentId != widget.assignmentId) {
      _load();
    } else if (widget.initialItems != null &&
        widget.initialItems != oldWidget.initialItems) {
      items = List<Map<String, dynamic>>.from(widget.initialItems!);
    }
  }

  Future<void> _load() async {
    final id = widget.targetId;
    if (id == null || id.isEmpty) {
      setState(() {
        items = [];
        loading = false;
      });
      return;
    }
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final list = await api.get(
        '/attachments?targetType=${widget.targetType}&targetId=$id',
      ) as List<dynamic>;
      items = list.cast<Map<String, dynamic>>();
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _pickAndUpload() async {
    final result = await FilePicker.platform.pickFiles();
    if (result == null || result.files.isEmpty) return;
    final f = result.files.first;
    if (f.path == null) return;
    setState(() => uploading = true);
    try {
      final fields = <String, String>{'targetType': widget.targetType};
      if (widget.targetId != null) fields['targetId'] = widget.targetId!;
      if (widget.assignmentId != null) {
        fields['assignmentId'] = widget.assignmentId!;
      }
      if (widget.studentId != null) fields['studentId'] = widget.studentId!;
      final created = await api.uploadFile(
        '/attachments',
        f.path!,
        f.name,
        fields: fields,
      ) as Map<String, dynamic>;
      widget.onUploaded?.call();
      if (widget.targetType == 'SUBMISSION' && widget.targetId == null) {
        items = [...items, created];
        setState(() {});
      } else {
        await _load();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => uploading = false);
    }
  }

  Future<void> _open(Map<String, dynamic> att) async {
    final mime = att['mimeType'] as String?;
    final kind = mediaKindFor(mime);
    if (kind == AttachmentMediaKind.image ||
        kind == AttachmentMediaKind.video) {
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => AttachmentViewerScreen(
            attachmentId: att['id'] as String,
            filename: att['filename'] as String? ?? 'file',
            mimeType: mime,
          ),
        ),
      );
      return;
    }
    await _download(att);
  }

  Future<void> _download(Map<String, dynamic> att) async {
    try {
      final bytes =
          await api.downloadBytes('/attachments/${att['id']}/download');
      final dir = await getTemporaryDirectory();
      final file = File(p.join(dir.path, att['filename'] as String));
      await file.writeAsBytes(bytes);
      if (!mounted) return;
      final l10n = AppLocalizations.of(context)!;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.fileSaved(file.path))),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _delete(String id) async {
    await api.delete('/attachments/$id');
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (widget.hideWhenEmpty &&
        !loading &&
        error == null &&
        items.isEmpty) {
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.showTopDivider) const Divider(height: 1),
        if (!widget.compact)
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.md,
              AppSpace.page,
              0,
            ),
            child: Row(
              children: [
                Expanded(child: SectionHeader(l10n.attachments)),
                if (widget.canUpload)
                  TextButton.icon(
                    onPressed: uploading ? null : _pickAndUpload,
                    icon: uploading
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.attach_file, size: 18),
                    label: Text(l10n.uploadAttachment),
                  ),
              ],
            ),
          )
        else if (widget.canUpload)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              onPressed: uploading ? null : _pickAndUpload,
              icon: uploading
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.attach_file, size: 16),
              label: Text(l10n.uploadAttachment),
            ),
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
        else if (items.isEmpty && !widget.compact)
          EmptyHint(l10n.noAttachments)
        else
          ...items.map((att) {
            final mime = att['mimeType'] as String?;
            final kind = mediaKindFor(mime);
            return DenseListRow(
              onTap: () => _open(att),
              child: Row(
                children: [
                  Icon(
                    _fileIcon(mime),
                    size: 20,
                    color: context.mutedInk,
                  ),
                  const SizedBox(width: AppSpace.md),
                  Expanded(
                    child: Text(
                      att['filename'] as String? ?? 'file',
                      style: const TextStyle(
                        fontWeight: FontWeight.w500,
                        fontSize: 13.5,
                      ),
                    ),
                  ),
                  if (kind == AttachmentMediaKind.image ||
                      kind == AttachmentMediaKind.video)
                    Icon(
                      Icons.open_in_full_rounded,
                      size: 16,
                      color: context.mutedInk,
                    ),
                  if (widget.canDelete)
                    IconButton(
                      icon: const Icon(Icons.delete_outline, size: 20),
                      color: AppColors.danger,
                      onPressed: () => _delete(att['id'] as String),
                    ),
                ],
              ),
            );
          }),
      ],
    );
  }

  IconData _fileIcon(String? mime) {
    if (mime == null) return Icons.insert_drive_file_outlined;
    if (mime.startsWith('video/')) return Icons.videocam_outlined;
    if (mime.startsWith('image/')) return Icons.image_outlined;
    if (mime.contains('pdf')) return Icons.picture_as_pdf_outlined;
    return Icons.insert_drive_file_outlined;
  }
}
