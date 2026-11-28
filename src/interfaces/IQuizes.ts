import { TFilter } from "@/types/filtersType";
import { QuizKind } from "@/utils/quizKind";
import IQuestion from "./IQuestion"
import { IExperienceStats, TExperienceContent } from "./IExperience"
export interface IResultMessages {
    allCorrect: string; // Mensagem para quando o usuário acertar todas as perguntas
    aboveEighty: string; // Mensagem para quando o usuário acertar mais de 80%
    aboveFifty: string; // Mensagem para quando o usuário acertar entre 50% e 80%
    belowFifty: string; // Mensagem para quando o usuário acertar menos de 50%
    allWrong: string; // Mensagem para quando o usuário errar todas as perguntas
}
// Um dos perfis possíveis do quiz de personalidade
export interface IPersonalityResult {
    resultId: string
    title: string
    description: string
    image?: string
    // alternativa deste resultado na pergunta de desempate (só aparece quando ele empata)
    tieBreakOption?: string
}

export default interface IQuizes {
    quizId: string;
    title: string;
    description: string;
    isPrivate: boolean;
    quizThumbnail: string,
    userCreatorId: string;
    userCreatorName: string;
    qtdQuestions: number;
    questions?: Array<IQuestion>;
    tags?: Array<string>;
    category: TFilter;
    resultMessages?: IResultMessages;
    idiom: string,
    usersCount?: number,
    created_at: Date;
    updated_at: Date;
    draft?: boolean
    type?: 'default/RW' | 'image/RW',
    kind?: QuizKind,
    // +18: aviso de idade antes de abrir, sem anúncios, fora do Google e do Explorar (a não ser com "Mostrar +18")
    adult?: boolean,
    // recursos pagos já liberados neste quiz (assinatura ou crédito avulso usado nele)
    premiumUnlocked?: boolean,
    // só na página pública: quem criou assina o QuestioPlus, então as páginas do quiz não
    // levam anúncios (o passe avulso não tira anúncios)
    adFree?: boolean,
    personalityResults?: IPersonalityResult[],
    // pergunta extra feita só quando dois ou mais resultados empatam
    personalityTieBreakQuestion?: string,
    // quantas vezes cada resultado saiu: { [resultId]: vezes }
    personalityStats?: Record<string, number>,
    // torneio, história, compatibilidade e pontuação: o conteúdo de cada formato
    experience?: TExperienceContent,
    // contadores de todas as partidas do formato
    experienceStats?: IExperienceStats,
    // o conteúdo salvo está pronto para publicar
    experienceValid?: boolean,
}