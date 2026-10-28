import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';
import 'app_localizations_fr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
      : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
  ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
    Locale('fr')
  ];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'eSchool'**
  String get appTitle;

  /// No description provided for @loginSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Simple school updates for families and teachers'**
  String get loginSubtitle;

  /// No description provided for @email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @password.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get password;

  /// No description provided for @signIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signIn;

  /// No description provided for @pleaseWait.
  ///
  /// In en, this message translates to:
  /// **'Please wait…'**
  String get pleaseWait;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get settings;

  /// No description provided for @settingsPreferences.
  ///
  /// In en, this message translates to:
  /// **'Preferences'**
  String get settingsPreferences;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @themeAppearance.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get themeAppearance;

  /// No description provided for @themeLight.
  ///
  /// In en, this message translates to:
  /// **'Light'**
  String get themeLight;

  /// No description provided for @themeDark.
  ///
  /// In en, this message translates to:
  /// **'Dark'**
  String get themeDark;

  /// No description provided for @themeSystem.
  ///
  /// In en, this message translates to:
  /// **'System'**
  String get themeSystem;

  /// No description provided for @fontSizeTitle.
  ///
  /// In en, this message translates to:
  /// **'Text size'**
  String get fontSizeTitle;

  /// No description provided for @fontSizeSmall.
  ///
  /// In en, this message translates to:
  /// **'Small'**
  String get fontSizeSmall;

  /// No description provided for @fontSizeMedium.
  ///
  /// In en, this message translates to:
  /// **'Medium'**
  String get fontSizeMedium;

  /// No description provided for @fontSizeLarge.
  ///
  /// In en, this message translates to:
  /// **'Large'**
  String get fontSizeLarge;

  /// No description provided for @fontSizeVeryLarge.
  ///
  /// In en, this message translates to:
  /// **'Very large'**
  String get fontSizeVeryLarge;

  /// No description provided for @hiUser.
  ///
  /// In en, this message translates to:
  /// **'{name}'**
  String hiUser(String name);

  /// No description provided for @studentSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Here’s what’s coming up'**
  String get studentSubtitle;

  /// No description provided for @parentSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Stay on top of school for your child'**
  String get parentSubtitle;

  /// No description provided for @tabDashboard.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get tabDashboard;

  /// No description provided for @tabHomework.
  ///
  /// In en, this message translates to:
  /// **'Homework'**
  String get tabHomework;

  /// No description provided for @tabCourses.
  ///
  /// In en, this message translates to:
  /// **'Courses'**
  String get tabCourses;

  /// No description provided for @tabTimetable.
  ///
  /// In en, this message translates to:
  /// **'Timetable'**
  String get tabTimetable;

  /// No description provided for @tabMessages.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get tabMessages;

  /// No description provided for @tabMore.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get tabMore;

  /// No description provided for @viewAll.
  ///
  /// In en, this message translates to:
  /// **'View all'**
  String get viewAll;

  /// No description provided for @setPhoto.
  ///
  /// In en, this message translates to:
  /// **'Set photo'**
  String get setPhoto;

  /// No description provided for @menu.
  ///
  /// In en, this message translates to:
  /// **'Menu'**
  String get menu;

  /// No description provided for @uncategorizedGrades.
  ///
  /// In en, this message translates to:
  /// **'Uncategorized'**
  String get uncategorizedGrades;

  /// No description provided for @scheduleTitle.
  ///
  /// In en, this message translates to:
  /// **'Timetable'**
  String get scheduleTitle;

  /// No description provided for @coursesTitle.
  ///
  /// In en, this message translates to:
  /// **'Your courses'**
  String get coursesTitle;

  /// No description provided for @coursesSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Tap a course to see chapters and unfinished work'**
  String get coursesSubtitle;

  /// No description provided for @teacherQuickActions.
  ///
  /// In en, this message translates to:
  /// **'Quick actions'**
  String get teacherQuickActions;

  /// No description provided for @addHomework.
  ///
  /// In en, this message translates to:
  /// **'Add homework'**
  String get addHomework;

  /// No description provided for @addTest.
  ///
  /// In en, this message translates to:
  /// **'Create Test'**
  String get addTest;

  /// No description provided for @editTest.
  ///
  /// In en, this message translates to:
  /// **'Edit test'**
  String get editTest;

  /// No description provided for @testTitleHint.
  ///
  /// In en, this message translates to:
  /// **'Test title'**
  String get testTitleHint;

  /// No description provided for @gradingModeLabel.
  ///
  /// In en, this message translates to:
  /// **'Grading'**
  String get gradingModeLabel;

  /// No description provided for @gradingManual.
  ///
  /// In en, this message translates to:
  /// **'Manual grade'**
  String get gradingManual;

  /// No description provided for @manualTestHint.
  ///
  /// In en, this message translates to:
  /// **'Students submit work; you grade it in the app'**
  String get manualTestHint;

  /// No description provided for @addOption.
  ///
  /// In en, this message translates to:
  /// **'Add option'**
  String get addOption;

  /// No description provided for @removeOption.
  ///
  /// In en, this message translates to:
  /// **'Remove option'**
  String get removeOption;

  /// No description provided for @questionType.
  ///
  /// In en, this message translates to:
  /// **'Question type'**
  String get questionType;

  /// No description provided for @questionTypeMc.
  ///
  /// In en, this message translates to:
  /// **'Multiple choice'**
  String get questionTypeMc;

  /// No description provided for @questionTypeTrueFalse.
  ///
  /// In en, this message translates to:
  /// **'True / false'**
  String get questionTypeTrueFalse;

  /// No description provided for @markCorrectHint.
  ///
  /// In en, this message translates to:
  /// **'Tap the circle to mark the correct answer'**
  String get markCorrectHint;

  /// No description provided for @deleteQuestion.
  ///
  /// In en, this message translates to:
  /// **'Delete question'**
  String get deleteQuestion;

  /// No description provided for @testSaved.
  ///
  /// In en, this message translates to:
  /// **'Test saved'**
  String get testSaved;

  /// No description provided for @unsavedChangesTitle.
  ///
  /// In en, this message translates to:
  /// **'Unsaved changes'**
  String get unsavedChangesTitle;

  /// No description provided for @unsavedChangesMessage.
  ///
  /// In en, this message translates to:
  /// **'Save your changes before leaving, or discard them.'**
  String get unsavedChangesMessage;

  /// No description provided for @discard.
  ///
  /// In en, this message translates to:
  /// **'Discard'**
  String get discard;

  /// No description provided for @needTestTitle.
  ///
  /// In en, this message translates to:
  /// **'Enter a test title'**
  String get needTestTitle;

  /// No description provided for @needQuizQuestions.
  ///
  /// In en, this message translates to:
  /// **'Add at least one quiz question'**
  String get needQuizQuestions;

  /// No description provided for @needTwoOptions.
  ///
  /// In en, this message translates to:
  /// **'Each question needs at least two answers'**
  String get needTwoOptions;

  /// No description provided for @needCorrectAnswer.
  ///
  /// In en, this message translates to:
  /// **'Mark the correct answer for each question'**
  String get needCorrectAnswer;

  /// No description provided for @questionNeedsPrompt.
  ///
  /// In en, this message translates to:
  /// **'Enter a prompt for question {n}'**
  String questionNeedsPrompt(int n);

  /// No description provided for @comingUp.
  ///
  /// In en, this message translates to:
  /// **'Coming up for your classes'**
  String get comingUp;

  /// No description provided for @myClasses.
  ///
  /// In en, this message translates to:
  /// **'My classes'**
  String get myClasses;

  /// No description provided for @studentsCount.
  ///
  /// In en, this message translates to:
  /// **'{count} students'**
  String studentsCount(int count);

  /// No description provided for @students.
  ///
  /// In en, this message translates to:
  /// **'Students'**
  String get students;

  /// No description provided for @progress.
  ///
  /// In en, this message translates to:
  /// **'Progress'**
  String get progress;

  /// No description provided for @grades.
  ///
  /// In en, this message translates to:
  /// **'Grades'**
  String get grades;

  /// No description provided for @semester.
  ///
  /// In en, this message translates to:
  /// **'Semester'**
  String get semester;

  /// No description provided for @done.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get done;

  /// No description provided for @notDone.
  ///
  /// In en, this message translates to:
  /// **'Not done'**
  String get notDone;

  /// No description provided for @addGrade.
  ///
  /// In en, this message translates to:
  /// **'Add grade'**
  String get addGrade;

  /// No description provided for @subject.
  ///
  /// In en, this message translates to:
  /// **'Subject'**
  String get subject;

  /// No description provided for @score.
  ///
  /// In en, this message translates to:
  /// **'Score'**
  String get score;

  /// No description provided for @letter.
  ///
  /// In en, this message translates to:
  /// **'Letter'**
  String get letter;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @title.
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get title;

  /// No description provided for @noStudents.
  ///
  /// In en, this message translates to:
  /// **'No students enrolled'**
  String get noStudents;

  /// No description provided for @noAssignments.
  ///
  /// In en, this message translates to:
  /// **'No assignments yet'**
  String get noAssignments;

  /// No description provided for @noGrades.
  ///
  /// In en, this message translates to:
  /// **'No grades yet'**
  String get noGrades;

  /// No description provided for @adminWebOnly.
  ///
  /// In en, this message translates to:
  /// **'Admins use the web control panel.'**
  String get adminWebOnly;

  /// No description provided for @child.
  ///
  /// In en, this message translates to:
  /// **'Child'**
  String get child;

  /// No description provided for @nothingDue.
  ///
  /// In en, this message translates to:
  /// **'Nothing due soon'**
  String get nothingDue;

  /// No description provided for @week.
  ///
  /// In en, this message translates to:
  /// **'Week'**
  String get week;

  /// No description provided for @month.
  ///
  /// In en, this message translates to:
  /// **'Month'**
  String get month;

  /// No description provided for @today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// No description provided for @tomorrow.
  ///
  /// In en, this message translates to:
  /// **'Tomorrow'**
  String get tomorrow;

  /// No description provided for @thisWeek.
  ///
  /// In en, this message translates to:
  /// **'This week'**
  String get thisWeek;

  /// No description provided for @thisWeekTitle.
  ///
  /// In en, this message translates to:
  /// **'This Week'**
  String get thisWeekTitle;

  /// No description provided for @upcomingTests.
  ///
  /// In en, this message translates to:
  /// **'Upcoming tests'**
  String get upcomingTests;

  /// No description provided for @dueTomorrowDated.
  ///
  /// In en, this message translates to:
  /// **'Due Tomorrow ({date})'**
  String dueTomorrowDated(String date);

  /// No description provided for @tomorrowsScheduleDated.
  ///
  /// In en, this message translates to:
  /// **'Tomorrow\'s Schedule ({date})'**
  String tomorrowsScheduleDated(String date);

  /// No description provided for @nothingToShow.
  ///
  /// In en, this message translates to:
  /// **'Nothing to show yet'**
  String get nothingToShow;

  /// No description provided for @nothingDueTomorrow.
  ///
  /// In en, this message translates to:
  /// **'Nothing due tomorrow'**
  String get nothingDueTomorrow;

  /// No description provided for @noTestsTomorrow.
  ///
  /// In en, this message translates to:
  /// **'No tests tomorrow'**
  String get noTestsTomorrow;

  /// No description provided for @noHomeworkThisWeek.
  ///
  /// In en, this message translates to:
  /// **'No homework this week'**
  String get noHomeworkThisWeek;

  /// No description provided for @noTestsThisWeek.
  ///
  /// In en, this message translates to:
  /// **'No tests this week'**
  String get noTestsThisWeek;

  /// No description provided for @noSessionsTomorrow.
  ///
  /// In en, this message translates to:
  /// **'No classes tomorrow'**
  String get noSessionsTomorrow;

  /// No description provided for @noOtherHomeworkThisWeek.
  ///
  /// In en, this message translates to:
  /// **'No other homework this week'**
  String get noOtherHomeworkThisWeek;

  /// No description provided for @noUpcomingTests.
  ///
  /// In en, this message translates to:
  /// **'No upcoming tests'**
  String get noUpcomingTests;

  /// No description provided for @dueLabel.
  ///
  /// In en, this message translates to:
  /// **'Due {date}'**
  String dueLabel(String date);

  /// No description provided for @dashboardTitle.
  ///
  /// In en, this message translates to:
  /// **'Dashboard'**
  String get dashboardTitle;

  /// No description provided for @summaryHomework.
  ///
  /// In en, this message translates to:
  /// **'Homework'**
  String get summaryHomework;

  /// No description provided for @summaryUnfinished.
  ///
  /// In en, this message translates to:
  /// **'Unfinished'**
  String get summaryUnfinished;

  /// No description provided for @summaryTests.
  ///
  /// In en, this message translates to:
  /// **'Tests'**
  String get summaryTests;

  /// No description provided for @summaryClasses.
  ///
  /// In en, this message translates to:
  /// **'My classes'**
  String get summaryClasses;

  /// No description provided for @summaryCourses.
  ///
  /// In en, this message translates to:
  /// **'Courses'**
  String get summaryCourses;

  /// No description provided for @tomorrowHighlight.
  ///
  /// In en, this message translates to:
  /// **'Due tomorrow'**
  String get tomorrowHighlight;

  /// No description provided for @allHomework.
  ///
  /// In en, this message translates to:
  /// **'All upcoming homework'**
  String get allHomework;

  /// No description provided for @filterStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get filterStatus;

  /// No description provided for @filterCourse.
  ///
  /// In en, this message translates to:
  /// **'Course'**
  String get filterCourse;

  /// No description provided for @filterDate.
  ///
  /// In en, this message translates to:
  /// **'From date'**
  String get filterDate;

  /// No description provided for @filterAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get filterAll;

  /// No description provided for @filterFinished.
  ///
  /// In en, this message translates to:
  /// **'Finished'**
  String get filterFinished;

  /// No description provided for @filterUnfinished.
  ///
  /// In en, this message translates to:
  /// **'Unfinished'**
  String get filterUnfinished;

  /// No description provided for @pickDate.
  ///
  /// In en, this message translates to:
  /// **'Pick date'**
  String get pickDate;

  /// No description provided for @noSessionsToday.
  ///
  /// In en, this message translates to:
  /// **'No sessions this day'**
  String get noSessionsToday;

  /// No description provided for @noCourses.
  ///
  /// In en, this message translates to:
  /// **'No courses assigned yet'**
  String get noCourses;

  /// No description provided for @teacherLabel.
  ///
  /// In en, this message translates to:
  /// **'Teacher'**
  String get teacherLabel;

  /// No description provided for @chaptersCount.
  ///
  /// In en, this message translates to:
  /// **'{count} chapters'**
  String chaptersCount(int count);

  /// No description provided for @chapters.
  ///
  /// In en, this message translates to:
  /// **'Chapters'**
  String get chapters;

  /// No description provided for @noChapters.
  ///
  /// In en, this message translates to:
  /// **'No chapters yet'**
  String get noChapters;

  /// No description provided for @lessonsCount.
  ///
  /// In en, this message translates to:
  /// **'{count} lessons'**
  String lessonsCount(int count);

  /// No description provided for @noLessons.
  ///
  /// In en, this message translates to:
  /// **'No lessons in this chapter yet'**
  String get noLessons;

  /// No description provided for @unfinishedWork.
  ///
  /// In en, this message translates to:
  /// **'Unfinished assignments'**
  String get unfinishedWork;

  /// No description provided for @courseHomework.
  ///
  /// In en, this message translates to:
  /// **'All homework'**
  String get courseHomework;

  /// No description provided for @courseHomeworkTitle.
  ///
  /// In en, this message translates to:
  /// **'{course} homework'**
  String courseHomeworkTitle(String course);

  /// No description provided for @unfinishedCount.
  ///
  /// In en, this message translates to:
  /// **'{count} unfinished'**
  String unfinishedCount(int count);

  /// No description provided for @announcements.
  ///
  /// In en, this message translates to:
  /// **'Announcements'**
  String get announcements;

  /// No description provided for @noAnnouncements.
  ///
  /// In en, this message translates to:
  /// **'No announcements'**
  String get noAnnouncements;

  /// No description provided for @attendance.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get attendance;

  /// No description provided for @noAttendance.
  ///
  /// In en, this message translates to:
  /// **'No attendance yet'**
  String get noAttendance;

  /// No description provided for @takeAttendance.
  ///
  /// In en, this message translates to:
  /// **'Take attendance'**
  String get takeAttendance;

  /// No description provided for @saveAttendance.
  ///
  /// In en, this message translates to:
  /// **'Save attendance'**
  String get saveAttendance;

  /// No description provided for @attendanceSaved.
  ///
  /// In en, this message translates to:
  /// **'Attendance saved'**
  String get attendanceSaved;

  /// No description provided for @attendanceEmptyRoster.
  ///
  /// In en, this message translates to:
  /// **'No students in this class'**
  String get attendanceEmptyRoster;

  /// No description provided for @attendanceSetAll.
  ///
  /// In en, this message translates to:
  /// **'Set all'**
  String get attendanceSetAll;

  /// No description provided for @attendancePresent.
  ///
  /// In en, this message translates to:
  /// **'Present'**
  String get attendancePresent;

  /// No description provided for @attendanceAbsent.
  ///
  /// In en, this message translates to:
  /// **'Absent'**
  String get attendanceAbsent;

  /// No description provided for @attendanceLate.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get attendanceLate;

  /// No description provided for @attendanceExcused.
  ///
  /// In en, this message translates to:
  /// **'Excused'**
  String get attendanceExcused;

  /// No description provided for @classLabel.
  ///
  /// In en, this message translates to:
  /// **'Class'**
  String get classLabel;

  /// No description provided for @courseLabel.
  ///
  /// In en, this message translates to:
  /// **'Course'**
  String get courseLabel;

  /// No description provided for @sectionLabel.
  ///
  /// In en, this message translates to:
  /// **'Section'**
  String get sectionLabel;

  /// No description provided for @dueDate.
  ///
  /// In en, this message translates to:
  /// **'Due'**
  String get dueDate;

  /// No description provided for @messages.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get messages;

  /// No description provided for @messagesSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Chat with classmates and teachers'**
  String get messagesSubtitle;

  /// No description provided for @newMessage.
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get newMessage;

  /// No description provided for @noConversations.
  ///
  /// In en, this message translates to:
  /// **'No conversations yet'**
  String get noConversations;

  /// No description provided for @noMessagesYet.
  ///
  /// In en, this message translates to:
  /// **'Say hello to start the chat'**
  String get noMessagesYet;

  /// No description provided for @noContacts.
  ///
  /// In en, this message translates to:
  /// **'No contacts available'**
  String get noContacts;

  /// No description provided for @searchContacts.
  ///
  /// In en, this message translates to:
  /// **'Search contacts'**
  String get searchContacts;

  /// No description provided for @messageHint.
  ///
  /// In en, this message translates to:
  /// **'Type a message…'**
  String get messageHint;

  /// No description provided for @contactClassmate.
  ///
  /// In en, this message translates to:
  /// **'Classmate'**
  String get contactClassmate;

  /// No description provided for @contactTeacher.
  ///
  /// In en, this message translates to:
  /// **'Teacher'**
  String get contactTeacher;

  /// No description provided for @contactHomeroom.
  ///
  /// In en, this message translates to:
  /// **'Homeroom teacher'**
  String get contactHomeroom;

  /// No description provided for @contactStudent.
  ///
  /// In en, this message translates to:
  /// **'Student'**
  String get contactStudent;

  /// No description provided for @attachments.
  ///
  /// In en, this message translates to:
  /// **'Attachments'**
  String get attachments;

  /// No description provided for @noAttachments.
  ///
  /// In en, this message translates to:
  /// **'No attachments yet'**
  String get noAttachments;

  /// No description provided for @uploadAttachment.
  ///
  /// In en, this message translates to:
  /// **'Upload'**
  String get uploadAttachment;

  /// No description provided for @fileSaved.
  ///
  /// In en, this message translates to:
  /// **'Saved to {path}'**
  String fileSaved(String path);

  /// No description provided for @comments.
  ///
  /// In en, this message translates to:
  /// **'Comments'**
  String get comments;

  /// No description provided for @noComments.
  ///
  /// In en, this message translates to:
  /// **'No comments yet'**
  String get noComments;

  /// No description provided for @commentHint.
  ///
  /// In en, this message translates to:
  /// **'Add a comment…'**
  String get commentHint;

  /// No description provided for @loadMore.
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get loadMore;

  /// No description provided for @editLesson.
  ///
  /// In en, this message translates to:
  /// **'Edit lesson'**
  String get editLesson;

  /// No description provided for @editChapter.
  ///
  /// In en, this message translates to:
  /// **'Edit chapter'**
  String get editChapter;

  /// No description provided for @addChapter.
  ///
  /// In en, this message translates to:
  /// **'Add chapter'**
  String get addChapter;

  /// No description provided for @addLesson.
  ///
  /// In en, this message translates to:
  /// **'Add lesson'**
  String get addLesson;

  /// No description provided for @chapterTitleHint.
  ///
  /// In en, this message translates to:
  /// **'Chapter title'**
  String get chapterTitleHint;

  /// No description provided for @lessonTitleHint.
  ///
  /// In en, this message translates to:
  /// **'Lesson title'**
  String get lessonTitleHint;

  /// No description provided for @sectionsLabel.
  ///
  /// In en, this message translates to:
  /// **'Sections'**
  String get sectionsLabel;

  /// No description provided for @addSection.
  ///
  /// In en, this message translates to:
  /// **'Add section'**
  String get addSection;

  /// No description provided for @allSectionsSelected.
  ///
  /// In en, this message translates to:
  /// **'All sections'**
  String get allSectionsSelected;

  /// No description provided for @addedToSections.
  ///
  /// In en, this message translates to:
  /// **'Linked to {count} sections'**
  String addedToSections(int count);

  /// No description provided for @editAssignment.
  ///
  /// In en, this message translates to:
  /// **'Edit assignment'**
  String get editAssignment;

  /// No description provided for @lesson.
  ///
  /// In en, this message translates to:
  /// **'Lesson'**
  String get lesson;

  /// No description provided for @assignment.
  ///
  /// In en, this message translates to:
  /// **'Assignment'**
  String get assignment;

  /// No description provided for @descriptionLabel.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get descriptionLabel;

  /// No description provided for @noDescription.
  ///
  /// In en, this message translates to:
  /// **'No description'**
  String get noDescription;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @markDone.
  ///
  /// In en, this message translates to:
  /// **'Mark done'**
  String get markDone;

  /// No description provided for @submitForGrading.
  ///
  /// In en, this message translates to:
  /// **'Submit for grading'**
  String get submitForGrading;

  /// No description provided for @mySubmission.
  ///
  /// In en, this message translates to:
  /// **'My submission'**
  String get mySubmission;

  /// No description provided for @submissionNote.
  ///
  /// In en, this message translates to:
  /// **'Your note'**
  String get submissionNote;

  /// No description provided for @submissionNoteHint.
  ///
  /// In en, this message translates to:
  /// **'Optional short answer or notes…'**
  String get submissionNoteHint;

  /// No description provided for @saveSubmissionNote.
  ///
  /// In en, this message translates to:
  /// **'Save note'**
  String get saveSubmissionNote;

  /// No description provided for @yourScore.
  ///
  /// In en, this message translates to:
  /// **'Your score: {score}'**
  String yourScore(String score);

  /// No description provided for @teacherFeedback.
  ///
  /// In en, this message translates to:
  /// **'Teacher feedback'**
  String get teacherFeedback;

  /// No description provided for @gradingManualBadge.
  ///
  /// In en, this message translates to:
  /// **'Graded assignment'**
  String get gradingManualBadge;

  /// No description provided for @gradeStudent.
  ///
  /// In en, this message translates to:
  /// **'Grade'**
  String get gradeStudent;

  /// No description provided for @scoreLabel.
  ///
  /// In en, this message translates to:
  /// **'Score'**
  String get scoreLabel;

  /// No description provided for @maxScoreLabel.
  ///
  /// In en, this message translates to:
  /// **'Max {max}'**
  String maxScoreLabel(String max);

  /// No description provided for @feedbackLabel.
  ///
  /// In en, this message translates to:
  /// **'Feedback'**
  String get feedbackLabel;

  /// No description provided for @saveGrade.
  ///
  /// In en, this message translates to:
  /// **'Save grade'**
  String get saveGrade;

  /// No description provided for @notGradedYet.
  ///
  /// In en, this message translates to:
  /// **'Not graded yet'**
  String get notGradedYet;

  /// No description provided for @scoreOutOf.
  ///
  /// In en, this message translates to:
  /// **'{score} / {max}'**
  String scoreOutOf(String score, String max);

  /// No description provided for @searchHint.
  ///
  /// In en, this message translates to:
  /// **'Search…'**
  String get searchHint;

  /// No description provided for @searchStudents.
  ///
  /// In en, this message translates to:
  /// **'Search students'**
  String get searchStudents;

  /// No description provided for @studentStatus.
  ///
  /// In en, this message translates to:
  /// **'Student status'**
  String get studentStatus;

  /// No description provided for @finishedOfTotal.
  ///
  /// In en, this message translates to:
  /// **'{done} of {total} finished'**
  String finishedOfTotal(int done, int total);

  /// No description provided for @upcomingSessions.
  ///
  /// In en, this message translates to:
  /// **'Upcoming sessions'**
  String get upcomingSessions;

  /// No description provided for @noUpcomingSessions.
  ///
  /// In en, this message translates to:
  /// **'No upcoming sessions'**
  String get noUpcomingSessions;

  /// No description provided for @filterClass.
  ///
  /// In en, this message translates to:
  /// **'Class'**
  String get filterClass;

  /// No description provided for @filterWholeClass.
  ///
  /// In en, this message translates to:
  /// **'{name} (all sections)'**
  String filterWholeClass(String name);

  /// No description provided for @dayView.
  ///
  /// In en, this message translates to:
  /// **'Day'**
  String get dayView;

  /// No description provided for @assignmentsSection.
  ///
  /// In en, this message translates to:
  /// **'Assignments'**
  String get assignmentsSection;

  /// No description provided for @testsSection.
  ///
  /// In en, this message translates to:
  /// **'Tests'**
  String get testsSection;

  /// No description provided for @noAssignmentsInRange.
  ///
  /// In en, this message translates to:
  /// **'Nothing due in this period'**
  String get noAssignmentsInRange;

  /// No description provided for @noHomeworkInRange.
  ///
  /// In en, this message translates to:
  /// **'No assignments due'**
  String get noHomeworkInRange;

  /// No description provided for @noTestsInRange.
  ///
  /// In en, this message translates to:
  /// **'No tests due'**
  String get noTestsInRange;

  /// No description provided for @expectedMinutes.
  ///
  /// In en, this message translates to:
  /// **'Expected time (minutes)'**
  String get expectedMinutes;

  /// No description provided for @expectedMinutesHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 30'**
  String get expectedMinutesHint;

  /// No description provided for @expectedTimeLabel.
  ///
  /// In en, this message translates to:
  /// **'About {time}'**
  String expectedTimeLabel(String time);

  /// No description provided for @totalExpectedTime.
  ///
  /// In en, this message translates to:
  /// **'Total ~ {time}'**
  String totalExpectedTime(String time);

  /// No description provided for @steps.
  ///
  /// In en, this message translates to:
  /// **'Steps'**
  String get steps;

  /// No description provided for @addStep.
  ///
  /// In en, this message translates to:
  /// **'Add step'**
  String get addStep;

  /// No description provided for @editStep.
  ///
  /// In en, this message translates to:
  /// **'Edit step'**
  String get editStep;

  /// No description provided for @stepHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Watch the video about Hooke\'s Law'**
  String get stepHint;

  /// No description provided for @noSteps.
  ///
  /// In en, this message translates to:
  /// **'No steps yet'**
  String get noSteps;

  /// No description provided for @cannotPreviewFile.
  ///
  /// In en, this message translates to:
  /// **'Preview not available for this file type'**
  String get cannotPreviewFile;

  /// No description provided for @mediaLoadFailed.
  ///
  /// In en, this message translates to:
  /// **'Couldn’t load media'**
  String get mediaLoadFailed;

  /// No description provided for @autoQuiz.
  ///
  /// In en, this message translates to:
  /// **'Auto-graded'**
  String get autoQuiz;

  /// No description provided for @autoQuizHint.
  ///
  /// In en, this message translates to:
  /// **'Multiple choice & true/false - scored on submit'**
  String get autoQuizHint;

  /// No description provided for @quizQuestions.
  ///
  /// In en, this message translates to:
  /// **'Quiz questions'**
  String get quizQuestions;

  /// No description provided for @addMcq.
  ///
  /// In en, this message translates to:
  /// **'Add multiple choice'**
  String get addMcq;

  /// No description provided for @addTrueFalse.
  ///
  /// In en, this message translates to:
  /// **'Add true/false'**
  String get addTrueFalse;

  /// No description provided for @questionPrompt.
  ///
  /// In en, this message translates to:
  /// **'Question'**
  String get questionPrompt;

  /// No description provided for @optionLabel.
  ///
  /// In en, this message translates to:
  /// **'Option {n}'**
  String optionLabel(int n);

  /// No description provided for @correctOption.
  ///
  /// In en, this message translates to:
  /// **'Correct answer'**
  String get correctOption;

  /// No description provided for @points.
  ///
  /// In en, this message translates to:
  /// **'Points'**
  String get points;

  /// No description provided for @submitQuiz.
  ///
  /// In en, this message translates to:
  /// **'Submit quiz'**
  String get submitQuiz;

  /// No description provided for @submitRetry.
  ///
  /// In en, this message translates to:
  /// **'Submit retry'**
  String get submitRetry;

  /// No description provided for @quizSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Quiz submitted'**
  String get quizSubmitted;

  /// No description provided for @autoGradedBadge.
  ///
  /// In en, this message translates to:
  /// **'Auto-graded'**
  String get autoGradedBadge;

  /// No description provided for @quizMaxRetries.
  ///
  /// In en, this message translates to:
  /// **'Allowed retries'**
  String get quizMaxRetries;

  /// No description provided for @quizMaxRetriesHint.
  ///
  /// In en, this message translates to:
  /// **'Extra attempts after the first (0 = one try only)'**
  String get quizMaxRetriesHint;

  /// No description provided for @quizRetriesLabel.
  ///
  /// In en, this message translates to:
  /// **'{n} retries'**
  String quizRetriesLabel(int n);

  /// No description provided for @quizAttemptStatus.
  ///
  /// In en, this message translates to:
  /// **'Attempt {used} of {total}'**
  String quizAttemptStatus(int used, int total);

  /// No description provided for @retryQuiz.
  ///
  /// In en, this message translates to:
  /// **'Try again ({n} left)'**
  String retryQuiz(int n);

  /// No description provided for @yourAnswer.
  ///
  /// In en, this message translates to:
  /// **'Your answer'**
  String get yourAnswer;

  /// No description provided for @correctAnswer.
  ///
  /// In en, this message translates to:
  /// **'Correct'**
  String get correctAnswer;

  /// No description provided for @incorrectAnswer.
  ///
  /// In en, this message translates to:
  /// **'Incorrect'**
  String get incorrectAnswer;

  /// No description provided for @noQuestionsYet.
  ///
  /// In en, this message translates to:
  /// **'No quiz questions yet'**
  String get noQuestionsYet;

  /// No description provided for @trueLabel.
  ///
  /// In en, this message translates to:
  /// **'True'**
  String get trueLabel;

  /// No description provided for @falseLabel.
  ///
  /// In en, this message translates to:
  /// **'False'**
  String get falseLabel;

  /// No description provided for @offlineBanner.
  ///
  /// In en, this message translates to:
  /// **'You’re offline - showing saved data. Pull to refresh when back online.'**
  String get offlineBanner;

  /// No description provided for @timetableScope.
  ///
  /// In en, this message translates to:
  /// **'Show'**
  String get timetableScope;

  /// No description provided for @myTeachingSessions.
  ///
  /// In en, this message translates to:
  /// **'My teaching sessions'**
  String get myTeachingSessions;

  /// No description provided for @sectionTimetable.
  ///
  /// In en, this message translates to:
  /// **'{section} - full timetable'**
  String sectionTimetable(String section);

  /// No description provided for @prevWeek.
  ///
  /// In en, this message translates to:
  /// **'Previous week'**
  String get prevWeek;

  /// No description provided for @nextWeek.
  ///
  /// In en, this message translates to:
  /// **'Next week'**
  String get nextWeek;

  /// No description provided for @room.
  ///
  /// In en, this message translates to:
  /// **'Room'**
  String get room;

  /// No description provided for @noSessionsThisWeek.
  ///
  /// In en, this message translates to:
  /// **'No sessions this week'**
  String get noSessionsThisWeek;

  /// No description provided for @viewDay.
  ///
  /// In en, this message translates to:
  /// **'Day'**
  String get viewDay;

  /// No description provided for @viewWeek.
  ///
  /// In en, this message translates to:
  /// **'Week'**
  String get viewWeek;

  /// No description provided for @filters.
  ///
  /// In en, this message translates to:
  /// **'Filters'**
  String get filters;

  /// No description provided for @filterView.
  ///
  /// In en, this message translates to:
  /// **'View'**
  String get filterView;

  /// No description provided for @filterUnfinishedOnly.
  ///
  /// In en, this message translates to:
  /// **'Unfinished only'**
  String get filterUnfinishedOnly;

  /// No description provided for @filterUnfinishedOnlyHint.
  ///
  /// In en, this message translates to:
  /// **'Hide assignments you’ve already marked done'**
  String get filterUnfinishedOnlyHint;

  /// No description provided for @resetFilters.
  ///
  /// In en, this message translates to:
  /// **'Reset'**
  String get resetFilters;

  /// No description provided for @applyFilters.
  ///
  /// In en, this message translates to:
  /// **'Apply'**
  String get applyFilters;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en', 'fr'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
    case 'fr':
      return AppLocalizationsFr();
  }

  throw FlutterError(
      'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
      'an issue with the localizations generation tool. Please file an issue '
      'on GitHub with a reproducible sample app and the gen-l10n configuration '
      'that was used.');
}
