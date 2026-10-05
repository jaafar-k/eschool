// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appTitle => 'eSchool';

  @override
  String get loginSubtitle => 'تحديثات مدرسية بسيطة للعائلات والمعلمين';

  @override
  String get email => 'البريد الإلكتروني';

  @override
  String get password => 'كلمة المرور';

  @override
  String get signIn => 'تسجيل الدخول';

  @override
  String get pleaseWait => 'يرجى الانتظار…';

  @override
  String get signOut => 'تسجيل الخروج';

  @override
  String get settings => 'Settings';

  @override
  String get settingsPreferences => 'Preferences';

  @override
  String get language => 'اللغة';

  @override
  String get themeAppearance => 'Appearance';

  @override
  String get themeLight => 'Light';

  @override
  String get themeDark => 'Dark';

  @override
  String get themeSystem => 'System';

  @override
  String get fontSizeTitle => 'Text size';

  @override
  String get fontSizeSmall => 'Small';

  @override
  String get fontSizeMedium => 'Medium';

  @override
  String get fontSizeLarge => 'Large';

  @override
  String get fontSizeVeryLarge => 'Very large';

  @override
  String hiUser(String name) {
    return '$name';
  }

  @override
  String get studentSubtitle => 'إليك ما هو قادم';

  @override
  String get parentSubtitle => 'تابع مدرسة طفلك';

  @override
  String get tabDashboard => 'الرئيسية';

  @override
  String get tabHomework => 'الواجبات';

  @override
  String get tabCourses => 'المقررات';

  @override
  String get tabTimetable => 'الجدول';

  @override
  String get tabMessages => 'Messages';

  @override
  String get menu => 'Menu';

  @override
  String get uncategorizedGrades => 'Uncategorized';

  @override
  String get scheduleTitle => 'الجدول';

  @override
  String get coursesTitle => 'مقرراتك';

  @override
  String get coursesSubtitle =>
      'اضغط على مقرر لعرض الوحدات والواجبات غير المنجزة';

  @override
  String get teacherQuickActions => 'إجراءات سريعة';

  @override
  String get addHomework => 'إضافة واجب';

  @override
  String get addTest => 'إضافة اختبار';

  @override
  String get comingUp => 'القادم لفصولك';

  @override
  String get myClasses => 'فصولي';

  @override
  String studentsCount(int count) {
    return '$count طلاب';
  }

  @override
  String get students => 'الطلاب';

  @override
  String get progress => 'التقدم';

  @override
  String get grades => 'الدرجات';

  @override
  String get semester => 'Semester';

  @override
  String get done => 'تم';

  @override
  String get notDone => 'لم يتم';

  @override
  String get addGrade => 'إضافة درجة';

  @override
  String get subject => 'المادة';

  @override
  String get score => 'الدرجة';

  @override
  String get letter => 'التقدير';

  @override
  String get save => 'حفظ';

  @override
  String get title => 'العنوان';

  @override
  String get noStudents => 'لا يوجد طلاب';

  @override
  String get noAssignments => 'لا توجد واجبات بعد';

  @override
  String get noGrades => 'لا توجد درجات بعد';

  @override
  String get adminWebOnly => 'يستخدم المسؤولون لوحة الويب.';

  @override
  String get child => 'الطفل';

  @override
  String get nothingDue => 'لا شيء مستحق قريباً';

  @override
  String get week => 'الأسبوع';

  @override
  String get month => 'الشهر';

  @override
  String get today => 'اليوم';

  @override
  String get tomorrow => 'غداً';

  @override
  String get thisWeek => 'هذا الأسبوع';

  @override
  String get upcomingTests => 'الاختبارات القادمة';

  @override
  String get nothingToShow => 'لا يوجد شيء للعرض بعد';

  @override
  String get nothingDueTomorrow => 'لا شيء مستحق غداً';

  @override
  String get noOtherHomeworkThisWeek => 'لا واجبات أخرى هذا الأسبوع';

  @override
  String get noUpcomingTests => 'لا اختبارات قادمة';

  @override
  String dueLabel(String date) {
    return 'الاستحقاق $date';
  }

  @override
  String get dashboardTitle => 'لوحة التحكم';

  @override
  String get summaryHomework => 'واجبات قادمة';

  @override
  String get summaryUnfinished => 'غير منجزة';

  @override
  String get summaryTests => 'اختبارات قادمة';

  @override
  String get summaryClasses => 'فصولي';

  @override
  String get summaryCourses => 'المقررات';

  @override
  String get tomorrowHighlight => 'مستحق غداً';

  @override
  String get allHomework => 'كل الواجبات القادمة';

  @override
  String get filterStatus => 'الحالة';

  @override
  String get filterCourse => 'المقرر';

  @override
  String get filterDate => 'من تاريخ';

  @override
  String get filterAll => 'الكل';

  @override
  String get filterFinished => 'منجز';

  @override
  String get filterUnfinished => 'غير منجز';

  @override
  String get pickDate => 'اختر تاريخاً';

  @override
  String get noSessionsToday => 'لا حصص في هذا اليوم';

  @override
  String get noCourses => 'لا مقررات بعد';

  @override
  String get teacherLabel => 'المعلم';

  @override
  String chaptersCount(int count) {
    return '$count وحدات';
  }

  @override
  String get chapters => 'الوحدات';

  @override
  String get noChapters => 'لا وحدات بعد';

  @override
  String lessonsCount(int count) {
    return '$count دروس';
  }

  @override
  String get noLessons => 'لا دروس في هذه الوحدة بعد';

  @override
  String get unfinishedWork => 'واجبات غير منجزة';

  @override
  String get courseHomework => 'كل الواجبات';

  @override
  String courseHomeworkTitle(String course) {
    return 'واجبات $course';
  }

  @override
  String unfinishedCount(int count) {
    return '$count غير منجزة';
  }

  @override
  String get announcements => 'الإعلانات';

  @override
  String get noAnnouncements => 'لا إعلانات';

  @override
  String get attendance => 'الحضور';

  @override
  String get noAttendance => 'لا حضور بعد';

  @override
  String get takeAttendance => 'تسجيل الحضور';

  @override
  String get saveAttendance => 'حفظ الحضور';

  @override
  String get attendanceSaved => 'تم حفظ الحضور';

  @override
  String get attendanceEmptyRoster => 'لا طلاب في هذا الصف';

  @override
  String get attendanceSetAll => 'تعيين الكل';

  @override
  String get attendancePresent => 'حاضر';

  @override
  String get attendanceAbsent => 'غائب';

  @override
  String get attendanceLate => 'متأخر';

  @override
  String get attendanceExcused => 'معذور';

  @override
  String get classLabel => 'الفصل';

  @override
  String get dueDate => 'الاستحقاق';

  @override
  String get messages => 'Messages';

  @override
  String get messagesSubtitle => 'Chat with classmates and teachers';

  @override
  String get newMessage => 'New message';

  @override
  String get noConversations => 'No conversations yet';

  @override
  String get noMessagesYet => 'Say hello to start the chat';

  @override
  String get noContacts => 'No contacts available';

  @override
  String get searchContacts => 'Search contacts';

  @override
  String get messageHint => 'Type a message…';

  @override
  String get contactClassmate => 'Classmate';

  @override
  String get contactTeacher => 'Teacher';

  @override
  String get contactHomeroom => 'Homeroom teacher';

  @override
  String get contactStudent => 'Student';

  @override
  String get attachments => 'Attachments';

  @override
  String get noAttachments => 'No attachments yet';

  @override
  String get uploadAttachment => 'Upload';

  @override
  String fileSaved(String path) {
    return 'Saved to $path';
  }

  @override
  String get comments => 'Comments';

  @override
  String get noComments => 'No comments yet';

  @override
  String get commentHint => 'Add a comment…';

  @override
  String get editLesson => 'Edit lesson';

  @override
  String get editChapter => 'Edit chapter';

  @override
  String get editAssignment => 'Edit assignment';

  @override
  String get lesson => 'Lesson';

  @override
  String get assignment => 'Assignment';

  @override
  String get descriptionLabel => 'Description';

  @override
  String get noDescription => 'No description';

  @override
  String get cancel => 'Cancel';

  @override
  String get markDone => 'تعليم كمنجز';

  @override
  String get submitForGrading => 'إرسال للتقييم';

  @override
  String get mySubmission => 'تسليمي';

  @override
  String get submissionNote => 'ملاحظتك';

  @override
  String get submissionNoteHint => 'إجابة قصيرة أو ملاحظات (اختياري)…';

  @override
  String get saveSubmissionNote => 'حفظ الملاحظة';

  @override
  String yourScore(String score) {
    return 'درجتك: $score';
  }

  @override
  String get teacherFeedback => 'ملاحظات المعلم';

  @override
  String get gradingManualBadge => 'واجب مُقيَّم';

  @override
  String get gradeStudent => 'تقييم';

  @override
  String get scoreLabel => 'الدرجة';

  @override
  String maxScoreLabel(String max) {
    return 'الحد الأقصى $max';
  }

  @override
  String get feedbackLabel => 'ملاحظات';

  @override
  String get saveGrade => 'حفظ الدرجة';

  @override
  String get notGradedYet => 'لم يُقيَّم بعد';

  @override
  String scoreOutOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String get searchHint => 'بحث…';

  @override
  String get searchStudents => 'بحث عن طلاب';

  @override
  String get studentStatus => 'حالة الطلاب';

  @override
  String finishedOfTotal(int done, int total) {
    return '$done من $total أنهوا';
  }

  @override
  String get upcomingSessions => 'الحصص القادمة';

  @override
  String get noUpcomingSessions => 'لا حصص قادمة';

  @override
  String get filterClass => 'الصف';

  @override
  String filterWholeClass(String name) {
    return '$name (كل الشعب)';
  }

  @override
  String get dayView => 'يوم';

  @override
  String get assignmentsSection => 'الواجبات';

  @override
  String get testsSection => 'الاختبارات';

  @override
  String get noAssignmentsInRange => 'لا شيء مستحق في هذه الفترة';

  @override
  String get noHomeworkInRange => 'لا واجبات مستحقة';

  @override
  String get noTestsInRange => 'لا اختبارات مستحقة';

  @override
  String get expectedMinutes => 'الوقت المتوقع (دقائق)';

  @override
  String get expectedMinutesHint => 'مثال: 30';

  @override
  String expectedTimeLabel(String time) {
    return 'حوالي $time';
  }

  @override
  String totalExpectedTime(String time) {
    return 'المجموع ~ $time';
  }

  @override
  String get steps => 'الخطوات';

  @override
  String get addStep => 'إضافة خطوة';

  @override
  String get editStep => 'تعديل الخطوة';

  @override
  String get stepHint => 'مثال: شاهد فيديو قانون هوك';

  @override
  String get noSteps => 'لا خطوات بعد';

  @override
  String get cannotPreviewFile => 'لا يمكن معاينة هذا النوع من الملفات';

  @override
  String get mediaLoadFailed => 'تعذر تحميل الوسائط';

  @override
  String get autoQuiz => 'اختبار مصحح تلقائياً';

  @override
  String get autoQuizHint =>
      'اختيار من متعدد وصح/خطأ — تُحسب الدرجة عند التسليم';

  @override
  String get quizQuestions => 'أسئلة الاختبار';

  @override
  String get addMcq => 'إضافة اختيار من متعدد';

  @override
  String get addTrueFalse => 'إضافة صح/خطأ';

  @override
  String get questionPrompt => 'السؤال';

  @override
  String optionLabel(int n) {
    return 'الخيار $n';
  }

  @override
  String get correctOption => 'الإجابة الصحيحة';

  @override
  String get points => 'النقاط';

  @override
  String get submitQuiz => 'تسليم الاختبار';

  @override
  String get submitRetry => 'تسليم المحاولة';

  @override
  String get quizSubmitted => 'تم التسليم';

  @override
  String get autoGradedBadge => 'اختبار مصحح تلقائياً';

  @override
  String get quizMaxRetries => 'عدد المحاولات الإضافية';

  @override
  String get quizMaxRetriesHint => 'محاولات بعد الأولى (0 = محاولة واحدة فقط)';

  @override
  String quizRetriesLabel(int n) {
    return '$n محاولات إضافية';
  }

  @override
  String quizAttemptStatus(int used, int total) {
    return 'المحاولة $used من $total';
  }

  @override
  String retryQuiz(int n) {
    return 'أعد المحاولة ($n متبقية)';
  }

  @override
  String get yourAnswer => 'إجابتك';

  @override
  String get correctAnswer => 'صحيح';

  @override
  String get incorrectAnswer => 'خطأ';

  @override
  String get noQuestionsYet => 'لا أسئلة بعد';

  @override
  String get trueLabel => 'صح';

  @override
  String get falseLabel => 'خطأ';

  @override
  String get offlineBanner =>
      'أنت غير متصل — تُعرض البيانات المحفوظة. اسحب للتحديث عند عودة الاتصال.';

  @override
  String get timetableScope => 'عرض';

  @override
  String get myTeachingSessions => 'حصصي التدريسية';

  @override
  String sectionTimetable(String section) {
    return '$section — الجدول الكامل';
  }

  @override
  String get prevWeek => 'الأسبوع السابق';

  @override
  String get nextWeek => 'الأسبوع التالي';

  @override
  String get room => 'القاعة';

  @override
  String get noSessionsThisWeek => 'لا حصص هذا الأسبوع';

  @override
  String get viewDay => 'يوم';

  @override
  String get viewWeek => 'أسبوع';

  @override
  String get filters => 'عوامل التصفية';

  @override
  String get filterView => 'العرض';

  @override
  String get filterUnfinishedOnly => 'غير المنجزة فقط';

  @override
  String get filterUnfinishedOnlyHint => 'إخفاء الواجبات التي علّمتها كمكتملة';

  @override
  String get resetFilters => 'إعادة ضبط';

  @override
  String get applyFilters => 'تطبيق';
}
