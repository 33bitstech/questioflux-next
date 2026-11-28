import React from 'react'
import styles from './page.module.scss'
import IQuizes from '@/interfaces/IQuizes';
import { env } from '@/env';
import { Link } from '@/i18n/navigation';
import Participants from '@/components/widgets/participants';
import SaveQuizWidget from '@/components/widgets/save-quiz-widget';
import ShareButton from '@/components/widgets/share-button';
import { getTranslations } from 'next-intl/server';
import QuizCategoryContainer from '@/components/widgets/quiz-category-container';
import GoogleAdMobile from '@/components/Google/googleAdMobile';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import EmbedQuizPopup from '@/components/widgets/embed-quiz-popup';
import { getPublicQuiz, getRelatedQuizzes, withoutQuestions } from '@/utils/publicQuiz';
import { isQuizIndexable } from '@/utils/quizQuality';
import { buildQuizPreview } from '@/utils/quizPreview';
import { idiomToLanguageTag, jsonLd, quizCanonicalUrl, quizImageUrl, SITE_URL } from '@/utils/seo';
import { getOpenGraphLocale } from '@/utils/locale';
import { quizParams } from '@/utils/analytics';
import { TrackedDetails, TrackedLink, TrackOnView } from '@/components/Google/analytics-widgets';
import QuizCover from '@/components/Card/quiz-cover';
import { getQuizKind, hasLeaderboard, isExperienceKind, QuizKind, quizKindHref } from '@/utils/quizKind';
import ExperienceQuizPreview from '@/components/Experiences/experience-quiz-preview';
import MyParticipations from '@/components/Experiences/my-participations';
import { FilePen, Globe, Lock } from 'lucide-react';

// Situação do quiz: rascunho tem prioridade; fora dele, privado ou público. Texto e ícone,
// para não depender só da cor.
const STATUS_ICONS = { draft: FilePen, private: Lock, public: Globe } as const

interface IProps {
    params: Promise<{
        quizId: string,
        locale: string
    }>
}

const transformData = (datatime: Date, locale: string) => {
    return new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(new Date(datatime));
}

// Por que LearningResource e não Quiz: no Google, "Quiz" é o resultado "Practice problems",
// que exige a resposta certa de cada pergunta no schema (acceptedAnswer/suggestedAnswer).
// Publicar isso entregaria o gabarito no código da página, e sem isso o Search Console marca
// erro crítico. LearningResource (learningResourceType: Quiz) descreve o mesmo conteúdo sem
// gabarito e sem validação de rich result. A imagem vai como imagem principal da página,
// que é o que o Google usa para a miniatura no resultado.
function generateQuizSchema(t: any, quiz: IQuizes, locale: string, exploreLabel: string) {
    const url = quizCanonicalUrl(quiz)
    const image = quizImageUrl(quiz)
    const kind = getQuizKind(quiz)
    const language = idiomToLanguageTag(quiz.idiom)

    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": `${url}#webpage`,
                "url": url,
                "name": quiz.title,
                "description": quiz.description,
                "inLanguage": language,
                "primaryImageOfPage": { "@id": `${url}#primaryimage` },
                "thumbnailUrl": image,
                "breadcrumb": { "@id": `${url}#breadcrumb` },
                "mainEntity": { "@id": `${url}#quiz` },
                "datePublished": quiz.created_at,
                "dateModified": quiz.updated_at
            },
            {
                "@type": "ImageObject",
                "@id": `${url}#primaryimage`,
                "url": image,
                "contentUrl": image,
                "caption": quiz.title
            },
            {
                "@type": "LearningResource",
                "@id": `${url}#quiz`,
                "url": url,
                "mainEntityOfPage": { "@id": `${url}#webpage` },
                "name": quiz.title,
                "description": quiz.description,
                "inLanguage": language,
                "learningResourceType": kind === 'personality' ? 'Personality quiz' : kind === 'exam' ? 'Exam' : 'Quiz',
                "interactivityType": "active",
                "isAccessibleForFree": true,
                "image": { "@id": `${url}#primaryimage` },
                "author": {
                    "@type": "Person",
                    "@id": `${SITE_URL}/${locale}/user/${quiz.userCreatorId}#person`,
                    "name": quiz.userCreatorName,
                    "url": `${SITE_URL}/${locale}/user/${quiz.userCreatorId}`
                },
                "publisher": { "@id": `${SITE_URL}/#organization` },
                "dateCreated": quiz.created_at,
                "dateModified": quiz.updated_at,
                ...(quiz.tags?.length ? { "keywords": quiz.tags.join(', ') } : {}),
                // prova: avaliação com correção, não só passatempo
                ...(kind === 'exam' ? { "educationalUse": "assessment" } : {}),
                "potentialAction": [
                    {
                        "@type": "TakeAction",
                        "name": t('metadata.actions.take', { kind }),
                        "target": `${url}/taking`
                    }
                ]
            },
            {
                "@type": "BreadcrumbList",
                "@id": `${url}#breadcrumb`,
                "itemListElement": [
                    { "@type": "ListItem", "position": 1, "name": "QuestioFlux", "item": `${SITE_URL}/${locale}` },
                    { "@type": "ListItem", "position": 2, "name": exploreLabel, "item": `${SITE_URL}/${locale}/explore` },
                    { "@type": "ListItem", "position": 3, "name": quiz.title }
                ]
            }
        ]
    }
}

export async function generateMetadata({ params }: IProps): Promise<Metadata> {
    const { locale, quizId } = await params
    const quiz = await getPublicQuiz(quizId)

    if (!quiz) notFound()

    const t = await getTranslations({ locale, namespace: 'quizInfoPage.metadata' })

    const quizName = quiz.title.trim()
    const kind = getQuizKind(quiz)
    const tTypes = await getTranslations({ locale, namespace: 'quizTypes' })
    // "Naruto" vira "Naruto – Quiz": quem procura digita "quiz de ..."; nos formatos novos vai o
    // nome do formato ("Melhor pizza – Torneio de favoritos")
    const title = quizName.length > 50 || (!isExperienceKind(kind) && /quiz/i.test(quizName))
        ? t('title', { quiz_name: quizName })
        : isExperienceKind(kind)
            ? t('titleKind', { quiz_name: quizName, kind_name: tTypes(`names.${kind}`) })
            : t('titleQuiz', { quiz_name: quizName })

    const rawDescription = (quiz.description ?? '').replace(/\s+/g, ' ').trim()
    // descrição curta demais para virar snippet: completa com um texto fixo
    const description = rawDescription.length >= 110
        ? rawDescription
        // o texto fixo fala de ranking só nos formatos que têm ranking
        : `${rawDescription}${/[.!?…]$/.test(rawDescription) ? '' : '.'} ${isExperienceKind(getQuizKind(quiz)) ? t(`descSuffixByKind.${getQuizKind(quiz)}`, { count: quiz.qtdQuestions ?? 0 }) : t(hasLeaderboard(getQuizKind(quiz)) ? 'descSuffix' : 'descSuffixResult', { count: quiz.qtdQuestions })}`

    const canonical = quizCanonicalUrl(quiz)
    const image = quizImageUrl(quiz)

    return {
        title,
        description,
        robots: isQuizIndexable(quiz)
            ? { index: true, follow: true, 'max-image-preview': 'large' }
            : { index: false, follow: true },
        keywords: quiz.tags?.length ? quiz.tags : undefined,
        alternates: {
            canonical
        },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'QuestioFlux',
            images: [{ url: image, alt: quizName }],
            locale: getOpenGraphLocale(locale),
            type: 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [image],
        }
    }
}

export default async function Quiz({ params }: IProps) {
    const { quizId, locale } = await params;
    const quiz = await getPublicQuiz(quizId);

    if (!quiz) notFound()

    const [t, tHeader, tTypes, related] = await Promise.all([
        getTranslations({ locale, namespace: 'quizInfoPage' }),
        getTranslations({ locale, namespace: 'contextualHeader' }),
        getTranslations({ locale, namespace: 'quizTypes' }),
        getRelatedQuizzes(quiz)
    ])
    const tKinds = (kind: QuizKind) => tTypes(`names.${kind}`)

    const kind = getQuizKind(quiz)
    const status: keyof typeof STATUS_ICONS = quiz.draft ? 'draft' : quiz.isPrivate ? 'private' : 'public'
    const StatusIcon = STATUS_ICONS[status]

    const preview = buildQuizPreview(quiz)
    const quizSchema = generateQuizSchema(t, quiz, locale, tHeader('explore'))
    // client components só recebem os dados do quiz, sem as questões
    const quizInfo = withoutQuestions(quiz)
    const analyticsParams = quizParams(quiz)
    // quem criou assina o QuestioPlus: o quiz não leva anúncios
    const showAds = !quiz.adFree

    return (
        <>
            {showAds && <GoogleAdMobile left={true} slot='6584414246' />}

            <TrackOnView event='quiz_view' params={analyticsParams} />

            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: jsonLd(quizSchema) }}
            />

            <div className={styles.quiz_details}>
                <div className={styles.info}>
                    <div className={styles.info_header}>
                        <div className={styles.info_title}>
                            <h3>{t('title', { kind })}</h3>
                            <span className={`${styles.status_badge} ${styles[`status_${status}`]}`} title={t(`status.${status}Hint`)}>
                                <StatusIcon aria-hidden="true" /> {t(`status.${status}`)}
                            </span>
                        </div>

                        <EmbedQuizPopup
                            styles={styles}
                            quizId={quizId}
                            locale={locale}
                            domain={env.NEXT_PUBLIC_DOMAIN_FRONT}
                            quizTitle={quiz.title}
                            kind={kind}
                        />
                    </div>
                    <ul>
                        <li>{t('details.createdBy')} <Link locale={locale} href={`/user/${quiz.userCreatorId}`}>{quiz.userCreatorName}</Link></li>
                        <li>{t('details.creationDate')} <time dateTime={quiz.created_at.toString()}>{transformData(quiz.created_at, locale)}</time></li>
                        <li>{t('details.lastUpdated')} <time dateTime={quiz.updated_at.toString()}>{transformData(quiz.updated_at, locale)}</time></li>
                        <li>{t('details.participants')} <Participants quiz={quizInfo} styles={styles} /></li>
                        <li>{t('details.category')}
                            <QuizCategoryContainer
                                quiz={quizInfo}
                            />
                        </li>
                        {/* todo quiz mostra o tipo; quizzes antigos sem "kind" são trivia (certo e errado) */}
                        <li>{t('details.kind')} <Link locale={locale} href={quizKindHref(kind)}>{tKinds(kind)}</Link>
                            {quiz.type === 'image/RW' && <> · {tTypes('withImages')}</>}
                        </li>
                        {quiz.tags && quiz.tags.length > 0 ? <li>
                            {t('details.tags')} {quiz.tags.map((tag, i) => (
                                <span key={i}>
                                    <strong>{tag}</strong>{quiz.tags && i < (quiz.tags.length - 1) ? ', ' : ''}
                                </span>
                            ))}
                        </li> : <></>}
                    </ul>
                </div>
                <div className={styles.actions}>
                    <Link locale={locale} href={`/quiz/${quizId}/taking`}>{isExperienceKind(kind) ? t(`ctaByKind.${kind}`) : kind === 'exam' ? t('ctaExam') : t('ctaButton')}</Link>
                    <SaveQuizWidget quizId={quizId} />
                    <ShareButton styles={styles} quizId={quizId} kind={kind} />
                </div>
                {/* quem já jogou volta ao próprio resultado (na compatibilidade, aos convites: quem respondeu, quanto combinam) */}
                <MyParticipations quizId={quizId} compatibility={kind === 'compatibility'} inviteBaseUrl={`${quizCanonicalUrl(quiz)}/taking`} />
                {kind === 'exam' && <p className={styles.exam_note}>{t('examNote')}</p>}
                <div className={styles.description_container}>
                    <p>{quiz.description}</p>
                </div>

                {kind === 'personality' && (quiz.personalityResults?.length ?? 0) > 0 && (
                    <section className={styles.possible_results}>
                        <h2>{t('possibleResults.title')}</h2>
                        <p>{t('possibleResults.text', { count: quiz.personalityResults!.length })}</p>
                        <ul>
                            {quiz.personalityResults!.map(result => (
                                <li key={result.resultId}>
                                    {result.image && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={result.image} alt={`${result.title} – ${quiz.title}`} loading="lazy" decoding="async" />
                                    )}
                                    <span>{result.title}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {isExperienceKind(kind) && <ExperienceQuizPreview quiz={quiz} locale={locale} styles={styles} analyticsParams={analyticsParams} />}

                {preview.questions.length > 0 && (
                    <section className={styles.questions_preview}>
                        <h2>{t('questions.title')}</h2>
                        {/* fechado por padrão; o texto já vem no HTML, então o Google lê sem clicar */}
                        <TrackedDetails event='quiz_questions_preview' params={analyticsParams}>
                            <summary>{t('questions.summary', { count: preview.questions.length })}</summary>
                            <ol>
                                {preview.questions.map(question => (
                                    <li key={question.id}>
                                        <h3>{question.text}</h3>
                                        {question.image && (
                                            // <img> direto: o Google Imagens indexa a URL original do S3
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={question.image}
                                                alt={`${question.text} – ${quiz.title}`}
                                                loading="lazy"
                                                decoding="async"
                                            />
                                        )}
                                        <p>{t('questions.alternatives', { count: question.optionsCount })}</p>
                                    </li>
                                ))}
                            </ol>
                            {preview.total > preview.questions.length && (
                                <p className={styles.questions_more}>
                                    {t('questions.more', { count: preview.total - preview.questions.length })}
                                </p>
                            )}
                        </TrackedDetails>
                    </section>
                )}
            </div>

            {related.length > 1 && (
                <section className={styles.related}>
                    <h2>{t('related.title')}</h2>
                    <ul>
                        {related.map(relatedQuiz => (
                            <li key={relatedQuiz.quizId}>
                                <TrackedLink
                                    event='select_content'
                                    params={{ content_type: 'related_quiz', item_id: relatedQuiz.quizId, quiz_id: quizId }}
                                    locale={locale}
                                    href={`/quiz/${relatedQuiz.quizId}`}
                                >
                                    <div className={styles.related_cover}>
                                        <QuizCover
                                            src={relatedQuiz.thumbnail}
                                            alt={relatedQuiz.title}
                                            sizes="(max-width: 860px) 46vw, 300px"
                                        />
                                        <span>{t('related.countByKind', { kind: relatedQuiz.kind ?? 'quiz', count: relatedQuiz.qtdQuestions ?? 0 })}</span>
                                    </div>
                                    <div className={styles.related_body}>
                                        <strong>{relatedQuiz.title}</strong>
                                        <p>
                                            <span>@{relatedQuiz.userCreatorName}</span>
                                            {relatedQuiz.usersCount > 0 && (
                                                <span>{t('related.players', { count: relatedQuiz.usersCount })}</span>
                                            )}
                                        </p>
                                    </div>
                                </TrackedLink>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {showAds && <GoogleAdMobile right={true} slot='2713167869' />}

            <footer className={styles.footer}></footer>
        </>
    )
}
