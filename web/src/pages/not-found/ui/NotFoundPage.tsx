import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Message } from '@/shared/ui'

export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <Message title={t('notFound.title')} text={t('notFound.text')}>
      <Link to="/">{t('notFound.home')}</Link>
    </Message>
  )
}