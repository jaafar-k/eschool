/** Class access: homeroom teacher OR any course teacher on that class. */
export function teacherOwnsClassOrCourse(teacherId: string) {
  return {
    OR: [
      { teacherId },
      { courses: { some: { teacherId } } },
    ],
  };
}
