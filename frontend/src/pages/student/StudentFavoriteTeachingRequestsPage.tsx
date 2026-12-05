import { Link } from 'react-router-dom';
import { FavoriteTutorResults } from '../../components/student/FavoriteTutorResults';
import '../../components/recommendation/recommendation.css';

export function StudentFavoriteTeachingRequestsPage() {
  return (
    <div className="rec-layout student-rec-layout student-favorites-page">
      <header className="tutor-page-heading">
        <div>
          <h1>Yêu cầu đã quan tâm</h1>
        </div>
        <Link className="student-button secondary" to="/student/teaching-requests">
          ← Tìm kiếm gia sư
        </Link>
      </header>
      <FavoriteTutorResults />
    </div>
  );
}
