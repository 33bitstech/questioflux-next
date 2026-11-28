'use client'
import { TStyles } from '@/types/stylesType'
import React, { FormEvent, useEffect, useState } from 'react'
import InputImageQuiz from './input-image-quiz'
import InputTextQuiz from './input-text-quiz'
import useErrors, { ErrorsState } from '@/hooks/useErrors'
import { useFilters } from '@/contexts/filtersContext'
import IFinalMessages from '@/interfaces/IFinalMessages'
import InputFinalMessages from './input-final-messages'
import { useRouter } from '@/i18n/navigation'
import { useUser } from '@/contexts/userContext'
import { createQuiz } from '@/app/[locale]/(quizGroup)/(createQuiz)/create/quiz/cover/actions'
import { useGlobalMessage } from '@/contexts/globalMessageContext'
import { useLocale, useTranslations } from 'next-intl'
import RegisterComponent from '../AuthForms/register-component'
import usePopupAuth from '@/hooks/usePopupAuth'
import LoginComponent from '../AuthForms/login-component'
import LoadingReq from '../Loading/loading-req'
import { getAppLocale } from '@/utils/locale'
import { getLocalizedMessage } from '@/utils/getLocalizedMessage'
import { trackEvent } from '@/utils/analytics'
import { isExperienceKind, QuizKind } from '@/utils/quizKind'
import InputKindQuiz from './input-kind-quiz'
import ContentLanguageSelect from './content-language-select'
import { ContentLanguage } from '@/utils/contentLanguages'
import InputPersonalityResults from './input-personality-results'
import { ILocalPersonalityResult, initialResults, toApiResults } from '@/utils/personalityResults'
import { uploadResultImages } from './upload-result-images'

interface IProps {
    styles: TStyles
    // escolhido na página do tipo (/create/quiz/exam → ?type=exam)
    initialKind?: QuizKind
}

// Categoria sugerida quando a pessoa ainda não escolheu uma.
const SUGGESTED_CATEGORY: Partial<Record<QuizKind, string>> = {
    exam: 'Education',
    aboutMe: 'Life/Relationships',
    personality: 'Psychology',
    compatibility: 'Life/Relationships',
}
// começa no idioma da interface; quem cria escolhe o idioma real do conteúdo
const getDefaultQuizIdiom = (locale: string): ContentLanguage => {
    const idiomByLocale = {
        pt: 'PT-BR',
        en: 'EN-US',
        es: 'ES-ES',
        zh: 'ZH-CN',
    } satisfies Record<string, ContentLanguage>

    return idiomByLocale[getAppLocale(locale)]
}

export default function FormCreateQuiz({ styles, initialKind = 'quiz' }: IProps) {
    const t = useTranslations('createQuizFlow.formComponent')
    const locale = useLocale()
    const { getError, setError, resetErrors, resetTypeError } = useErrors(),
        { setError: setGlobalError } = useGlobalMessage(),
        { filters, getCategoryLabel  } = useFilters(),
        router = useRouter(),
        { user, fetchUser } = useUser()

    const [imageData, setImageData] = useState<File | null>(null),
        [title, setTitle] = useState<string>(''),
        [desc, setDesc] = useState<string>(''),
        [kind, setKind] = useState<QuizKind>(initialKind),
        // personalidade: os perfis a que as alternativas vão levar
        [results, setResults] = useState<ILocalPersonalityResult[]>(initialResults),
        [tieBreakQuestion, setTieBreakQuestion] = useState(''),
        [category, setCategory] = useState<string>(SUGGESTED_CATEGORY[initialKind] ?? ''),
        [tagsString, setTagsString] = useState<string>(''),
        [visibility, setVisibility] = useState<'public' | 'private'>('private'),
        // +18: aviso de idade, sem anúncios, fora do Explorar sem o filtro
        [audience, setAudience] = useState<'all' | 'adult'>('all'),
        [idiom, setIdiom] = useState<ContentLanguage>(getDefaultQuizIdiom(locale)),
        [finalMessages, setFinalMessages] = useState<IFinalMessages>(),
        [loading, setLoading] = useState<boolean>(false),
        [errorQuiz, setErrorQuiz] = useState<ErrorsState>(),
        [canShowRegister, setCanShowRegister] = useState<boolean>(false),
        { typePopup, toLogin, toRegister } = usePopupAuth()

    useEffect(() => {
        if (errorQuiz) {
            setError(
                errorQuiz.type,
                getLocalizedMessage(errorQuiz, locale)
            )
            return
        }

        resetErrors()
    }, [errorQuiz, locale, setError, resetErrors])

    const getErrorMessageByLocale = (error: ErrorsState) => {
        return getLocalizedMessage(error, locale)
    }

    const sendDatas = async (saveAsDraft: boolean) => {
        if (!user) return

        setErrorQuiz(undefined)
        setLoading(true)

        try {
            const isPrivate = visibility !== 'public'

            const tags = tagsString
                .split(',')
                .map(tag => tag.trim())
                .filter(Boolean)

            const quizObject = {
                quizData: {
                    title,
                    description: desc,
                    category,
                    tags,
                    isPrivate,
                    adult: audience === 'adult',
                    draft: true,
                    idiom,
                    kind,
                    // torneio, história, compatibilidade e pontuação não usam as mensagens por nota
                    resultMessages: isExperienceKind(kind) ? undefined : finalMessages,
                    ...(kind === 'personality' ? { personalityResults: toApiResults(results), personalityTieBreakQuestion: tieBreakQuestion } : {}),
                },
            }

            const formData = new FormData()
            formData.append('quizDatas', JSON.stringify(quizObject))

            if (imageData) {
                formData.append('quizImg', imageData)
            }

            const result = await createQuiz(formData)

            if (!result.ok) {
                if (!result.error.type || result.error.type === 'global') {
                    setGlobalError(getErrorMessageByLocale(result.error))
                } else {
                    setErrorQuiz(result.error)
                }

                return
            }

            if (result.warning) {
                setGlobalError(getErrorMessageByLocale(result.warning))
            }

            if (kind === 'personality' && await uploadResultImages(result.data.quizId, results) > 0) {
                setGlobalError(t('personalityResults.imageError'))
            }

            trackEvent('quiz_create_start', {
                quiz_id: result.data.quizId,
                quiz_kind: kind,
                quiz_category: category,
                quiz_language: idiom,
                visibility,
                adult: audience === 'adult',
                has_cover: !!imageData,
                tags_count: tags.length,
            })

            if (saveAsDraft) {
                router.push('/home')
                return
            }

            router.push(`/create/quiz/questions/${result.data.quizId}`)
        } finally {
            setLoading(false)
        }
    }

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault()

        if (!user) {
            setCanShowRegister(true)
            return
        }

        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLInputElement | null
        const intent = submitter?.value

        await sendDatas(intent === 'draft')
    }

    const handleRegisterAndFinishQuiz = async () => {
        setCanShowRegister(false)
        await fetchUser()
        await sendDatas(false)
    }

    return (
        <>
            {!user && canShowRegister && (<div>
                {typePopup === 'register' && <RegisterComponent
                    locale={locale} absolute={true} toLogin={toLogin}
                    handleRegisterAndFinishQuiz={handleRegisterAndFinishQuiz}
                    show_pop_up={setCanShowRegister}
                />}
                {typePopup === 'login' && <LoginComponent
                    locale={locale} toRegister={toRegister}
                    handleRegisterAndFinishQuiz={handleRegisterAndFinishQuiz}
                    show_pop_up={setCanShowRegister}
                />}
            </div>)}

            {loading && <LoadingReq loading={loading} />}

            <form className={styles.form} onSubmit={handleSubmit}>
                <div className={styles.image_container}>
                    <InputImageQuiz onFileChange={setImageData} />
                </div>

                <InputKindQuiz
                    styles={styles}
                    value={kind}
                    onChange={(newKind) => {
                        setKind(newKind)
                        // só troca a categoria se ela ainda for a sugerida pelo tipo anterior
                        if (!category || category === SUGGESTED_CATEGORY[kind]) {
                            setCategory(SUGGESTED_CATEGORY[newKind] ?? '')
                        }
                    }}
                />

                <InputTextQuiz styles={styles} labelFor='title' labelValue={t('labels.title')} error={getError('title')}>
                    <input type="text" id="title" placeholder={t(`placeholders.titleByKind.${kind}`)} value={title}
                        onChange={(e) => { setTitle(e.target.value); resetTypeError('title') }} />
                </InputTextQuiz>

                <InputTextQuiz labelFor='desc' labelValue={t('labels.description')} styles={styles} error={getError('description')}>
                    <textarea id="desc" placeholder={t(`placeholders.descriptionByKind.${kind}`)} value={desc}
                        onChange={(e) => { setDesc(e.target.value); resetTypeError('description') }}></textarea>
                </InputTextQuiz>

                <InputTextQuiz error={getError('category')} styles={styles} labelFor='category' labelValue={t('labels.category')}>
                    <select
                        id="category"
                        value={category}
                        onChange={e => {
                            setCategory(e.target.value)
                            resetTypeError('category')
                        }}
                    >
                        <option value="" disabled>
                            {t('selects.chooseCategory')}
                        </option>

                        {filters.map((category) => (
                            <option key={category} value={category}>
                                {getCategoryLabel(category, locale)}
                            </option>
                        ))}
                    </select>
                </InputTextQuiz>

                <InputTextQuiz error={getError('tags')} styles={styles} labelFor='tags' labelValue={t('labels.tags')}>
                    <input id='tags' type="text" placeholder={t('placeholders.tags')} value={tagsString}
                        onChange={(e) => setTagsString(e.target.value)} />
                </InputTextQuiz>

                <InputTextQuiz styles={styles} labelFor='visibility' labelValue={t('labels.visibility')}>
                    <select id="visibility" value={visibility} onChange={e => setVisibility(e.target.value as 'public' | 'private')} aria-describedby='visibility-hint'>
                        <option value="public">{t('selects.public')}</option>
                        <option value="private">{t('selects.private')}</option>
                    </select>
                    <p id='visibility-hint' className={styles.kind_hint}>{t('hints.visibility')}</p>
                </InputTextQuiz>

                <InputTextQuiz styles={styles} labelFor='audience' labelValue={t('labels.audience')}>
                    <select id="audience" value={audience} onChange={e => setAudience(e.target.value as 'all' | 'adult')} aria-describedby='audience-hint'>
                        <option value="all">{t('selects.audienceAll')}</option>
                        <option value="adult">{t('selects.audienceAdult')}</option>
                    </select>
                    <p id='audience-hint' className={styles.kind_hint}>{t('hints.audience')}</p>
                </InputTextQuiz>

                <InputTextQuiz styles={styles} labelFor='lang' labelValue={t('labels.idiom')}>
                    <ContentLanguageSelect value={idiom} onChange={setIdiom} describedBy='lang-hint' />
                    <p id='lang-hint' className={styles.kind_hint}>{t('hints.idiom', { kind })}</p>
                </InputTextQuiz>

                {kind === 'personality' ? (
                    <InputPersonalityResults
                        value={results}
                        onChange={(newResults) => { setResults(newResults); resetTypeError('personalityResults') }}
                        error={getError('personalityResults')}
                        tieBreakQuestion={tieBreakQuestion}
                        onTieBreakQuestionChange={(question) => { setTieBreakQuestion(question); resetTypeError('personalityResults') }}
                    />
                ) : !isExperienceKind(kind) && (
                    <div className={styles.messages}>
                        <label>{t('labels.finalMessages')}</label>
                        <InputFinalMessages styles={styles} messagesChanged={setFinalMessages} />
                    </div>
                )}

                <footer className={styles.footer}>
                    <div className={styles.actions}>
                        <button onClick={(e) => { e.preventDefault(); router.back() }}>{t('buttons.back')}</button>
                    </div>
                    <div className={styles.save}>
                        <button
                            type="submit"
                            name="intent"
                            value="draft"
                            disabled={loading}
                        >
                            {t('buttons.saveDraft')}
                        </button>

                        <button
                            type="submit"
                            name="intent"
                            value="continue"
                            disabled={loading}
                        >
                            {t('buttons.continue')}
                        </button>
                    </div>
                </footer>
            </form>
        </>
    )
}