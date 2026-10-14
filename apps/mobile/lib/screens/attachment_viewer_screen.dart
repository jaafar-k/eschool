import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';
import '../api.dart';
import '../l10n/app_localizations.dart';
import '../theme.dart';

enum AttachmentMediaKind { image, video, other }

AttachmentMediaKind mediaKindFor(String? mime) {
  if (mime == null) return AttachmentMediaKind.other;
  if (mime.startsWith('image/')) return AttachmentMediaKind.image;
  if (mime.startsWith('video/')) return AttachmentMediaKind.video;
  return AttachmentMediaKind.other;
}

/// Full-screen image or video viewer. Video controller is created only here
/// (after the user opens this route) - never while browsing the list.
class AttachmentViewerScreen extends StatelessWidget {
  const AttachmentViewerScreen({
    super.key,
    required this.attachmentId,
    required this.filename,
    required this.mimeType,
  });

  final String attachmentId;
  final String filename;
  final String? mimeType;

  @override
  Widget build(BuildContext context) {
    final kind = mediaKindFor(mimeType);
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(
          filename,
          style: const TextStyle(fontSize: 14),
          overflow: TextOverflow.ellipsis,
        ),
      ),
      body: kind == AttachmentMediaKind.image
          ? _ImageViewer(attachmentId: attachmentId)
          : kind == AttachmentMediaKind.video
              ? _VideoViewer(attachmentId: attachmentId)
              : Center(
                  child: Text(
                    AppLocalizations.of(context)!.cannotPreviewFile,
                    style: const TextStyle(color: Colors.white70),
                  ),
                ),
    );
  }
}

class _ImageViewer extends StatelessWidget {
  const _ImageViewer({required this.attachmentId});

  final String attachmentId;

  @override
  Widget build(BuildContext context) {
    final url = api.attachmentDownloadUrl(attachmentId);
    return InteractiveViewer(
      minScale: 0.5,
      maxScale: 4,
      child: Center(
        child: Image.network(
          url,
          headers: api.mediaHeaders,
          fit: BoxFit.contain,
          loadingBuilder: (context, child, progress) {
            if (progress == null) return child;
            return const Center(
              child: CircularProgressIndicator(color: Colors.white),
            );
          },
          errorBuilder: (_, __, ___) => Center(
            child: Text(
              AppLocalizations.of(context)!.mediaLoadFailed,
              style: const TextStyle(color: AppColors.danger),
              textAlign: TextAlign.center,
            ),
          ),
        ),
      ),
    );
  }
}

class _VideoViewer extends StatefulWidget {
  const _VideoViewer({required this.attachmentId});

  final String attachmentId;

  @override
  State<_VideoViewer> createState() => _VideoViewerState();
}

class _VideoViewerState extends State<_VideoViewer> {
  VideoPlayerController? _controller;
  String? _error;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    final url = api.attachmentDownloadUrl(widget.attachmentId);
    final controller = VideoPlayerController.networkUrl(
      Uri.parse(url),
      httpHeaders: api.mediaHeaders,
    );
    _controller = controller;
    try {
      await controller.initialize();
      if (!mounted) return;
      setState(() => _ready = true);
      // Start paused - user taps play (load already happened on open).
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString());
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  void _toggle() {
    final c = _controller;
    if (c == null || !_ready) return;
    setState(() {
      if (c.value.isPlaying) {
        c.pause();
      } else {
        c.play();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpace.page),
          child: Text(
            l10n.mediaLoadFailed,
            style: const TextStyle(color: AppColors.danger),
            textAlign: TextAlign.center,
          ),
        ),
      );
    }
    final c = _controller;
    if (c == null || !_ready) {
      return const Center(
        child: CircularProgressIndicator(color: Colors.white),
      );
    }

    return Column(
      children: [
        Expanded(
          child: Center(
            child: AspectRatio(
              aspectRatio: c.value.aspectRatio == 0 ? 16 / 9 : c.value.aspectRatio,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  VideoPlayer(c),
                  Material(
                    color: Colors.transparent,
                    child: InkWell(
                      onTap: _toggle,
                      child: AnimatedOpacity(
                        opacity: c.value.isPlaying ? 0 : 1,
                        duration: const Duration(milliseconds: 200),
                        child: Container(
                          padding: const EdgeInsets.all(16),
                          decoration: const BoxDecoration(
                            color: Colors.black45,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.play_arrow_rounded,
                            size: 48,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        SafeArea(
          top: false,
          child: ValueListenableBuilder(
            valueListenable: c,
            builder: (context, value, _) {
              final pos = value.position;
              final dur = value.duration;
              final maxMs = dur.inMilliseconds.clamp(1, 1 << 31);
              return Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: Column(
                  children: [
                    VideoProgressIndicator(
                      c,
                      allowScrubbing: true,
                      colors: VideoProgressColors(
                        playedColor: Theme.of(context).colorScheme.primary,
                        bufferedColor: Colors.white24,
                        backgroundColor: Colors.white12,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        IconButton(
                          onPressed: _toggle,
                          icon: Icon(
                            value.isPlaying
                                ? Icons.pause_rounded
                                : Icons.play_arrow_rounded,
                            color: Colors.white,
                          ),
                        ),
                        Text(
                          '${_fmt(pos)} / ${_fmt(dur)}',
                          style: const TextStyle(
                            color: Colors.white70,
                            fontSize: 12,
                          ),
                        ),
                        const Spacer(),
                        Text(
                          '${((pos.inMilliseconds / maxMs) * 100).clamp(0, 100).toStringAsFixed(0)}%',
                          style: const TextStyle(
                            color: Colors.white54,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  String _fmt(Duration d) {
    final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    final h = d.inHours;
    if (h > 0) return '$h:$m:$s';
    return '$m:$s';
  }
}
