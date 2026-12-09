import { Header } from '@/widgets/header'
import { HomePage } from '@/pages/home'

export function App() {
  return (
    <>
      <a className='skip-link' href="#main">
        Skip to content
      </a>
      <Header />
      <main id='main'>
        <HomePage />
      </main>
    </>
  );
}

export default App
