import { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { env } from '@/env'
import styles from './terms.module.scss'

interface IProps {
    params: Promise<{ locale: string }>
}

interface ITermsSection {
    id: string
    title: string
    items: string[]
}

const url = (locale: string) => `${env.NEXT_PUBLIC_DOMAIN_FRONT}/${locale}/terms`

export async function generateMetadata({ params }: IProps): Promise<Metadata> {
    const { locale } = await params
    const t = await getTranslations({ locale, namespace: 'termsPage' })

    return {
        title: t('metadataTitle'),
        description: t('metadataDesc'),
        robots: 'index, follow',
        alternates: {
            canonical: url(locale),
            languages: {
                'es': url('es'),
                'en-US': url('en'),
                'pt-BR': url('pt'),
                'zh-CN': url('zh'),
                'x-default': url('en'),
            },
        },
        openGraph: { title: t('metadataTitle'), description: t('metadataDesc'), url: url(locale) },
        twitter: { title: t('metadataTitle'), description: t('metadataDesc') },
    }
}

// Termos de uso: regras de conta, conteúdo, +18, moderação, pagamentos e anúncios. O texto
// fica nas mensagens de cada idioma (seções em lista, para manter a ordem igual em todos).
export default async function TermsPage({ params }: IProps) {
    const { locale } = await params
    const t = await getTranslations({ locale, namespace: 'termsPage' })
    const sections = t.raw('sections') as ITermsSection[]

    return (
        <main className={styles.container}>
            <article>
                <div className={styles.head}>
                    <h1>{t('title')}</h1>
                    <p className={styles.updated}>{t('updated')}</p>
                    <p>{t('intro')}</p>
                </div>

                <nav aria-label={t('contents')} className={styles.contents}>
                    <h2>{t('contents')}</h2>
                    <ol>
                        {sections.map(section => (
                            <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>
                        ))}
                    </ol>
                </nav>

                {sections.map(section => (
                    <section key={section.id} id={section.id}>
                        <h2>{section.title}</h2>
                        {section.items.map(item => <p key={item}>{item}</p>)}
                    </section>
                ))}

                <div className={styles.footer}>
                    <p>{t('contact')} <strong>support.questioflux@gmail.com</strong></p>
                    <p>{t.rich('privacyLink', { link: chunks => <Link href="/about-us">{chunks}</Link> })}</p>
                </div>
            </article>
        </main>
    )
}
