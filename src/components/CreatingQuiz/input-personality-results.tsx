'use client'
import { ChangeEvent, useEffect, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { ImagePlus, Plus, Trash2, X } from 'lucide-react'
import {
    emptyResult, ILocalPersonalityResult, MAX_FREE_PERSONALITY_RESULTS, MAX_PERSONALITY_RESULTS, MIN_PERSONALITY_RESULTS, resultColor
} from '@/utils/personalityResults'
import { Link } from '@/i18n/navigation'
import { verifyUserPremium } from '@/app/[locale]/(quizGroup)/profile/config/actions'
import { checkPremiumState, PremiumRes } from '@/utils/checkPremiumSubs'
import { useImageDrop } from '@/components/Experiences/Editor/use-image-drop'
import styles from './input-personality-results.module.scss'

interface IProps {
    value: ILocalPersonalityResult[]
    onChange: (results: ILocalPersonalityResult[]) => void
    error?: string | null
    // pergunta feita só quando resultados empatam; cada resultado tem a sua alternativa
    tieBreakQuestion: string
    onTieBreakQuestionChange: (question: string) => void
    // quiz já liberado (assinatura ou crédito avulso usado nele): vai até 20 sem conferir o plano
    premiumUnlocked?: boolean
}

const isValidImage = (file: File) => /\.(jpg|jpeg|png|gif|webp)$/i.test(file.name)

// Prévia da imagem do resultado: a que já está salva ou a escolhida agora.
function ResultImage({ result, alt }: { result: ILocalPersonalityResult, alt: string }) {
    const [preview, setPreview] = useState('')

    useEffect(() => {
        if (result.file) {
            const url = URL.createObjectURL(result.file)
            setPreview(url)
            return () => URL.revokeObjectURL(url)
        }
        setPreview(result.removeImage ? '' : result.image ?? '')
    }, [result.file, result.image, result.removeImage])

    if (!preview) return <ImagePlus aria-hidden="true" />

    return <Image src={preview} alt={alt} width={160} height={160} unoptimized={preview.startsWith('blob:')} />
}

// Espaço da imagem de um perfil: clicar escolhe; dá para arrastar uma imagem do computador.
function ResultImagePicker({ result, alt, title, onFile }: { result: ILocalPersonalityResult, alt: string, title: string, onFile: (file: File) => void }) {
    const { dragging, dropProps } = useImageDrop(onFile)
    const choose = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) onFile(file)
    }
    return (
        <label className={`${styles.image_picker} ${dragging ? styles.image_dragging : ''}`} title={title} {...dropProps}>
            <input type='file' accept='image/*' onChange={choose} />
            <ResultImage result={result} alt={alt} />
            <span className={styles.sr_only}>{title}</span>
        </label>
    )
}

// Capa do quiz de personalidade: os perfis a que as alternativas das perguntas vão levar.
export default function InputPersonalityResults({ value, onChange, error, tieBreakQuestion, onTieBreakQuestionChange, premiumUnlocked = false }: IProps) {
    const t = useTranslations('createQuizFlow.formComponent.personalityResults')
    const titleExamples = String(t('titleExamples')).split('|')
    // plano de quem cria: conferido só na primeira vez que passa de 7
    const [plan, setPlan] = useState<{ subscriber: boolean, credits: number } | null>(null)
    const [checking, setChecking] = useState(false)
    const [limitReached, setLimitReached] = useState(false)

    const addResult = async () => {
        if (value.length >= MAX_FREE_PERSONALITY_RESULTS && !premiumUnlocked) {
            let current = plan
            if (!current) {
                setChecking(true)
                try {
                    const res = await verifyUserPremium(false)
                    // sem resposta do plano, deixa adicionar: o servidor confere ao salvar
                    if (!res.err) {
                        current = { subscriber: !!checkPremiumState(res as PremiumRes), credits: Number(res.premium?.specialCount) || 0 }
                        setPlan(current)
                    }
                } catch (err) {
                    console.log(err)
                } finally {
                    setChecking(false)
                }
            }
            if (current && !current.subscriber && current.credits < 1) return setLimitReached(true)
        }
        onChange([...value, emptyResult()])
    }

    // quem só tem crédito avulso gasta 1 ao salvar com mais de 7 (e o quiz fica liberado)
    const usesCredit = value.length > MAX_FREE_PERSONALITY_RESULTS && !premiumUnlocked && !!plan && !plan.subscriber

    const update = (index: number, patch: Partial<ILocalPersonalityResult>) =>
        onChange(value.map((result, i) => i === index ? { ...result, ...patch } : result))

    const acceptFile = (index: number, file: File) => {
        if (!isValidImage(file)) return
        update(index, { file, removeImage: false })
    }

    const clearImage = (index: number) => update(index, { file: undefined, removeImage: true })

    return (
        <fieldset className={styles.results}>
            <legend>{t('label')}</legend>
            <p className={styles.hint}>{t('hint', { min: MIN_PERSONALITY_RESULTS, free: MAX_FREE_PERSONALITY_RESULTS, max: MAX_PERSONALITY_RESULTS })}</p>

            <ol>
                {value.map((result, index) => {
                    const hasImage = !!result.file || (!!result.image && !result.removeImage)

                    return (
                        <li key={result.resultId} style={{ ['--result-color' as string]: resultColor(index) }}>
                            <div className={styles.result_header}>
                                <span className={styles.badge}>{t('resultNumber', { number: index + 1 })}</span>
                                {value.length > MIN_PERSONALITY_RESULTS && (
                                    <button
                                        type='button'
                                        className={styles.remove}
                                        onClick={() => onChange(value.filter((_, i) => i !== index))}
                                        aria-label={t('remove', { number: index + 1 })}
                                        title={t('remove', { number: index + 1 })}
                                    >
                                        <Trash2 aria-hidden="true" />
                                    </button>
                                )}
                            </div>

                            <div className={styles.result_body}>
                                <div className={styles.image_field}>
                                    <ResultImagePicker result={result} alt={t('imageAlt', { number: index + 1 })} title={t('image')} onFile={(file) => acceptFile(index, file)} />
                                    {hasImage && (
                                        <button type='button' className={styles.clear_image} onClick={() => clearImage(index)} aria-label={t('removeImage')} title={t('removeImage')}>
                                            <X aria-hidden="true" />
                                        </button>
                                    )}
                                </div>

                                <div className={styles.texts}>
                                    <input
                                        type='text'
                                        maxLength={80}
                                        value={result.title}
                                        aria-label={t('titleLabel', { number: index + 1 })}
                                        // um exemplo diferente em cada resultado (Coruja, Leão, Golfinho...)
                                        placeholder={t('titlePlaceholder', { example: titleExamples[index % titleExamples.length] })}
                                        onChange={(e) => update(index, { title: e.target.value })}
                                    />
                                    <textarea
                                        maxLength={600}
                                        value={result.description}
                                        aria-label={t('descriptionLabel', { number: index + 1 })}
                                        placeholder={t('descriptionPlaceholder')}
                                        onChange={(e) => update(index, { description: e.target.value })}
                                    />
                                </div>
                            </div>
                        </li>
                    )
                })}
            </ol>

            {value.length < MAX_PERSONALITY_RESULTS && (
                <button type='button' className={styles.add} onClick={addResult} disabled={checking}>
                    <Plus aria-hidden="true" /> {t('add')}
                </button>
            )}

            {limitReached && value.length >= MAX_FREE_PERSONALITY_RESULTS && (
                <p className={styles.limit} role='status'>
                    {/* nova aba: o formulário não perde o que já foi escrito */}
                    {t.rich('limit', {
                        free: MAX_FREE_PERSONALITY_RESULTS, max: MAX_PERSONALITY_RESULTS,
                        link: chunks => <Link href='/pricing' target='_blank' rel='noopener'>{chunks}</Link>,
                    })}
                </p>
            )}
            {usesCredit && <p className={styles.hint}>{t('creditNote', { free: MAX_FREE_PERSONALITY_RESULTS })}</p>}

            <div className={styles.tie_break}>
                <label htmlFor='tie-break-question'>{t('tieBreak.title')}</label>
                <p className={styles.hint}>{t('tieBreak.hint')}</p>
                <input
                    id='tie-break-question'
                    type='text'
                    maxLength={220}
                    value={tieBreakQuestion}
                    placeholder={t('tieBreak.questionPlaceholder')}
                    onChange={(e) => onTieBreakQuestionChange(e.target.value)}
                />

                {/* as alternativas só fazem sentido com a pergunta escrita */}
                {tieBreakQuestion.trim() && (
                    <ul>
                        {value.map((result, index) => (
                            <li key={result.resultId} style={{ ['--result-color' as string]: resultColor(index) }}>
                                <span className={styles.badge}>{result.title.trim() || t('resultNumber', { number: index + 1 })}</span>
                                <input
                                    type='text'
                                    maxLength={120}
                                    value={result.tieBreakOption ?? ''}
                                    aria-label={t('tieBreak.optionLabel', { result: result.title.trim() || t('resultNumber', { number: index + 1 }) })}
                                    placeholder={t('tieBreak.optionPlaceholder')}
                                    onChange={(e) => update(index, { tieBreakOption: e.target.value })}
                                />
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {error && <p className={styles.error}>{error}</p>}
        </fieldset>
    )
}
