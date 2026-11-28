'use client'
import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { ShieldAlert } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { confirmAdult, useAdultConfirmed } from '@/utils/adultContent'
import styles from './adult-gate.module.scss'

interface IProps {
    adult?: boolean
    // no quiz incorporado em outro site, "voltar" não tem para onde ir: só a confirmação
    embed?: boolean
}

// Aviso de quiz +18 por cima da página (informações, partida, resultado): o conteúdo só
// aparece depois de a pessoa confirmar que tem 18 anos ou mais. A confirmação vale para os
// outros quizzes +18 neste navegador.
export default function AdultGate({ adult, embed }: IProps) {
    const t = useTranslations('adultGate')
    const confirmed = useAdultConfirmed()
    const confirmButton = useRef<HTMLButtonElement>(null)
    const open = adult === true && !confirmed

    useEffect(() => {
        if (!open) return
        const previous = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        confirmButton.current?.focus()
        return () => { document.body.style.overflow = previous }
    }, [open])

    if (!open) return null

    return (
        <div className={styles.backdrop}>
            <div className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby="adult-gate-title" aria-describedby="adult-gate-text">
                <ShieldAlert aria-hidden="true" className={styles.icon} />
                <h2 id="adult-gate-title">{t('title')}</h2>
                <p id="adult-gate-text">{t('text')}</p>
                <div className={styles.actions}>
                    <button ref={confirmButton} type="button" className={styles.confirm} onClick={confirmAdult}>
                        {t('confirm')}
                    </button>
                    {!embed && <Link href="/explore" className={styles.leave}>{t('leave')}</Link>}
                </div>
            </div>
        </div>
    )
}
