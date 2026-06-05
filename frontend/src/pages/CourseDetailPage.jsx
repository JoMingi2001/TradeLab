import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { buildVideoSrc, canPlayLocalVideo } from "../video";
import BottomNav from "../components/BottomNav.jsx";

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const lastWatchRef = useRef({
  lessonId: null,
  watchedSeconds: 0,
  durationSeconds: 0,
  completed: false,
  });

  const [user, setUser] = useState(null);
  const [course, setCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [status, setStatus] = useState({
    loading: true,
    error: "",
    message: "",
    submitting: false,
  });

  async function loadData() {
    const [meResponse, courseResponse, lessonsResponse, enrollmentsResponse] =
      await Promise.all([
        api.get("/auth/me"),
        api.get(`/courses/${courseId}`),
        api.get(`/courses/${courseId}/lessons`),
        api.get("/enrollments/me").catch(() => ({ data: { enrollments: [] } })),
      ]);

    setUser(meResponse.data.user);
    setCourse(courseResponse.data.course);
    setLessons(lessonsResponse.data.lessons || []);
    setEnrollments(enrollmentsResponse.data.enrollments || []);
  }

  useEffect(() => {
    async function init() {
      try {
        await loadData();
        setStatus({ loading: false, error: "", message: "", submitting: false });
      } catch (error) {
        if (error.response?.status === 401) {
          navigate("/login");
          return;
        }

        setStatus({
          loading: false,
          error: error.response?.data?.message || "Failed to load course.",
          message: "",
          submitting: false,
        });
      }
    }

    init();
  }, [courseId, navigate]);

  useEffect(() => {
    return () => {
      const data = lastWatchRef.current;

      if (data.lessonId && data.watchedSeconds > 0) {
        api.patch(`/courses/${courseId}/progress`, data).catch(() => {});
      }
    };
  }, [courseId]);

  function getEnrollmentCourseId(enrollment) {
    if (!enrollment?.course) return null;
    if (typeof enrollment.course === "string") return enrollment.course;
    return enrollment.course.id || enrollment.course._id || null;
  }

  const currentEnrollment = useMemo(() => {
    return enrollments.find(
      (enrollment) => String(getEnrollmentCourseId(enrollment)) === String(courseId)
    );
  }, [courseId, enrollments]);

  const enrolled = Boolean(currentEnrollment);
  const progressPercent = Math.round(Number(currentEnrollment?.progressPercent || 0));

  async function saveProgress(nextProgress) {
    if (!enrolled) return;

    const roundedProgress = Math.max(0, Math.min(100, Math.round(nextProgress)));

    if (roundedProgress <= lastSavedProgressRef.current) return;
    if (roundedProgress - lastSavedProgressRef.current < 2 && roundedProgress < 100) return;

    lastSavedProgressRef.current = roundedProgress;

    try {
      await api.patch(`/courses/${courseId}/progress`, {
        progressPercent: roundedProgress,
      });

      setEnrollments((prev) =>
        prev.map((enrollment) => {
          if (String(getEnrollmentCourseId(enrollment)) !== String(courseId)) {
            return enrollment;
          }

          return {
            ...enrollment,
            progressPercent: Math.max(
              Number(enrollment.progressPercent || 0),
              roundedProgress
            ),
            status: roundedProgress >= 100 ? "COMPLETED" : enrollment.status,
          };
        })
      );
    } catch {
      // Progress save failure should not stop video playback.
    }
  }

  function handleVideoProgress(event, lesson) {
    if (!lessons.length) return;

    const video = event.currentTarget;
    const current = Number(video.currentTime || 0);
    const duration = Number(video.duration || lesson?.video?.durationSeconds || 0);

    if (!duration || duration <= 0) return;

    const lessonIndex = lessons.findIndex(
      (item) => String(item.id || item._id) === String(lesson.id || lesson._id)
    );

    if (lessonIndex < 0) return;

    const lessonWeight = 100 / lessons.length;
    const completedBeforeThisLesson = lessonIndex * lessonWeight;
    const currentLessonProgress = Math.min(current / duration, 1) * lessonWeight;
    const nextProgress = completedBeforeThisLesson + currentLessonProgress;

    saveProgress(nextProgress);
  }

  async function enroll() {
    setStatus((prev) => ({ ...prev, error: "", message: "", submitting: true }));

    try {
      const response = await api.post(`/courses/${courseId}/enroll`);
      await loadData();
      setStatus({
        loading: false,
        error: "",
        message: response.data.message || "Enrolled successfully.",
        submitting: false,
      });
    } catch (error) {
      setStatus({
        loading: false,
        error: error.response?.data?.message || "Enrollment failed.",
        message: "",
        submitting: false,
      });
    }
  }

  async function unenroll() {
    const confirmed = window.confirm(
      "Do you want to unenroll from this course? You can enroll again later if the course is still available."
    );

    if (!confirmed) return;

    setStatus((prev) => ({ ...prev, error: "", message: "", submitting: true }));

    try {
      const response = await api.delete(`/courses/${courseId}/enroll`);
      await loadData();
      lastSavedProgressRef.current = 0;
      setStatus({
        loading: false,
        error: "",
        message: response.data.message || "Unenrolled successfully.",
        submitting: false,
      });
    } catch (error) {
      setStatus({
        loading: false,
        error: error.response?.data?.message || "Unenrollment failed.",
        message: "",
        submitting: false,
      });
    }
  }

  if (status.loading) {
    return (
      <main className="dashboard-shell with-bottom-nav">
        <p>Loading course...</p>
      </main>
    );
  }

  if (status.error && !course) {
    return (
      <main className="dashboard-shell with-bottom-nav">
        <p className="error">{status.error}</p>
        <Link className="secondary-button link-button" to="/courses">
          Back to courses
        </Link>
        <BottomNav user={user} />
      </main>
    );
  }

  return (
    <main className="dashboard-shell with-bottom-nav">
      <nav className="dashboard-nav">
        <div>
          <span className="brand-badge">TradeLab</span>
          <h1>{course?.title}</h1>
          <p className="dashboard-subtitle">{course?.description}</p>
        </div>

        <div className="user-pill">
          {user?.displayName || user?.name || "User"}
        </div>
      </nav>

      {status.message && <p className="success">{status.message}</p>}
      {status.error && <p className="error">{status.error}</p>}

      <section className="dashboard-grid">
        <article className="dashboard-card wide">
          <p className="eyebrow">Course information</p>
          <h3>{course?.title}</h3>
          <p>{course?.description}</p>

          <p className="muted-text">
            Instructor: {course?.instructor?.name || "Unknown"}
          </p>
          <p className="muted-text">Level: {course?.level || "-"}</p>

          <div className="tag-row">
            {(course?.tags || []).map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </div>

          {enrolled && (
            <div className="course-progress-box">
              <div className="course-progress-header">
                <strong>Course Progress: {progressPercent}%</strong>
              </div>
              <div className="course-progress-bar">
                <div
                  className="course-progress-fill"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="action-row">
            <Link className="secondary-button link-button" to="/courses">
              Back to Courses
            </Link>

            {user?.role === "USER" ? (
              enrolled ? (
                <button
                  type="button"
                  className="danger-button"
                  onClick={unenroll}
                  disabled={status.submitting}
                >
                  {status.submitting ? "Processing..." : "Unenroll from this course"}
                </button>
              ) : (
                <button onClick={enroll} disabled={status.submitting}>
                  {status.submitting ? "Processing..." : "Enroll in this course"}
                </button>
              )
            ) : (
              <button disabled>Users only</button>
            )}
          </div>
        </article>

        <article className="dashboard-card wide">
          <p className="eyebrow">Lessons</p>
          <h3>Course lessons</h3>

          {!enrolled && user?.role === "USER" && (
            <p className="muted-text">
              Enroll in this course to track your video progress.
            </p>
          )}

          <div className="lesson-list">
            {lessons.length === 0 ? (
              <p>No lessons yet.</p>
            ) : (
              lessons.map((lesson) => {
                const videoSrc = canPlayLocalVideo(lesson)
                  ? buildVideoSrc(lesson.video.path)
                  : null;

                return (
                  <div className="lesson-card" key={lesson.id || lesson._id}>
                    <div>
                      <p className="eyebrow">Lesson {lesson.order}</p>
                      <h3>{lesson.title}</h3>
                      <p>{lesson.summary}</p>
                      <p className="muted-text">{lesson.contentMarkdown}</p>
                    </div>

                    {videoSrc ? (
                      <video
                        className="lesson-video"
                        controls
                        src={videoSrc}
                        onLoadedMetadata={(event) => {
                          const lessonId = lesson.id || lesson._id;
                          const savedProgress = currentEnrollment?.lessonProgress?.find(
                            (item) => String(item.lessonId) === String(lessonId)
                          );

                          const savedTime = Number(savedProgress?.watchedSeconds || 0);
                          const duration = Number(event.currentTarget.duration || 0);

                          if (savedTime > 0 && duration > 0 && savedTime < duration - 2) {
                            event.currentTarget.currentTime = savedTime;
                          }
                        }}
                        onTimeUpdate={(event) => {
                          const video = event.currentTarget;

                          lastWatchRef.current = {
                            lessonId: lesson.id || lesson._id,
                            watchedSeconds: video.currentTime,
                            durationSeconds: video.duration || lesson.video?.durationSeconds || 0,
                            completed: false,
                          };

                          handleVideoProgress(event, lesson);
                        }}
                        onEnded={async (event) => {
                          const video = event.currentTarget;

                          const payload = {
                            lessonId: lesson.id || lesson._id,
                            watchedSeconds: video.duration || video.currentTime,
                            durationSeconds: video.duration || lesson.video?.durationSeconds || 0,
                            completed: true,
                          };

                          lastWatchRef.current = payload;

                          try {
                            await api.patch(`/courses/${courseId}/progress`, payload);
                            await loadData();
                          } catch {
                            // ignore
                          }
                        }}
                      />
                    ) : (
                      <div className="video-placeholder">
                        No uploaded video for this lesson.
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </article>
      </section>

      <BottomNav user={user} />
    </main>
  );
}