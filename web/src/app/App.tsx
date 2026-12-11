import { useTranslation } from 'react-i18next'
import { Route, Routes } from 'react-router'
import { Footer } from '@/widgets/footer'
import { Header } from '@/widgets/header'
import { HomePage } from '@/pages/home'
import { NotFoundPage } from '@/pages/not-found'
import { PiecePage } from '@/pages/piece'
import { ScrollManager } from './providers'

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
          <Route path="/piece/:id" element={<PiecePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}