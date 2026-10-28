// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'eSchool';

  @override
  String get loginSubtitle => 'Simple school updates for families and teachers';

  @override
  String get email => 'Email';

  @override
  String get password => 'Password';

  @override
  String get signIn => 'Sign in';

  @override
  String get pleaseWait => 'Please wait…';

  @override
  String get signOut => 'Sign out';

  @override
  String get settings => 'Settings';

  @override
  String get settingsPreferences => 'Preferences';

  @override
  String get language => 'Language';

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
  String get studentSubtitle => 'Here’s what’s coming up';

  @override
  String get parentSubtitle => 'Stay on top of school for your child';

  @override
  String get tabDashboard => 'Home';

  @override
  String get tabHomework => 'Homework';

  @override
  String get tabCourses => 'Courses';

  @override
  String get tabTimetable => 'Timetable';

  @override
  String get tabMessages => 'Messages';

  @override
  String get tabMore => 'More';

  @override
  String get viewAll => 'View all';

  @override
  String get setPhoto => 'Set photo';

  @override
  String get menu => 'Menu';

  @override
  String get uncategorizedGrades => 'Uncategorized';

  @override
  String get scheduleTitle => 'Timetable';

  @override
  String get coursesTitle => 'Your courses';

  @override
  String get coursesSubtitle =>
      'Tap a course to see chapters and unfinished work';

  @override
  String get teacherQuickActions => 'Quick actions';

  @override
  String get addHomework => 'Add homework';

  @override
  String get addTest => 'Create Test';

  @override
  String get editTest => 'Edit test';

  @override
  String get testTitleHint => 'Test title';

  @override
  String get gradingModeLabel => 'Grading';

  @override
  String get gradingManual => 'Manual grade';

  @override
  String get manualTestHint => 'Students submit work; you grade it in the app';

  @override
  String get addOption => 'Add option';

  @override
  String get removeOption => 'Remove option';

  @override
  String get questionType => 'Question type';

  @override
  String get questionTypeMc => 'Multiple choice';

  @override
  String get questionTypeTrueFalse => 'True / false';

  @override
  String get markCorrectHint => 'Tap the circle to mark the correct answer';

  @override
  String get deleteQuestion => 'Delete question';

  @override
  String get testSaved => 'Test saved';

  @override
  String get unsavedChangesTitle => 'Unsaved changes';

  @override
  String get unsavedChangesMessage =>
      'Save your changes before leaving, or discard them.';

  @override
  String get discard => 'Discard';

  @override
  String get needTestTitle => 'Enter a test title';

  @override
  String get needQuizQuestions => 'Add at least one quiz question';

  @override
  String get needTwoOptions => 'Each question needs at least two answers';

  @override
  String get needCorrectAnswer => 'Mark the correct answer for each question';

  @override
  String questionNeedsPrompt(int n) {
    return 'Enter a prompt for question $n';
  }

  @override
  String get comingUp => 'Coming up for your classes';

  @override
  String get myClasses => 'My classes';

  @override
  String studentsCount(int count) {
    return '$count students';
  }

  @override
  String get students => 'Students';

  @override
  String get progress => 'Progress';

  @override
  String get grades => 'Grades';

  @override
  String get semester => 'Semester';

  @override
  String get done => 'Done';

  @override
  String get notDone => 'Not done';

  @override
  String get addGrade => 'Add grade';

  @override
  String get subject => 'Subject';

  @override
  String get score => 'Score';

  @override
  String get letter => 'Letter';

  @override
  String get save => 'Save';

  @override
  String get title => 'Title';

  @override
  String get noStudents => 'No students enrolled';

  @override
  String get noAssignments => 'No assignments yet';

  @override
  String get noGrades => 'No grades yet';

  @override
  String get adminWebOnly => 'Admins use the web control panel.';

  @override
  String get child => 'Child';

  @override
  String get nothingDue => 'Nothing due soon';

  @override
  String get week => 'Week';

  @override
  String get month => 'Month';

  @override
  String get today => 'Today';

  @override
  String get tomorrow => 'Tomorrow';

  @override
  String get thisWeek => 'This week';

  @override
  String get thisWeekTitle => 'This Week';

  @override
  String get upcomingTests => 'Upcoming tests';

  @override
  String dueTomorrowDated(String date) {
    return 'Due Tomorrow ($date)';
  }

  @override
  String tomorrowsScheduleDated(String date) {
    return 'Tomorrow\'s Schedule ($date)';
  }

  @override
  String get nothingToShow => 'Nothing to show yet';

  @override
  String get nothingDueTomorrow => 'Nothing due tomorrow';

  @override
  String get noTestsTomorrow => 'No tests tomorrow';

  @override
  String get noHomeworkThisWeek => 'No homework this week';

  @override
  String get noTestsThisWeek => 'No tests this week';

  @override
  String get noSessionsTomorrow => 'No classes tomorrow';

  @override
  String get noOtherHomeworkThisWeek => 'No other homework this week';

  @override
  String get noUpcomingTests => 'No upcoming tests';

  @override
  String dueLabel(String date) {
    return 'Due $date';
  }

  @override
  String get dashboardTitle => 'Dashboard';

  @override
  String get summaryHomework => 'Homework';

  @override
  String get summaryUnfinished => 'Unfinished';

  @override
  String get summaryTests => 'Tests';

  @override
  String get summaryClasses => 'My classes';

  @override
  String get summaryCourses => 'Courses';

  @override
  String get tomorrowHighlight => 'Due tomorrow';

  @override
  String get allHomework => 'All upcoming homework';

  @override
  String get filterStatus => 'Status';

  @override
  String get filterCourse => 'Course';

  @override
  String get filterDate => 'From date';

  @override
  String get filterAll => 'All';

  @override
  String get filterFinished => 'Finished';

  @override
  String get filterUnfinished => 'Unfinished';

  @override
  String get pickDate => 'Pick date';

  @override
  String get noSessionsToday => 'No sessions this day';

  @override
  String get noCourses => 'No courses assigned yet';

  @override
  String get teacherLabel => 'Teacher';

  @override
  String chaptersCount(int count) {
    return '$count chapters';
  }

  @override
  String get chapters => 'Chapters';

  @override
  String get noChapters => 'No chapters yet';

  @override
  String lessonsCount(int count) {
    return '$count lessons';
  }

  @override
  String get noLessons => 'No lessons in this chapter yet';

  @override
  String get unfinishedWork => 'Unfinished assignments';

  @override
  String get courseHomework => 'All homework';

  @override
  String courseHomeworkTitle(String course) {
    return '$course homework';
  }

  @override
  String unfinishedCount(int count) {
    return '$count unfinished';
  }

  @override
  String get announcements => 'Announcements';

  @override
  String get noAnnouncements => 'No announcements';

  @override
  String get attendance => 'Attendance';

  @override
  String get noAttendance => 'No attendance yet';

  @override
  String get takeAttendance => 'Take attendance';

  @override
  String get saveAttendance => 'Save attendance';

  @override
  String get attendanceSaved => 'Attendance saved';

  @override
  String get attendanceEmptyRoster => 'No students in this class';

  @override
  String get attendanceSetAll => 'Set all';

  @override
  String get attendancePresent => 'Present';

  @override
  String get attendanceAbsent => 'Absent';

  @override
  String get attendanceLate => 'Late';

  @override
  String get attendanceExcused => 'Excused';

  @override
  String get classLabel => 'Class';

  @override
  String get courseLabel => 'Course';

  @override
  String get sectionLabel => 'Section';

  @override
  String get dueDate => 'Due';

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
  String get loadMore => 'Load more';

  @override
  String get editLesson => 'Edit lesson';

  @override
  String get editChapter => 'Edit chapter';

  @override
  String get addChapter => 'Add chapter';

  @override
  String get addLesson => 'Add lesson';

  @override
  String get chapterTitleHint => 'Chapter title';

  @override
  String get lessonTitleHint => 'Lesson title';

  @override
  String get sectionsLabel => 'Sections';

  @override
  String get addSection => 'Add section';

  @override
  String get allSectionsSelected => 'All sections';

  @override
  String addedToSections(int count) {
    return 'Linked to $count sections';
  }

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
  String get markDone => 'Mark done';

  @override
  String get submitForGrading => 'Submit for grading';

  @override
  String get mySubmission => 'My submission';

  @override
  String get submissionNote => 'Your note';

  @override
  String get submissionNoteHint => 'Optional short answer or notes…';

  @override
  String get saveSubmissionNote => 'Save note';

  @override
  String yourScore(String score) {
    return 'Your score: $score';
  }

  @override
  String get teacherFeedback => 'Teacher feedback';

  @override
  String get gradingManualBadge => 'Graded assignment';

  @override
  String get gradeStudent => 'Grade';

  @override
  String get scoreLabel => 'Score';

  @override
  String maxScoreLabel(String max) {
    return 'Max $max';
  }

  @override
  String get feedbackLabel => 'Feedback';

  @override
  String get saveGrade => 'Save grade';

  @override
  String get notGradedYet => 'Not graded yet';

  @override
  String scoreOutOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String get searchHint => 'Search…';

  @override
  String get searchStudents => 'Search students';

  @override
  String get studentStatus => 'Student status';

  @override
  String finishedOfTotal(int done, int total) {
    return '$done of $total finished';
  }

  @override
  String get upcomingSessions => 'Upcoming sessions';

  @override
  String get noUpcomingSessions => 'No upcoming sessions';

  @override
  String get filterClass => 'Class';

  @override
  String filterWholeClass(String name) {
    return '$name (all sections)';
  }

  @override
  String get dayView => 'Day';

  @override
  String get assignmentsSection => 'Assignments';

  @override
  String get testsSection => 'Tests';

  @override
  String get noAssignmentsInRange => 'Nothing due in this period';

  @override
  String get noHomeworkInRange => 'No assignments due';

  @override
  String get noTestsInRange => 'No tests due';

  @override
  String get expectedMinutes => 'Expected time (minutes)';

  @override
  String get expectedMinutesHint => 'e.g. 30';

  @override
  String expectedTimeLabel(String time) {
    return 'About $time';
  }

  @override
  String totalExpectedTime(String time) {
    return 'Total ~ $time';
  }

  @override
  String get steps => 'Steps';

  @override
  String get addStep => 'Add step';

  @override
  String get editStep => 'Edit step';

  @override
  String get stepHint => 'e.g. Watch the video about Hooke\'s Law';

  @override
  String get noSteps => 'No steps yet';

  @override
  String get cannotPreviewFile => 'Preview not available for this file type';

  @override
  String get mediaLoadFailed => 'Couldn’t load media';

  @override
  String get autoQuiz => 'Auto-graded';

  @override
  String get autoQuizHint => 'Multiple choice & true/false - scored on submit';

  @override
  String get quizQuestions => 'Quiz questions';

  @override
  String get addMcq => 'Add multiple choice';

  @override
  String get addTrueFalse => 'Add true/false';

  @override
  String get questionPrompt => 'Question';

  @override
  String optionLabel(int n) {
    return 'Option $n';
  }

  @override
  String get correctOption => 'Correct answer';

  @override
  String get points => 'Points';

  @override
  String get submitQuiz => 'Submit quiz';

  @override
  String get submitRetry => 'Submit retry';

  @override
  String get quizSubmitted => 'Quiz submitted';

  @override
  String get autoGradedBadge => 'Auto-graded';

  @override
  String get quizMaxRetries => 'Allowed retries';

  @override
  String get quizMaxRetriesHint =>
      'Extra attempts after the first (0 = one try only)';

  @override
  String quizRetriesLabel(int n) {
    return '$n retries';
  }

  @override
  String quizAttemptStatus(int used, int total) {
    return 'Attempt $used of $total';
  }

  @override
  String retryQuiz(int n) {
    return 'Try again ($n left)';
  }

  @override
  String get yourAnswer => 'Your answer';

  @override
  String get correctAnswer => 'Correct';

  @override
  String get incorrectAnswer => 'Incorrect';

  @override
  String get noQuestionsYet => 'No quiz questions yet';

  @override
  String get trueLabel => 'True';

  @override
  String get falseLabel => 'False';

  @override
  String get offlineBanner =>
      'You’re offline - showing saved data. Pull to refresh when back online.';

  @override
  String get timetableScope => 'Show';

  @override
  String get myTeachingSessions => 'My teaching sessions';

  @override
  String sectionTimetable(String section) {
    return '$section - full timetable';
  }

  @override
  String get prevWeek => 'Previous week';

  @override
  String get nextWeek => 'Next week';

  @override
  String get room => 'Room';

  @override
  String get noSessionsThisWeek => 'No sessions this week';

  @override
  String get viewDay => 'Day';

  @override
  String get viewWeek => 'Week';

  @override
  String get filters => 'Filters';

  @override
  String get filterView => 'View';

  @override
  String get filterUnfinishedOnly => 'Unfinished only';

  @override
  String get filterUnfinishedOnlyHint =>
      'Hide assignments you’ve already marked done';

  @override
  String get resetFilters => 'Reset';

  @override
  String get applyFilters => 'Apply';
}
