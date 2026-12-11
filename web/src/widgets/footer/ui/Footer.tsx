import { useTranslation } from 'react-i18next'
import { CONTRACTS, addressUrl } from '@/shared/config'
import styles from './Footer.module.css'
import { Link } from 'react-router'

export function Footer() {
  const { t } = useTranslation()

  const groups = [
    {
      title: t('footer.project'),
      links: [
        { label: t('footer.how'), href: '#how', external: false },
        { label: t('footer.compare'), href: '#compare', external: false },
      ],
    },
    {
      title: t('footer.technology'),
      links: [
        { label: t('footer.contract'), href: addressUrl(CONTRACTS.orchestrator), external: true },
        { label: t('footer.erc3525'), href: 'https://eips.ethereum.org/EIPS/eip-3525', external: true },
        { label: t('footer.eip5192'), href: 'https://eips.ethereum.org/EIPS/eip-5192', external: true },
      ],
    },
  ]

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.groups}>
          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className={styles.groupTitle}>{group.title}</h2>
              <ul className={styles.links}>
                {group.links.map((link) => (
                  <li key={link.href}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer">
                        {link.label} ^<span className="visually-hidden"> ({t('newTab')})</span>
                      </a>
                    ) : (
                      <Link to={link.href}>{link.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </footer>
  )
}