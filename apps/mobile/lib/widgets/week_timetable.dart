import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../theme.dart';
import 'glass.dart';

const kSlotMinutes = 30;
const kDefaultStartHour = 7;
const kDefaultEndHour = 19;
const kRowPx = 24.0;
const kDayRowPx = 28.0;
const kMinBlockPx = 16.0;
const kTimeGutter = 44.0;
const kDayColMin = 76.0;

DateTime mondayOf(DateTime d) {
  final day = DateTime(d.year, d.month, d.day);
  return day.subtract(Duration(days: (day.weekday + 6) % 7));
}

DateTime addDays(DateTime d, int n) =>
    DateTime(d.year, d.month, d.day).add(Duration(days: n));

String ymd(DateTime d) {
  final y = d.year.toString().padLeft(4, '0');
  final m = d.month.toString().padLeft(2, '0');
  final day = d.day.toString().padLeft(2, '0');
  return '$y-$m-$day';
}

/// Minutes since local midnight of [day], clamped to [0, 1440].
int minutesInDay(DateTime date, DateTime day) {
  final start = DateTime(day.year, day.month, day.day);
  final mins = date.toLocal().difference(start).inMinutes;
  return mins.clamp(0, 24 * 60);
}

String formatHm(int minutes) {
  final h = (minutes ~/ 60).toString().padLeft(2, '0');
  final m = (minutes % 60).toString().padLeft(2, '0');
  return '$h:$m';
}

(int, int) timeWindowFor(
  List<Map<String, dynamic>> sessions,
  List<DateTime> days,
) {
  var lo = kDefaultStartHour * 60;
  var hi = kDefaultEndHour * 60;
  for (final day in days) {
    final key = ymd(day);
    for (final s in sessions) {
      final sk = ymd(DateTime.parse(s['startsAt'] as String).toLocal());
      if (sk != key) continue;
      final a = minutesInDay(DateTime.parse(s['startsAt'] as String), day);
      final b = minutesInDay(DateTime.parse(s['endsAt'] as String), day);
      final floorH = (a ~/ 60) * 60;
      if (floorH < lo) lo = floorH;
      final ceil =
          ((b > a + kSlotMinutes ? b : a + kSlotMinutes) / 60).ceil() * 60;
      if (ceil > hi) hi = ceil;
    }
  }
  return (lo, hi > 24 * 60 ? 24 * 60 : hi);
}

class PositionedSession {
  PositionedSession({
    required this.session,
    required this.lane,
    required this.lanes,
  });

  final Map<String, dynamic> session;
  final int lane;
  final int lanes;
}

/// Side-by-side lanes for overlapping intervals (per overlap cluster).
List<PositionedSession> layoutOverlaps(
  List<Map<String, dynamic>> items,
  DateTime day,
) {
  final sorted = [...items]..sort((a, b) {
      final as_ = minutesInDay(DateTime.parse(a['startsAt'] as String), day);
      final ae = minutesInDay(DateTime.parse(a['endsAt'] as String), day);
      final bs = minutesInDay(DateTime.parse(b['startsAt'] as String), day);
      final be = minutesInDay(DateTime.parse(b['endsAt'] as String), day);
      final c = as_.compareTo(bs);
      return c != 0 ? c : be.compareTo(ae);
    });

  final out = <PositionedSession>[];
  var cluster = <({Map<String, dynamic> item, int lane})>[];
  var laneEnds = <int>[];
  var clusterEnd = -1 << 30;

  void flush() {
    final lanes = laneEnds.length;
    for (final c in cluster) {
      out.add(PositionedSession(
        session: c.item,
        lane: c.lane,
        lanes: lanes == 0 ? 1 : lanes,
      ));
    }
    cluster = [];
    laneEnds = [];
  }

  for (final item in sorted) {
    final s = minutesInDay(DateTime.parse(item['startsAt'] as String), day);
    final e = minutesInDay(DateTime.parse(item['endsAt'] as String), day);
    final end = e <= s ? s + 1 : e;
    if (s >= clusterEnd) flush();
    var lane = laneEnds.indexWhere((endMin) => endMin <= s);
    if (lane == -1) {
      lane = laneEnds.length;
      laneEnds.add(end);
    } else {
      laneEnds[lane] = end;
    }
    cluster.add((item: item, lane: lane));
    clusterEnd = clusterEnd > end ? clusterEnd : end;
  }
  flush();
  return out;
}

String classLabelOf(Map<String, dynamic> s) {
  final cls = s['class'] as Map<String, dynamic>?;
  if (cls == null) return '';
  final group = cls['group'] as Map<String, dynamic>?;
  final groupName = group?['name'] as String? ?? '';
  final name = cls['name'] as String? ?? '';
  if (groupName.isNotEmpty && name.isNotEmpty) return '$groupName · $name';
  return name;
}

/// Single-day hour grid (default mobile timetable).
class DayTimetable extends StatelessWidget {
  const DayTimetable({
    super.key,
    required this.day,
    required this.sessions,
    this.holidays = const [],
    this.showClassOnBlock = false,
    this.onSessionTap,
  });

  final DateTime day;
  final List<Map<String, dynamic>> sessions;
  final List<Map<String, dynamic>> holidays;
  final bool showClassOnBlock;
  final void Function(Map<String, dynamic> session)? onSessionTap;

  @override
  Widget build(BuildContext context) {
    final dayStart = DateTime(day.year, day.month, day.day);
    final daySessions = sessions.where((s) {
      return ymd(DateTime.parse(s['startsAt'] as String).toLocal()) ==
          ymd(dayStart);
    }).toList();
    final dayHolidays = holidays.where((h) {
      return (h['date'] as String).substring(0, 10) == ymd(dayStart);
    }).toList();

    final (startMin, endMin) = timeWindowFor(daySessions, [dayStart]);
    final rows = (endMin - startMin) ~/ kSlotMinutes;
    final slotStarts =
        List.generate(rows, (i) => startMin + i * kSlotMinutes);
    final gridHeight = rows * kDayRowPx;
    final line = context.lineColor;
    final muted = context.mutedInk;
    final ink = context.ink;
    final primary = Theme.of(context).colorScheme.primary;
    final isDark = context.isDark;
    final isToday = ymd(dayStart) == ymd(DateTime.now());
    final isHoliday = dayHolidays.isNotEmpty;
    final positioned = layoutOverlaps(daySessions, dayStart);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (isHoliday)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpace.page,
              vertical: 8,
            ),
            color: AppColors.sun.withValues(alpha: isDark ? 0.18 : 0.12),
            child: Row(
              children: [
                Icon(Icons.park_outlined, size: 16, color: AppColors.sun),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    dayHolidays.map((h) => h['name'] as String? ?? '').join(' · '),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.sun,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Expanded(
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: floatingListPadding(
              context,
              glassNav: true,
              hasSearchFab: false,
            ),
            child: SizedBox(
              height: gridHeight,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: kTimeGutter,
                    height: gridHeight,
                    child: Column(
                      children: slotStarts.map((m) {
                        return SizedBox(
                          height: kDayRowPx,
                          child: Align(
                            alignment: Alignment.topCenter,
                            child: Transform.translate(
                              offset: const Offset(0, -6),
                              child: Text(
                                m % 60 == 0 ? formatHm(m) : '',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontFeatures: const [
                                    FontFeature.tabularFigures(),
                                  ],
                                  color: muted,
                                ),
                              ),
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  Expanded(
                    child: LayoutBuilder(
                      builder: (context, colConstraints) {
                        final colW = colConstraints.maxWidth;
                        return Stack(
                          children: [
                            Column(
                              children: slotStarts.map((m) {
                                final hourLine = m % 60 == 0;
                                return Container(
                                  height: kDayRowPx,
                                  decoration: BoxDecoration(
                                    color: isHoliday
                                        ? AppColors.sun.withValues(
                                            alpha: isDark ? 0.06 : 0.04,
                                          )
                                        : isToday
                                            ? primary.withValues(
                                                alpha: isDark ? 0.05 : 0.03,
                                              )
                                            : null,
                                    border: Border(
                                      top: BorderSide(
                                        color: line.withValues(
                                          alpha: hourLine ? 0.9 : 0.35,
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              }).toList(),
                            ),
                            ...positioned.map((p) {
                              final s = p.session;
                              final a = minutesInDay(
                                DateTime.parse(s['startsAt'] as String),
                                dayStart,
                              );
                              final b = minutesInDay(
                                DateTime.parse(s['endsAt'] as String),
                                dayStart,
                              );
                              final isBreak = s['kind'] == 'BREAK';
                              final subject = s['subject'] as String? ?? '';
                              final courseName =
                                  s['course']?['name'] as String? ?? '';
                              final color = isBreak
                                  ? muted
                                  : AppColors.forSubject(
                                      subject.isNotEmpty
                                          ? subject
                                          : courseName,
                                    );
                              final top =
                                  ((a - startMin) / kSlotMinutes) * kDayRowPx;
                              final height =
                                  (((b - a) / kSlotMinutes) * kDayRowPx - 2)
                                      .clamp(kMinBlockPx, double.infinity);
                              final laneW = (colW - 8) / p.lanes;
                              final left = 4 + p.lane * laneW;
                              final classLabel = classLabelOf(s);
                              final room = s['room'] as String? ?? '';
                              final meta = [
                                if (showClassOnBlock && classLabel.isNotEmpty)
                                  classLabel,
                                if (!showClassOnBlock &&
                                    courseName.isNotEmpty)
                                  courseName,
                                if (!isBreak && room.isNotEmpty) room,
                              ].join(' · ');

                              return Positioned(
                                top: top,
                                left: left,
                                width: laneW - 2,
                                height: height,
                                child: Material(
                                  color: color.withValues(
                                    alpha: isDark ? 0.35 : 0.18,
                                  ),
                                  borderRadius: BorderRadius.circular(8),
                                  child: InkWell(
                                    onTap: onSessionTap == null
                                        ? null
                                        : () => onSessionTap!(s),
                                    borderRadius: BorderRadius.circular(8),
                                    child: Container(
                                      padding: const EdgeInsets.fromLTRB(
                                        8,
                                        4,
                                        6,
                                        4,
                                      ),
                                      decoration: BoxDecoration(
                                        borderRadius: BorderRadius.circular(8),
                                        border: Border(
                                          left: BorderSide(
                                            color: color,
                                            width: 3,
                                          ),
                                        ),
                                      ),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            s['title'] as String? ?? '',
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w700,
                                              height: 1.1,
                                              color: ink,
                                            ),
                                          ),
                                          const SizedBox(height: 1),
                                          Text(
                                            '${formatHm(a)}–${formatHm(b)}'
                                            '${meta.isNotEmpty ? ' · $meta' : ''}',
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 11,
                                              height: 1.1,
                                              color: muted,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            }),
                          ],
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Week grid (optional mobile timetable view).
class WeekTimetable extends StatelessWidget {
  const WeekTimetable({
    super.key,
    required this.weekStart,
    required this.sessions,
    this.holidays = const [],
    this.showClassOnBlock = false,
    this.onSessionTap,
  });

  final DateTime weekStart;
  final List<Map<String, dynamic>> sessions;
  final List<Map<String, dynamic>> holidays;
  final bool showClassOnBlock;
  final void Function(Map<String, dynamic> session)? onSessionTap;

  List<DateTime> get _days =>
      List.generate(7, (i) => addDays(weekStart, i));

  Map<String, List<Map<String, dynamic>>> get _byDay {
    final map = <String, List<Map<String, dynamic>>>{};
    for (final s in sessions) {
      final key = ymd(DateTime.parse(s['startsAt'] as String).toLocal());
      (map[key] ??= []).add(s);
    }
    return map;
  }

  Map<String, List<Map<String, dynamic>>> get _holidaysByDay {
    final map = <String, List<Map<String, dynamic>>>{};
    for (final h in holidays) {
      final key = (h['date'] as String).substring(0, 10);
      (map[key] ??= []).add(h);
    }
    return map;
  }

  @override
  Widget build(BuildContext context) {
    final byDay = _byDay;
    final holidaysByDay = _holidaysByDay;
    final (startMin, endMin) = timeWindowFor(sessions, _days);
    final rows = (endMin - startMin) ~/ kSlotMinutes;
    final slotStarts =
        List.generate(rows, (i) => startMin + i * kSlotMinutes);
    final todayKey = ymd(DateTime.now());
    final gridHeight = rows * kRowPx;
    final locale = Localizations.localeOf(context).toString();
    final line = context.lineColor;
    final muted = context.mutedInk;
    final ink = context.ink;
    final primary = Theme.of(context).colorScheme.primary;
    final isDark = context.isDark;

    return LayoutBuilder(
      builder: (context, constraints) {
        final available = constraints.maxWidth - kTimeGutter;
        final dayW =
            available / 7 < kDayColMin ? kDayColMin : available / 7;
        final totalW = kTimeGutter + dayW * 7;

        Widget dayHead(DateTime day) {
          final key = ymd(day);
          final isToday = key == todayKey;
          final dayHolidays = holidaysByDay[key] ?? const [];
          return SizedBox(
            width: dayW,
            child: Container(
              padding: const EdgeInsets.fromLTRB(4, 8, 4, 6),
              decoration: BoxDecoration(
                color: dayHolidays.isNotEmpty
                    ? AppColors.sun.withValues(alpha: isDark ? 0.18 : 0.12)
                    : isToday
                        ? primary.withValues(alpha: isDark ? 0.14 : 0.08)
                        : null,
                border: Border(
                  bottom: BorderSide(color: line),
                  right: BorderSide(color: line.withValues(alpha: 0.6)),
                ),
              ),
              child: Column(
                children: [
                  Text(
                    DateFormat.E(locale).format(day),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: isToday ? brandFg(primary) : muted,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    DateFormat.MMMd(locale).format(day),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight:
                          isToday ? FontWeight.w700 : FontWeight.w500,
                      color: isToday ? brandFg(primary) : ink,
                    ),
                  ),
                  if (dayHolidays.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    ...dayHolidays.take(1).map(
                          (h) => Text(
                            h['name'] as String? ?? '',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.sun,
                            ),
                          ),
                        ),
                  ],
                ],
              ),
            ),
          );
        }

        Widget dayColumn(DateTime day) {
          final key = ymd(day);
          final isToday = key == todayKey;
          final isHoliday = holidaysByDay.containsKey(key);
          final positioned = layoutOverlaps(byDay[key] ?? const [], day);

          return SizedBox(
            width: dayW,
            height: gridHeight,
            child: Stack(
              children: [
                Column(
                  children: slotStarts.map((m) {
                    final hourLine = m % 60 == 0;
                    return Container(
                      height: kRowPx,
                      decoration: BoxDecoration(
                        color: isHoliday
                            ? AppColors.sun.withValues(
                                alpha: isDark ? 0.06 : 0.04,
                              )
                            : isToday
                                ? primary.withValues(
                                    alpha: isDark ? 0.05 : 0.03,
                                  )
                                : null,
                        border: Border(
                          top: BorderSide(
                            color: line.withValues(
                              alpha: hourLine ? 0.9 : 0.35,
                            ),
                          ),
                          right: BorderSide(
                            color: line.withValues(alpha: 0.6),
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
                ...positioned.map((p) {
                  final s = p.session;
                  final a = minutesInDay(
                    DateTime.parse(s['startsAt'] as String),
                    day,
                  );
                  final b = minutesInDay(
                    DateTime.parse(s['endsAt'] as String),
                    day,
                  );
                  final isBreak = s['kind'] == 'BREAK';
                  final subject = s['subject'] as String? ?? '';
                  final courseName = s['course']?['name'] as String? ?? '';
                  final color = isBreak
                      ? muted
                      : AppColors.forSubject(
                          subject.isNotEmpty ? subject : courseName,
                        );
                  final top = ((a - startMin) / kSlotMinutes) * kRowPx;
                  final height =
                      (((b - a) / kSlotMinutes) * kRowPx - 2)
                          .clamp(kMinBlockPx, double.infinity);
                  final laneW = (dayW - 4) / p.lanes;
                  final left = 2 + p.lane * laneW;
                  // Use rendered height so short week cells don't overflow text.
                  final showMeta = height >= 40;
                  final classLabel = classLabelOf(s);
                  final room = s['room'] as String? ?? '';
                  final meta = [
                    if (showClassOnBlock && classLabel.isNotEmpty) classLabel,
                    if (!isBreak && room.isNotEmpty) room,
                  ].join(' · ');

                  return Positioned(
                    top: top,
                    left: left,
                    width: laneW - 2,
                    height: height,
                    child: Material(
                      color:
                          color.withValues(alpha: isDark ? 0.35 : 0.18),
                      borderRadius: BorderRadius.circular(6),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: onSessionTap == null
                            ? null
                            : () => onSessionTap!(s),
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            border: Border(
                              left: BorderSide(color: color, width: 3),
                            ),
                          ),
                          child: Padding(
                            padding: EdgeInsets.fromLTRB(
                              4,
                              height < 22 ? 1 : 2,
                              3,
                              1,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  s['title'] as String? ?? '',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: height < 22 ? 9.5 : 10.5,
                                    fontWeight: FontWeight.w700,
                                    height: 1.05,
                                    color: ink,
                                  ),
                                ),
                                if (showMeta) ...[
                                  const SizedBox(height: 1),
                                  Text(
                                    '${formatHm(a)}–${formatHm(b)}'
                                    '${meta.isNotEmpty ? ' · $meta' : ''}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 9,
                                      height: 1.05,
                                      color: muted,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                }),
              ],
            ),
          );
        }

        return SingleChildScrollView(
          scrollDirection: Axis.vertical,
          physics: const AlwaysScrollableScrollPhysics(),
          padding: floatingListPadding(
            context,
            glassNav: true,
            hasSearchFab: false,
          ),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: totalW,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: kTimeGutter,
                        child: Container(
                          padding: const EdgeInsets.only(bottom: 6),
                          decoration: BoxDecoration(
                            border: Border(bottom: BorderSide(color: line)),
                          ),
                          child: const SizedBox(height: 36),
                        ),
                      ),
                      ..._days.map(dayHead),
                    ],
                  ),
                ),
                SizedBox(
                  width: totalW,
                  height: gridHeight,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: kTimeGutter,
                        height: gridHeight,
                        child: Column(
                          children: slotStarts.map((m) {
                            return SizedBox(
                              height: kRowPx,
                              child: Align(
                                alignment: Alignment.topCenter,
                                child: Transform.translate(
                                  offset: const Offset(0, -6),
                                  child: Text(
                                    m % 60 == 0 ? formatHm(m) : '',
                                    style: TextStyle(
                                      fontSize: 10,
                                      fontFeatures: const [
                                        FontFeature.tabularFigures(),
                                      ],
                                      color: muted,
                                    ),
                                  ),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ),
                      ..._days.map(dayColumn),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],
            ),
          ),
        );
      },
    );
  }
}
