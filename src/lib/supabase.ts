// Configuração do Supabase: variáveis de ambiente no build ou, na falta delas,
// os valores salvos na tela de configuração (útil no app desktop/portátil).
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';

const CHAVE_CONFIG = 'cf:config';

export type ConfigSupabase = { url: string; chave: string };

export function lerConfig(): ConfigSupabase | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const chave = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (url && chave) return { url, chave };
  if (typeof window === 'undefined') return null;
  try {
    const salvo = window.localStorage.getItem(CHAVE_CONFIG);
    if (!salvo) return null;
    const dados = JSON.parse(salvo) as ConfigSupabase;
    if (dados?.url && dados?.chave) return dados;
  } catch {
    // configuração inválida: trata como ausente
  }
  return null;
}

export function salvarConfig(config: ConfigSupabase): void {
  window.localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config));
}

export function limparConfig(): void {
  window.localStorage.removeItem(CHAVE_CONFIG);
}

let cliente: SupabaseClient | null = null;
let assinatura = '';

export function obterCliente(): SupabaseClient {
  const config = lerConfig();
  if (!config) throw new Error('Nuvem não configurada. Informe a URL e a chave do Supabase.');
  const atual = `${config.url}|${config.chave}`;
  if (!cliente || assinatura !== atual) {
    cliente = createClient(config.url, config.chave, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    assinatura = atual;
  }
  return cliente;
}

export function configurado(): boolean {
  return Boolean(lerConfig());
}
