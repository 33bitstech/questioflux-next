'use client'
import { useSyncExternalStore } from 'react'

// Quem confirmou ter 18 anos ou mais (no aviso de um quiz +18) não vê o aviso de novo neste
// navegador, e as capas +18 deixam de vir borradas. Sem localStorage (aba anônima, bloqueio),
// vale só enquanto a página estiver aberta.
const STORAGE_KEY = 'qf_adult_ok'
const EVENT = 'qf-adult-confirmed'
let confirmedInMemory = false

function read(): boolean {
    if (confirmedInMemory) return true
    try {
        return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
        return false
    }
}

export function confirmAdult(): void {
    confirmedInMemory = true
    try {
        localStorage.setItem(STORAGE_KEY, '1')
    } catch {
        // sem armazenamento: fica só na memória
    }
    window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY) onChange() }
    window.addEventListener(EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
        window.removeEventListener(EVENT, onChange)
        window.removeEventListener('storage', onStorage)
    }
}

// no servidor (e na hidratação) ainda não se sabe: conta como não confirmado, o lado seguro
export const useAdultConfirmed = (): boolean => useSyncExternalStore(subscribe, read, () => false)
