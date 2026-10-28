// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for French (`fr`).
class AppLocalizationsFr extends AppLocalizations {
  AppLocalizationsFr([String locale = 'fr']) : super(locale);

  @override
  String get appTitle => 'eSchool';

  @override
  String get loginSubtitle =>
      'Actualités scolaires simples pour familles et enseignants';

  @override
  String get email => 'E-mail';

  @override
  String get password => 'Mot de passe';

  @override
  String get signIn => 'Se connecter';

  @override
  String get pleaseWait => 'Patientez…';

  @override
  String get signOut => 'Déconnexion';

  @override
  String get settings => 'Paramètres';

  @override
  String get settingsPreferences => 'Préférences';

  @override
  String get language => 'Langue';

  @override
  String get themeAppearance => 'Apparence';

  @override
  String get themeLight => 'Clair';

  @override
  String get themeDark => 'Sombre';

  @override
  String get themeSystem => 'Système';

  @override
  String get fontSizeTitle => 'Taille du texte';

  @override
  String get fontSizeSmall => 'Petite';

  @override
  String get fontSizeMedium => 'Moyenne';

  @override
  String get fontSizeLarge => 'Grande';

  @override
  String get fontSizeVeryLarge => 'Très grande';

  @override
  String hiUser(String name) {
    return '$name';
  }

  @override
  String get studentSubtitle => 'Voici ce qui arrive';

  @override
  String get parentSubtitle => 'Suivez l\'école de votre enfant';

  @override
  String get tabDashboard => 'Accueil';

  @override
  String get tabHomework => 'Devoirs';

  @override
  String get tabCourses => 'Cours';

  @override
  String get tabTimetable => 'Emploi du temps';

  @override
  String get tabMessages => 'Messages';

  @override
  String get tabMore => 'Plus';

  @override
  String get viewAll => 'Tout voir';

  @override
  String get setPhoto => 'Photo';

  @override
  String get menu => 'Menu';

  @override
  String get uncategorizedGrades => 'Non classées';

  @override
  String get scheduleTitle => 'Emploi du temps';

  @override
  String get coursesTitle => 'Vos cours';

  @override
  String get coursesSubtitle =>
      'Touchez un cours pour voir les chapitres et le travail restant';

  @override
  String get teacherQuickActions => 'Actions rapides';

  @override
  String get addHomework => 'Ajouter un devoir';

  @override
  String get addTest => 'Créer un test';

  @override
  String get editTest => 'Modifier le test';

  @override
  String get testTitleHint => 'Titre du test';

  @override
  String get gradingModeLabel => 'Notation';

  @override
  String get gradingManual => 'Note manuelle';

  @override
  String get manualTestHint =>
      'Les élèves remettent un travail ; vous le notez dans l’app';

  @override
  String get addOption => 'Ajouter une option';

  @override
  String get removeOption => 'Supprimer l’option';

  @override
  String get questionType => 'Type de question';

  @override
  String get questionTypeMc => 'Choix multiple';

  @override
  String get questionTypeTrueFalse => 'Vrai / faux';

  @override
  String get markCorrectHint =>
      'Touchez le cercle pour marquer la bonne réponse';

  @override
  String get deleteQuestion => 'Supprimer la question';

  @override
  String get testSaved => 'Test enregistré';

  @override
  String get unsavedChangesTitle => 'Modifications non enregistrées';

  @override
  String get unsavedChangesMessage =>
      'Enregistrez vos modifications avant de quitter, ou ignorez-les.';

  @override
  String get discard => 'Ignorer';

  @override
  String get needTestTitle => 'Saisissez un titre de test';

  @override
  String get needQuizQuestions => 'Ajoutez au moins une question';

  @override
  String get needTwoOptions =>
      'Chaque question nécessite au moins deux réponses';

  @override
  String get needCorrectAnswer =>
      'Marquez la bonne réponse pour chaque question';

  @override
  String questionNeedsPrompt(int n) {
    return 'Saisissez l’énoncé de la question $n';
  }

  @override
  String get comingUp => 'À venir pour vos classes';

  @override
  String get myClasses => 'Mes classes';

  @override
  String studentsCount(int count) {
    return '$count élèves';
  }

  @override
  String get students => 'Élèves';

  @override
  String get progress => 'Progression';

  @override
  String get grades => 'Notes';

  @override
  String get semester => 'Semestre';

  @override
  String get done => 'Fait';

  @override
  String get notDone => 'À faire';

  @override
  String get addGrade => 'Ajouter une note';

  @override
  String get subject => 'Matière';

  @override
  String get score => 'Score';

  @override
  String get letter => 'Lettre';

  @override
  String get save => 'Enregistrer';

  @override
  String get title => 'Titre';

  @override
  String get noStudents => 'Aucun élève inscrit';

  @override
  String get noAssignments => 'Pas encore de devoirs';

  @override
  String get noGrades => 'Pas encore de notes';

  @override
  String get adminWebOnly => 'Les admins utilisent le panneau web.';

  @override
  String get child => 'Enfant';

  @override
  String get nothingDue => 'Rien à venir bientôt';

  @override
  String get week => 'Semaine';

  @override
  String get month => 'Mois';

  @override
  String get today => 'Aujourd\'hui';

  @override
  String get tomorrow => 'Demain';

  @override
  String get thisWeek => 'Cette semaine';

  @override
  String get thisWeekTitle => 'Cette semaine';

  @override
  String get upcomingTests => 'Tests à venir';

  @override
  String dueTomorrowDated(String date) {
    return 'Pour demain ($date)';
  }

  @override
  String tomorrowsScheduleDated(String date) {
    return 'Emploi du temps demain ($date)';
  }

  @override
  String get nothingToShow => 'Rien à afficher pour l\'instant';

  @override
  String get nothingDueTomorrow => 'Rien pour demain';

  @override
  String get noTestsTomorrow => 'Pas de tests demain';

  @override
  String get noHomeworkThisWeek => 'Pas de devoirs cette semaine';

  @override
  String get noTestsThisWeek => 'Pas de tests cette semaine';

  @override
  String get noSessionsTomorrow => 'Pas de cours demain';

  @override
  String get noOtherHomeworkThisWeek => 'Pas d\'autres devoirs cette semaine';

  @override
  String get noUpcomingTests => 'Pas de tests à venir';

  @override
  String dueLabel(String date) {
    return 'Pour le $date';
  }

  @override
  String get dashboardTitle => 'Tableau de bord';

  @override
  String get summaryHomework => 'Devoirs à venir';

  @override
  String get summaryUnfinished => 'Non terminés';

  @override
  String get summaryTests => 'Tests à venir';

  @override
  String get summaryClasses => 'Mes classes';

  @override
  String get summaryCourses => 'Cours';

  @override
  String get tomorrowHighlight => 'Pour demain';

  @override
  String get allHomework => 'Tous les devoirs à venir';

  @override
  String get filterStatus => 'Statut';

  @override
  String get filterCourse => 'Cours';

  @override
  String get filterDate => 'À partir du';

  @override
  String get filterAll => 'Tous';

  @override
  String get filterFinished => 'Terminés';

  @override
  String get filterUnfinished => 'Non terminés';

  @override
  String get pickDate => 'Choisir une date';

  @override
  String get noSessionsToday => 'Aucune séance ce jour';

  @override
  String get noCourses => 'Aucun cours assigné';

  @override
  String get teacherLabel => 'Enseignant';

  @override
  String chaptersCount(int count) {
    return '$count chapitres';
  }

  @override
  String get chapters => 'Chapitres';

  @override
  String get noChapters => 'Pas encore de chapitres';

  @override
  String lessonsCount(int count) {
    return '$count leçons';
  }

  @override
  String get noLessons => 'Pas encore de leçons dans ce chapitre';

  @override
  String get unfinishedWork => 'Devoirs non terminés';

  @override
  String get courseHomework => 'Tous les devoirs';

  @override
  String courseHomeworkTitle(String course) {
    return 'Devoirs · $course';
  }

  @override
  String unfinishedCount(int count) {
    return '$count non terminés';
  }

  @override
  String get announcements => 'Annonces';

  @override
  String get noAnnouncements => 'Aucune annonce';

  @override
  String get attendance => 'Présences';

  @override
  String get noAttendance => 'Pas encore de présences';

  @override
  String get takeAttendance => 'Faire l\'appel';

  @override
  String get saveAttendance => 'Enregistrer';

  @override
  String get attendanceSaved => 'Présences enregistrées';

  @override
  String get attendanceEmptyRoster => 'Aucun élève dans cette classe';

  @override
  String get attendanceSetAll => 'Tout définir';

  @override
  String get attendancePresent => 'Présent';

  @override
  String get attendanceAbsent => 'Absent';

  @override
  String get attendanceLate => 'En retard';

  @override
  String get attendanceExcused => 'Excusé';

  @override
  String get classLabel => 'Classe';

  @override
  String get courseLabel => 'Cours';

  @override
  String get sectionLabel => 'Section';

  @override
  String get dueDate => 'Échéance';

  @override
  String get messages => 'Messages';

  @override
  String get messagesSubtitle => 'Discutez avec camarades et enseignants';

  @override
  String get newMessage => 'Nouveau message';

  @override
  String get noConversations => 'Pas encore de conversations';

  @override
  String get noMessagesYet => 'Dites bonjour pour commencer';

  @override
  String get noContacts => 'Aucun contact disponible';

  @override
  String get searchContacts => 'Rechercher des contacts';

  @override
  String get messageHint => 'Écrire un message…';

  @override
  String get contactClassmate => 'Camarade';

  @override
  String get contactTeacher => 'Enseignant';

  @override
  String get contactHomeroom => 'Professeur principal';

  @override
  String get contactStudent => 'Élève';

  @override
  String get attachments => 'Pièces jointes';

  @override
  String get noAttachments => 'Aucune pièce jointe';

  @override
  String get uploadAttachment => 'Téléverser';

  @override
  String fileSaved(String path) {
    return 'Enregistré dans $path';
  }

  @override
  String get comments => 'Commentaires';

  @override
  String get noComments => 'Aucun commentaire';

  @override
  String get commentHint => 'Ajouter un commentaire…';

  @override
  String get loadMore => 'Charger plus';

  @override
  String get editLesson => 'Modifier la leçon';

  @override
  String get editChapter => 'Modifier le chapitre';

  @override
  String get addChapter => 'Ajouter un chapitre';

  @override
  String get addLesson => 'Ajouter une leçon';

  @override
  String get chapterTitleHint => 'Titre du chapitre';

  @override
  String get lessonTitleHint => 'Titre de la leçon';

  @override
  String get sectionsLabel => 'Sections';

  @override
  String get addSection => 'Ajouter une section';

  @override
  String get allSectionsSelected => 'Toutes les sections';

  @override
  String addedToSections(int count) {
    return 'Lié à $count sections';
  }

  @override
  String get editAssignment => 'Modifier le devoir';

  @override
  String get lesson => 'Leçon';

  @override
  String get assignment => 'Devoir';

  @override
  String get descriptionLabel => 'Description';

  @override
  String get noDescription => 'Pas de description';

  @override
  String get cancel => 'Annuler';

  @override
  String get markDone => 'Marquer terminé';

  @override
  String get submitForGrading => 'Remettre pour notation';

  @override
  String get mySubmission => 'Ma remise';

  @override
  String get submissionNote => 'Votre note';

  @override
  String get submissionNoteHint => 'Réponse courte ou notes (facultatif)…';

  @override
  String get saveSubmissionNote => 'Enregistrer la note';

  @override
  String yourScore(String score) {
    return 'Votre note : $score';
  }

  @override
  String get teacherFeedback => 'Commentaire du professeur';

  @override
  String get gradingManualBadge => 'Devoir noté';

  @override
  String get gradeStudent => 'Noter';

  @override
  String get scoreLabel => 'Note';

  @override
  String maxScoreLabel(String max) {
    return 'Max $max';
  }

  @override
  String get feedbackLabel => 'Commentaire';

  @override
  String get saveGrade => 'Enregistrer la note';

  @override
  String get notGradedYet => 'Pas encore noté';

  @override
  String scoreOutOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String get searchHint => 'Rechercher…';

  @override
  String get searchStudents => 'Rechercher des élèves';

  @override
  String get studentStatus => 'Statut des élèves';

  @override
  String finishedOfTotal(int done, int total) {
    return '$done sur $total terminés';
  }

  @override
  String get upcomingSessions => 'Séances à venir';

  @override
  String get noUpcomingSessions => 'Aucune séance à venir';

  @override
  String get filterClass => 'Classe';

  @override
  String filterWholeClass(String name) {
    return '$name (toutes les sections)';
  }

  @override
  String get dayView => 'Jour';

  @override
  String get assignmentsSection => 'Devoirs';

  @override
  String get testsSection => 'Contrôles';

  @override
  String get noAssignmentsInRange => 'Rien à rendre sur cette période';

  @override
  String get noHomeworkInRange => 'Aucun devoir à rendre';

  @override
  String get noTestsInRange => 'Aucun contrôle';

  @override
  String get expectedMinutes => 'Temps prévu (minutes)';

  @override
  String get expectedMinutesHint => 'ex. 30';

  @override
  String expectedTimeLabel(String time) {
    return 'Environ $time';
  }

  @override
  String totalExpectedTime(String time) {
    return 'Total ~ $time';
  }

  @override
  String get steps => 'Étapes';

  @override
  String get addStep => 'Ajouter une étape';

  @override
  String get editStep => 'Modifier l\'étape';

  @override
  String get stepHint => 'ex. Regarder la vidéo sur la loi de Hooke';

  @override
  String get noSteps => 'Aucune étape';

  @override
  String get cannotPreviewFile => 'Aperçu indisponible pour ce type de fichier';

  @override
  String get mediaLoadFailed => 'Impossible de charger le média';

  @override
  String get autoQuiz => 'Quiz auto-noté';

  @override
  String get autoQuizHint => 'QCM et vrai/faux - noté à la remise';

  @override
  String get quizQuestions => 'Questions du quiz';

  @override
  String get addMcq => 'Ajouter QCM';

  @override
  String get addTrueFalse => 'Ajouter vrai/faux';

  @override
  String get questionPrompt => 'Question';

  @override
  String optionLabel(int n) {
    return 'Option $n';
  }

  @override
  String get correctOption => 'Bonne réponse';

  @override
  String get points => 'Points';

  @override
  String get submitQuiz => 'Remettre le quiz';

  @override
  String get submitRetry => 'Remettre la nouvelle tentative';

  @override
  String get quizSubmitted => 'Quiz remis';

  @override
  String get autoGradedBadge => 'Quiz auto-noté';

  @override
  String get quizMaxRetries => 'Tentatives supplémentaires';

  @override
  String get quizMaxRetriesHint =>
      'Essais après le premier (0 = un seul essai)';

  @override
  String quizRetriesLabel(int n) {
    return '$n nouvelles tentatives';
  }

  @override
  String quizAttemptStatus(int used, int total) {
    return 'Tentative $used sur $total';
  }

  @override
  String retryQuiz(int n) {
    return 'Réessayer ($n restantes)';
  }

  @override
  String get yourAnswer => 'Votre réponse';

  @override
  String get correctAnswer => 'Correct';

  @override
  String get incorrectAnswer => 'Incorrect';

  @override
  String get noQuestionsYet => 'Aucune question pour l\'instant';

  @override
  String get trueLabel => 'Vrai';

  @override
  String get falseLabel => 'Faux';

  @override
  String get offlineBanner =>
      'Hors ligne - données enregistrées affichées. Tirez pour actualiser une fois reconnecté.';

  @override
  String get timetableScope => 'Afficher';

  @override
  String get myTeachingSessions => 'Mes séances d’enseignement';

  @override
  String sectionTimetable(String section) {
    return '$section - emploi du temps complet';
  }

  @override
  String get prevWeek => 'Semaine précédente';

  @override
  String get nextWeek => 'Semaine suivante';

  @override
  String get room => 'Salle';

  @override
  String get noSessionsThisWeek => 'Aucune séance cette semaine';

  @override
  String get viewDay => 'Jour';

  @override
  String get viewWeek => 'Semaine';

  @override
  String get filters => 'Filtres';

  @override
  String get filterView => 'Affichage';

  @override
  String get filterUnfinishedOnly => 'Non terminés seulement';

  @override
  String get filterUnfinishedOnlyHint =>
      'Masquer les devoirs déjà marqués comme faits';

  @override
  String get resetFilters => 'Réinitialiser';

  @override
  String get applyFilters => 'Appliquer';
}
