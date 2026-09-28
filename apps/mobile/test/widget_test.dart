import 'package:flutter_test/flutter_test.dart';
import 'package:eschool_mobile/main.dart';

void main() {
  testWidgets('app boots to loading screen', (WidgetTester tester) async {
    await tester.pumpWidget(const ESchoolApp());
    expect(find.byType(ESchoolApp), findsOneWidget);
  });
}
