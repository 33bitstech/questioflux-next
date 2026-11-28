'use client'
import useErrors, { ErrorsState } from '@/hooks/useErrors'
import { looksLikeEmail } from '@/utils/publicName'
import {Link} from '@/i18n/navigation'
import React, { FormEvent, useEffect, useState } from 'react'
import InputComponent from './input-component'
import ProfileSvg from '@/components/Icons/ProfileSvg'
import MailSvg from '@/components/Icons/MailSvg'
import PadlockSvg from '@/components/Icons/PadlockSvg'
import CheckboxComponent from './checkbox-component'
import ProfileUploadComponent from './profile-upload'
import { cleanString, validEmail } from '@/utils/FormatText'
import useRegister from '@/hooks/requests/auth-requests/useRegister'
import { useRouter } from '@/i18n/navigation'
import { useGlobalMessage } from '@/contexts/globalMessageContext'
import { useUser } from '@/contexts/userContext'
import { useTranslations } from 'next-intl'
import { useLocale } from 'next-intl'
import LoadingReq from '@/components/Loading/loading-req'
import GoogleAuthButton, { IGoogleReturn } from './google-auth-button'
import { getLocalizedMessage } from '@/utils/getLocalizedMessage'
import { trackEvent } from '@/utils/analytics'

interface IProps{
    handleRegisterAndFinishQuiz?: () => void,
    toLogin?: () => void,
    absolute: boolean
    googleReturn?: IGoogleReturn
}

export default function RegisterFormComponent({handleRegisterAndFinishQuiz, toLogin, absolute, googleReturn, ...props}: IProps) {
    const locale = useLocale()
    const t = useTranslations('registerForm');

    const {getError, setError, concatErrors, hasErrors} = useErrors(),
        [name, setName] = useState(''),
        [email, setEmail] = useState(''),
        [password, setPassword] = useState(''),
        [remember, setRemember] = useState(false),
        [loading, setLoading] = useState<boolean>(false),
        [profileImageFile, setProfileImageFile] = useState<File | null>(null),
        [erroAuth, setErroAuth] = useState<ErrorsState>(),
        {register} = useRegister(),
        {fetchUser} = useUser(),
        router = useRouter(),
        [isPasswordHidden, setIsPasswordHidden] = useState(true),
        {setError:setGlobalError} = useGlobalMessage()
        
    useEffect(() => {
        if (!erroAuth) return

        setError(
            erroAuth.type,
            getLocalizedMessage(erroAuth, locale)
        )
    }, [erroAuth, locale, setError])

    useEffect(()=>{
        if (email){
            if (!validEmail(email)) return setError('email', t('errors.invalidEmail'));
            return setError('email', '')
        }
        return setError('email', '')
    }, [email])
    
    useEffect(()=>{
        if (name) setError('name', '')
        if (password) setError('password', '')
    },[name, password])

    const handleSubmit = (e:FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setLoading(true)
        let errors: ErrorsState = {}

        if (!name) errors.name = t('errors.nameRequired');
        // o nome aparece em público: e-mail não serve (o backend também recusa)
        else if (looksLikeEmail(name)) errors.name = t('errors.nameIsEmail');
        if (!email) errors.email = t('errors.emailRequired');
        if (!password) errors.password = t('errors.passwordRequired');

        concatErrors(errors)
        if (hasErrors(errors)) return setLoading(false)

        const UserObject = { user:{ name, email: cleanString(email), password } }
        const formData = new FormData()
        formData.append('register', JSON.stringify(UserObject))
        if (profileImageFile) formData.append('image', profileImageFile)

        register(formData)
            .then(async (res) => {
                if (res.errImage) setGlobalError(getLocalizedMessage(res.errImage, locale))

                // "quiz_finish" = conta criada no popup que aparece ao terminar um quiz
                trackEvent('sign_up', { method: 'email', source: handleRegisterAndFinishQuiz ? 'quiz_finish' : 'page' })

                await fetchUser() 
                if (handleRegisterAndFinishQuiz) {
                    router.refresh()
                    return handleRegisterAndFinishQuiz()
                }
                else router.push('/home')
            })
            .catch(err=>{
                setErroAuth(err)
            })   
            .finally(()=>{
                setLoading(false)
            })       
    }

    return (
        <form onSubmit={handleSubmit} className='formularioAuth' {...props}>

            {loading && <LoadingReq loading={loading} />}
            
            <div className="first-part-section">
                <InputComponent
                    type="text"
                    placeholder={t('placeholders.username')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={getError('name')}
                    icon={<ProfileSvg />}
                    autoComplete='username'
                    name='username'
                />
                <InputComponent
                    type="email"
                    placeholder={t('placeholders.email')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={getError('email')}
                    icon={<MailSvg />}
                    autoComplete='email'
                    name='email'
                />
                <InputComponent
                    type={isPasswordHidden ? 'password' : 'text'}
                    placeholder={t('placeholders.password')}
                    value={password}
                    onChange={(e)=>setPassword(e.target.value)}
                    error={getError('password')}
                    icon={<PadlockSvg/>}
                    autoComplete='current-password'
                    onToggleHidePassword={()=>setIsPasswordHidden(state=>!state)}
                    isPasswordHidden={isPasswordHidden}
                    name={'password'}
                />
                
                <div className='footer-form'>
                    <CheckboxComponent 
                        label={t('rememberMeLabel')}
                        checked={remember}
                        onChange={() => setRemember(!remember)}
                    />

                    {!absolute 
                        ? <p>{t('loginPrompt')} <Link href='/login'>{t('loginLink')}</Link></p> 
                        : <p>{t('loginPrompt')} <button type='button' onClick={toLogin}>{t('loginLink')}</button></p>
                    }
                </div>

                <input type="submit" value={t('submitButton')} disabled={loading} />

                <GoogleAuthButton locale={locale} googleReturn={googleReturn} />

                {/* nova aba: o cadastro pode estar num popup e não pode perder o que foi digitado */}
                <p className='terms-notice'>
                    {t.rich('termsNotice', {
                        link: chunks => <Link href='/terms' target='_blank' rel='noopener'>{chunks}</Link>
                    })}
                </p>
            </div>
            <div className='second-part-section'>
                <ProfileUploadComponent
                    onFileChange={setProfileImageFile}
                />
            </div>
        </form>
    )
}