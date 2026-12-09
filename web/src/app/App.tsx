import { Header } from '@/widgets/header'
import { HomePage } from '@/pages/home'
import { useTranslation } from 'react-i18next'

export function App() {
  const {t} = useTranslation()

  return (
    <>
      <a className='skip-link' href="#main">
        {t('skipLink')}
      </a>
      <Header />
      <main id='main'>
        <HomePage />
      </main>
    </>
  );
}

export default App
