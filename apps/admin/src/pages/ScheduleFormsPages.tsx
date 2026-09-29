import { Navigate, useParams } from 'react-router-dom';

/** Legacy route: opens the calendar with the "Add session" dialog. */
export function ScheduleCreatePage() {
  return <Navigate to="/schedule?add=lesson" replace />;
}

/** Legacy route: opens the calendar on the session's week with its edit dialog. */
export function ScheduleEditPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Navigate
      to={id ? `/schedule?session=${encodeURIComponent(id)}` : '/schedule'}
      replace
    />
  );
}
