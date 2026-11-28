'use client'
import { useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Copy, History, Users } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { useUser } from '@/contexts/userContext'
import { participationRefsFor } from '@/utils/participationKeys'
import styles from './experiences.module.scss'

interface IOwnedParticipation {
    participationId: string
    completedAt: string
    inviteCode?: string
    invitedCount?: number
    lastInvitedAt?: string
}

interface IProps {
    quizId: string
    // compatibilidade: cada conclusão tem um convite (quem respondeu pelo link, copiar de novo)
    compatibility?: boolean
    // endereço da partida (`.../taking`), onde o convite entra como ?invite=
    inviteBaseUrl?: string
}

const MAX_INVITES = 5
const MAX_RESULTS = 3

// "Seus convites" / "Seu resultado": quem já jogou volta à página do resultado sem depender
// da aba onde jogou (na compatibilidade, sem criar outro link). Pela conta em qualquer
// aparelho; sem conta, pelas chaves guardadas neste navegador. Sem nada, não aparece.
export default function MyParticipations({ quizId, compatibility, inviteBaseUrl }: IProps) {
    const tInvites = useTranslations('experiencePlay.myInvites')
    const tResults = useTranslations('experiencePlay.myResults')
    const tc = useTranslations('experiencePlay.compatibility')
    const format = useFormatter()
    const { user, loaded } = useUser()
    const [items, setItems] = useState<IOwnedParticipation[]>([])
    const [copied, setCopied] = useState<string>()

    useEffect(() => {
        if (!loaded) return
        const keys = participationRefsFor(quizId)
        if (!user && !keys.length) {
            setItems([])
            return
        }
        const controller = new AbortController()
        fetch(`/api/quiz/my-participations/${encodeURIComponent(quizId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ keys }),
            signal: controller.signal,
        })
            .then(response => (response.ok ? response.json() : undefined))
            .then(body => setItems(Array.isArray(body?.participations) ? body.participations : []))
            // sem resposta: a seção só não aparece
            .catch(() => {})
        return () => controller.abort()
    }, [quizId, user?.userId, loaded]) // eslint-disable-line react-hooks/exhaustive-deps

    const rows = compatibility
        ? items.filter(item => item.inviteCode).slice(0, MAX_INVITES)
        : items.slice(0, MAX_RESULTS)
    if (!rows.length) return null

    const t = compatibility ? tInvites : tResults
    const dateOf = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' })
    const resultHref = (item: IOwnedParticipation) => `/quiz/${quizId}/result/${item.participationId}`

    const copy = async (item: IOwnedParticipation) => {
        try {
            await navigator.clipboard.writeText(`${inviteBaseUrl}?invite=${encodeURIComponent(item.inviteCode as string)}`)
            setCopied(item.participationId)
            setTimeout(() => setCopied(current => (current === item.participationId ? undefined : current)), 2500)
        } catch {
            // sem acesso à área de transferência: o link continua na página do resultado
        }
    }

    return (
        <section className={`${styles.details} ${styles.my_invites}`} aria-labelledby={`my-participations-${quizId}`}>
            <h3 id={`my-participations-${quizId}`}>{t('title', { count: rows.length })}</h3>
            <p>{t('text')}</p>
            <ul>
                {rows.map(item => (
                    <li key={item.participationId}>
                        {compatibility ? (
                            <div className={styles.my_invite_info}>
                                <strong><Users aria-hidden="true" /> {tc('invitedTitle', { count: item.invitedCount ?? 0 })}</strong>
                                <span>
                                    {tInvites('playedOn', { date: dateOf(item.completedAt) })}
                                    {item.lastInvitedAt && ` · ${tInvites('lastAnswer', { date: dateOf(item.lastInvitedAt) })}`}
                                </span>
                            </div>
                        ) : (
                            <div className={styles.my_invite_info}>
                                <strong><History aria-hidden="true" /> {tResults('playedOn', { date: dateOf(item.completedAt) })}</strong>
                            </div>
                        )}
                        <div className={styles.my_invite_actions}>
                            {compatibility && inviteBaseUrl && (
                                <button type="button" className={styles.button_secondary} onClick={() => copy(item)}>
                                    <Copy aria-hidden="true" /> {copied === item.participationId ? tc('copied') : tc('copy')}
                                </button>
                            )}
                            <Link href={resultHref(item)} className={styles.button_primary}>
                                {t('open')}
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    )
}
