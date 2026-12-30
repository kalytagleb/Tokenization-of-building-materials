import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes } from 'react-router'
import { Footer } from '@/widgets/footer'
import { Header } from '@/widgets/header'
import { HomePage } from '@/pages/home'
import { NotFoundPage } from '@/pages/not-found'
import { ScrollManager } from './providers'

const PiecePage = lazy(() => import('@/pages/piece').then((module) => ({default: module.PiecePage})))
const ReceiptPage = lazy(() => import('@/pages/receipt').then((module) => ({ default: module.ReceiptPage })))

export function App() {
  const { t } = useTranslation()

  return (
    <>
      <ScrollManager />
      <a className="skip-link" href="#main">
        {t('skipLink')}
      </a>
      <Header />
      <main id="main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route 
            path="/piece/:network/:token/:id" 
            element={
              <Suspense fallback={<p role='status'>{t('piece.loading')}</p>}>
                <PiecePage />
              </Suspense>
            } 
          />
          <Route
            path="/receipt/:network/:token/:id"
            element={
              <Suspense fallback={<p role="status">{t('piece.loading')}</p>}>
                <ReceiptPage />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}