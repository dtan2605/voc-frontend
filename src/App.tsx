import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'

const AuthPage = lazy(() => import('./pages/auth/AuthPage'))
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const HomePage = lazy(() => import('./pages/dashboard/HomePage'))
const LearningPage = lazy(() => import('./pages/learning/LearningPage'))
const ReviewPage = lazy(() => import('./pages/learning/ReviewPage'))
const BandsPage = lazy(() => import('./pages/vocabulary/BandsPage'))
const TopicsPage = lazy(() => import('./pages/vocabulary/TopicsPage'))
const VocabularyDetailPage = lazy(() => import('./pages/vocabulary/VocabularyDetailPage'))
const VocabularyPage = lazy(() => import('./pages/vocabulary/VocabularyPage'))
const FilterPage = lazy(() => import('./pages/vocabulary/FilterPage'))
const AnalyticsDashboard = lazy(() => import('./pages/analytics/AnalyticsDashboard'))
const GrammarPage = lazy(() => import('./pages/grammar/GrammarPage'))
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'))
const RecommendPage = lazy(() => import('./pages/recommend/RecommendPage'))
const WeakTopics = lazy(() => import('./pages/vocabulary/WeakTopics'))
const SpeakingPage = lazy(() => import('./pages/speaking/SpeakingPage'))
const WritingPage = lazy(() => import('./pages/writing/WritingPage'))
const NotesPage = lazy(() => import('./pages/notes/NotesPage'))

function RouteFallback() {
  return (
    <div style={{ display: 'flex', minHeight: '60vh', alignItems: 'center', justifyContent: 'center', color: 'var(--voc-text-soft, #666)' }}>
      Đang tải...
    </div>
  )
}

function App() {
  const { isAuthenticated, user, fetchProfile } = useAuth()

  useEffect(() => {
    if (isAuthenticated && !user) {
      void fetchProfile()
    }
  }, [fetchProfile, isAuthenticated, user])

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/auth"
          element={isAuthenticated ? <Navigate to="/home" replace /> : <AuthPage />}
        />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/home"
          element={isAuthenticated ? <HomePage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/test-microphone"
          element={<HomePage />}
        />
        <Route
          path="/vocabulary"
          element={isAuthenticated ? <VocabularyPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/vocabulary/filter"
          element={isAuthenticated ? <FilterPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/bands"
          element={isAuthenticated ? <BandsPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/topics"
          element={isAuthenticated ? <TopicsPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/learning"
          element={isAuthenticated ? <LearningPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/learning/review/:sessionId"
          element={isAuthenticated ? <ReviewPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/vocabulary/:id"
          element={isAuthenticated ? <VocabularyDetailPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/analytics"
          element={isAuthenticated ? <AnalyticsDashboard /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/recommend"
          element={isAuthenticated ? <RecommendPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/weak-topics"
          element={isAuthenticated ? <WeakTopics /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/speaking"
          element={isAuthenticated ? <SpeakingPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/grammar"
          element={isAuthenticated ? <GrammarPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/writing"
          element={isAuthenticated ? <WritingPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/notes"
          element={isAuthenticated ? <NotesPage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="/profile"
          element={isAuthenticated ? <ProfilePage /> : <Navigate to="/auth" replace />}
        />
        <Route
          path="*"
          element={<Navigate to={isAuthenticated ? '/home' : '/auth'} replace />}
        />
      </Routes>
    </Suspense>
  )
}

export default App
